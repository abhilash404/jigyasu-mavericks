import { defineStore } from 'pinia'
import { get, set } from 'idb-keyval'
import { api } from '@/lib/api'
import type { AppSettings, Player } from '@/lib/types'
import { DEFAULT_POINTS, DEFAULT_RULES } from '@/engine'
import { useSync } from './sync'

const DEFAULT_SETTINGS: AppSettings = {
  points: DEFAULT_POINTS,
  rules: DEFAULT_RULES,
  thresholds: { minBallsFaced: 12, minBallsBowled: 12 },
}

/** Players pool and app settings, cached on the device for offline use. */
export const useData = defineStore('data', {
  state: () => ({
    players: [] as Player[],
    settings: DEFAULT_SETTINGS as AppSettings,
    loaded: false,
    /** first attempt to reach the server has finished (online or not) */
    fetched: false,
  }),
  getters: {
    byId: (s) => new Map(s.players.map((p) => [p.id, p])),
    activePlayers: (s) => s.players.filter((p) => p.active).sort((a, b) => a.name.localeCompare(b.name)),
  },
  actions: {
    name(pid: string | null | undefined): string {
      if (!pid) return ''
      const p = this.byId.get(pid)
      return p ? p.name : 'Unknown'
    },
    short(pid: string | null | undefined): string {
      if (!pid) return ''
      const p = this.byId.get(pid)
      if (!p) return 'Unknown'
      return p.nickname || p.name.split(' ')[0]
    },
    async load() {
      try {
        const cached = await get<Player[]>('players')
        if (cached && !this.players.length) this.players = cached
        const s = await get<AppSettings>('settings')
        if (s) this.settings = s
      } catch {
        /* idb unavailable */
      }
      this.loaded = true
      await this.refresh()
    },
    async refresh() {
      const sync = useSync()
      try {
        const [players, settings] = await Promise.all([api<Player[]>('/players'), api<AppSettings>('/settings')])
        // keep local edits that have not reached the server yet
        const pending = new Set(sync.queue.filter((q) => q.kind === 'player').map((q) => q.id))
        const local = new Map(this.players.map((p) => [p.id, p]))
        const merged = players.map((p) => (pending.has(p.id) && local.has(p.id) ? local.get(p.id)! : p))
        for (const id of pending) if (!players.find((p) => p.id === id) && local.has(id)) merged.push(local.get(id)!)
        this.players = merged
        this.settings = settings
        await set('players', JSON.parse(JSON.stringify(merged)))
        await set('settings', JSON.parse(JSON.stringify(settings)))
      } catch {
        /* offline: keep cache */
      } finally {
        this.fetched = true
      }
    },
    /** Saves on the phone first, then queues the upload. */
    async savePlayer(p: Player) {
      const i = this.players.findIndex((x) => x.id === p.id)
      if (i >= 0) this.players[i] = { ...p }
      else this.players.push({ ...p })
      try {
        await set('players', JSON.parse(JSON.stringify(this.players)))
      } catch {
        /* ignore */
      }
      await useSync().enqueue({ kind: 'player', id: p.id })
    },
    async savePhoto(pid: string, blob: Blob) {
      const p = this.byId.get(pid)
      if (p) p.photoUrl = URL.createObjectURL(blob)
      await useSync().enqueue({ kind: 'photo', id: pid, blob })
    },
  },
})

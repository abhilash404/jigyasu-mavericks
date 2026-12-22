import { defineStore } from 'pinia'
import { del, get, set } from 'idb-keyval'
import { api, ApiError, NetworkError } from '@/lib/api'
import type { MatchDoc } from '@/engine'
import { buildPayload, settleAwards } from '@/lib/matchPayload'
import { useData } from './data'

// Everything the scorer does is saved on the phone first (IndexedDB) and
// queued. The queue is sent to the server in order whenever there is signal.

export type QueueItem =
  | { kind: 'player'; id: string }
  | { kind: 'match'; id: string }
  | { kind: 'photo'; id: string; blob: Blob }

const QUEUE_KEY = 'queue'
const MATCH_KEY = (id: string) => `match:${id}`
const MY_MATCHES = 'myMatches'

let timer: ReturnType<typeof setTimeout> | null = null
// resolves once the upload queue has been read from storage at start-up
let markReady: () => void = () => {}
const queueLoaded = new Promise<void>((resolve) => (markReady = resolve))
let flushing: Promise<void> | null = null

export const useSync = defineStore('sync', {
  state: () => ({
    queue: [] as QueueItem[],
    status: 'synced' as 'synced' | 'syncing' | 'offline' | 'error',
    lastError: '' as string,
    /** matches this phone may no longer score: id -> who has it now */
    lockLost: {} as Record<string, string>,
    ready: false,
  }),
  getters: {
    pending: (s) => s.queue.length,
  },
  actions: {
    async init() {
      try {
        this.queue = (await get<QueueItem[]>(QUEUE_KEY)) ?? []
      } catch {
        this.queue = []
      }
      this.ready = true
      markReady()
      window.addEventListener('online', () => this.flush())
      setInterval(() => {
        if (this.queue.length) this.flush()
      }, 15000)
      this.flush()
    },
    async persist() {
      try {
        await set(QUEUE_KEY, this.queue.map((q) => ({ ...q })))
      } catch {
        /* ignore */
      }
    },
    async enqueue(item: QueueItem) {
      // one entry per thing: the latest copy is what gets sent
      if (item.kind !== 'photo') {
        this.queue = this.queue.filter((q) => !(q.kind === item.kind && q.id === item.id))
      } else {
        this.queue = this.queue.filter((q) => !(q.kind === 'photo' && q.id === item.id))
      }
      this.queue.push(item)
      await this.persist()
      if (timer) clearTimeout(timer)
      timer = setTimeout(() => this.flush(), 250)
    },

    // ---------- matches on this phone ----------
    async getLocalMatch(id: string): Promise<MatchDoc | undefined> {
      try {
        return await get<MatchDoc>(MATCH_KEY(id))
      } catch {
        return undefined
      }
    },
    async localMatchIds(): Promise<string[]> {
      try {
        return (await get<string[]>(MY_MATCHES)) ?? []
      } catch {
        return []
      }
    },
    /** Save a match on the phone and queue it for upload. */
    async saveMatch(doc: MatchDoc) {
      settleAwards(doc, useData().settings.points)
      doc.rev = (doc.rev ?? 0) + 1
      doc.updatedAt = Date.now()
      const plain = JSON.parse(JSON.stringify(doc)) as MatchDoc
      await set(MATCH_KEY(doc.id), plain)
      const ids = await this.localMatchIds()
      if (!ids.includes(doc.id)) await set(MY_MATCHES, [doc.id, ...ids].slice(0, 100))
      await this.enqueue({ kind: 'match', id: doc.id })
    },
    /** Replace the phone's copy with the server's (after a takeover). */
    async adoptMatch(doc: MatchDoc) {
      await set(MATCH_KEY(doc.id), JSON.parse(JSON.stringify(doc)))
      const ids = await this.localMatchIds()
      if (!ids.includes(doc.id)) await set(MY_MATCHES, [doc.id, ...ids].slice(0, 100))
      delete this.lockLost[doc.id]
    },
    /**
     * Removes this phone's copies of matches that were deleted on the server.
     * Never touches a match that is still waiting to upload or was changed in
     * the last 2 minutes, so nothing scored offline can be lost. Needs a
     * connection; does nothing offline.
     */
    async pruneDeleted() {
      // the queue must be loaded first, or a match waiting to upload would look deleted
      await queueLoaded
      const queued = new Set(this.queue.filter((q) => q.kind === 'match').map((q) => q.id))
      const recent = Date.now() - 2 * 60 * 1000
      const candidates: string[] = []
      for (const id of await this.localMatchIds()) {
        if (queued.has(id)) continue
        const doc = await this.getLocalMatch(id)
        if (doc && (doc.updatedAt ?? 0) > recent) continue
        candidates.push(id)
      }
      if (!candidates.length) return
      let existing: Set<string>
      try {
        existing = new Set((await api<{ existing: string[] }>('/matches/exists', { body: { ids: candidates } })).existing)
      } catch {
        return // offline or server error: keep everything
      }
      for (const id of candidates) {
        // re-check: it may have been queued while we were asking
        if (!existing.has(id) && !this.queue.some((q) => q.kind === 'match' && q.id === id)) await this.forgetMatch(id)
      }
    },
    async forgetMatch(id: string) {
      try {
        await del(MATCH_KEY(id))
        await set(MY_MATCHES, (await this.localMatchIds()).filter((x) => x !== id))
      } catch {
        /* ignore */
      }
      this.queue = this.queue.filter((q) => !(q.kind === 'match' && q.id === id))
      await this.persist()
    },

    // ---------- upload ----------
    async flush() {
      if (flushing) return flushing
      flushing = this._flush().finally(() => {
        flushing = null
      })
      return flushing
    },
    async _flush() {
      if (!this.queue.length) {
        this.status = navigator.onLine ? 'synced' : 'offline'
        return
      }
      this.status = 'syncing'
      while (this.queue.length) {
        const item = this.queue[0]
        try {
          await this.send(item)
        } catch (e) {
          if (e instanceof NetworkError) {
            this.status = 'offline'
            return
          }
          if (e instanceof ApiError) {
            if (e.status === 401) {
              this.status = 'error'
              this.lastError = 'Login expired. Log in again to upload your changes.'
              return
            }
            if (e.status === 409 && item.kind === 'match') {
              this.lockLost[item.id] = e.body?.by ?? 'another scorer'
            } else if (e.status >= 500) {
              this.status = 'error'
              this.lastError = e.message
              return
            } else {
              this.lastError = e.message
            }
          } else {
            this.status = 'error'
            this.lastError = String(e)
            return
          }
        }
        // sent (or refused for good): drop it
        this.queue.shift()
        await this.persist()
      }
      this.status = 'synced'
    },
    async send(item: QueueItem) {
      const data = useData()
      if (item.kind === 'player') {
        const p = data.byId.get(item.id)
        if (!p) return
        await api(`/players/${p.id}`, {
          method: 'PUT',
          body: { name: p.name, nickname: p.nickname, role: p.role, batHand: p.batHand, bowlStyle: p.bowlStyle, active: p.active },
        })
      } else if (item.kind === 'photo') {
        const form = new FormData()
        form.append('file', item.blob, 'photo.jpg')
        const saved = await api(`/players/${item.id}/photo`, { method: 'POST', form })
        const p = data.byId.get(item.id)
        if (p) p.photoUrl = saved.photoUrl
      } else {
        const doc = await this.getLocalMatch(item.id)
        if (!doc) return
        await api(`/matches/${doc.id}`, { method: 'PUT', body: buildPayload(doc, data.settings.points) })
      }
    },
  },
})

// Helpers to find matches: the scorer's local copies first, then the server.

import { api, cachedApi } from './api'
import { deriveMatch, type MatchDoc } from '@/engine'
import { summarize } from './matchPayload'
import type { MatchBrief } from './types'
import { useSync } from '@/stores/sync'

export interface FullMatch extends MatchBrief {
  doc: MatchDoc
  scorerId: number | null
  scorerName: string | null
}

/** Latest copy of a match: the phone's copy if it has one, else the server's. */
export async function loadMatch(id: string): Promise<{ doc: MatchDoc; server?: FullMatch } | null> {
  const sync = useSync()
  const local = await sync.getLocalMatch(id)
  let server: FullMatch | undefined
  try {
    server = await api<FullMatch>(`/matches/${id}`)
  } catch {
    /* offline or not uploaded yet */
  }
  if (local && (!server || local.rev >= server.rev)) return { doc: local, server }
  if (server) return { doc: server.doc, server }
  return null
}

/** The most recent match this scorer can see (for "continue with previous teams"). */
export async function latestMatch(): Promise<MatchDoc | null> {
  const sync = useSync()
  const candidates: MatchDoc[] = []
  for (const id of (await sync.localMatchIds()).slice(0, 5)) {
    const d = await sync.getLocalMatch(id)
    if (d) candidates.push(d)
  }
  try {
    const [b] = await api<MatchBrief[]>('/matches?limit=1')
    if (b && !candidates.find((c) => c.id === b.id)) {
      const full = await api<FullMatch>(`/matches/${b.id}`)
      candidates.push(full.doc)
    }
  } catch {
    /* offline */
  }
  candidates.sort((a, b) => b.createdAt - a.createdAt)
  return candidates[0] ?? null
}

/**
 * Match list. For a scorer, matches on this phone that the server has not
 * seen yet (or has an older copy of) are merged in, flagged `local`.
 */
type Listed = { items: (MatchBrief & { local?: boolean })[]; offline: boolean }

/**
 * `onEarly` gets the copy saved on this phone straight away (if there is one).
 * The returned promise resolves with the server's fresh list; `offline` is true
 * only when the server could not be reached.
 */
export async function listMatches(query = '', onEarly?: (r: Listed) => void): Promise<Listed> {
  let result: Listed | null = null
  let saved: Listed | null = null
  try {
    await cachedApi<MatchBrief[]>(`/matches${query}`, async (server, fromCache) => {
      // online: first drop this phone's copies of matches deleted on the server
      if (!fromCache) await useSync().pruneDeleted()
      const items = await mergeLocal(query, server.map((m) => ({ ...m })))
      if (fromCache) {
        saved = { items, offline: false }
        onEarly?.(saved)
      } else {
        result = { items, offline: false }
      }
    })
  } catch {
    /* no connection and nothing saved */
  }
  if (result) return result
  // the server didn't answer: show what this phone has
  const fallback = saved as Listed | null
  return { items: fallback ? fallback.items : await mergeLocal(query, []), offline: true }
}

async function mergeLocal(query: string, items: (MatchBrief & { local?: boolean })[]) {
  const sync = useSync()
  const params = new URLSearchParams(query.replace(/^\?/, ''))
  const date = params.get('date')
  for (const id of await sync.localMatchIds()) {
    const doc = await sync.getLocalMatch(id)
    if (!doc || (date && doc.date !== date)) continue
    const existing = items.find((i) => i.id === id)
    if (existing && existing.rev >= doc.rev) continue
    const state = deriveMatch(doc)
    const brief = {
      id,
      date: doc.date,
      status: state.status,
      title: doc.title ?? null,
      result: state.result?.text ?? null,
      summary: summarize(doc, state),
      rev: doc.rev,
      local: true,
    }
    if (existing) Object.assign(existing, brief)
    else items.push(brief)
  }
  items.sort((a, b) => (a.date === b.date ? 0 : a.date < b.date ? 1 : -1))
  return items
}

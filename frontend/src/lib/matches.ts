// Helpers to find matches: the scorer's local copies first, then the server.

import { api } from './api'
import type { MatchDoc } from '@/engine'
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

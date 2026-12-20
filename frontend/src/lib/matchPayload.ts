import {
  deriveMatch,
  playerMatchStats,
  playerOfMatch,
  type MatchDoc,
  type MatchState,
  type PointsConfig,
} from '@/engine'
import type { MatchSummary } from './types'

/** Points config that applies to a match: frozen at completion, else current settings. */
export function pointsFor(doc: MatchDoc, current: PointsConfig): PointsConfig {
  return (doc.awards?.points as unknown as PointsConfig) ?? current
}

export function summarize(doc: MatchDoc, state: MatchState): MatchSummary {
  const teams = {
    A: { name: doc.teams.A.name, batted: false } as MatchSummary['teams']['A'],
    B: { name: doc.teams.B.name, batted: false } as MatchSummary['teams']['B'],
  }
  for (const inn of state.innings.filter((i) => !i.superOver)) {
    teams[inn.batting] = { ...teams[inn.batting], runs: inn.runs, wickets: inn.wickets, balls: inn.legalBalls, batted: true }
  }
  return {
    teams,
    result: state.result?.text ?? null,
    status: state.status,
    pom: doc.awards?.pom ?? null,
    fav: doc.fav ?? null,
    overs: doc.rules.overs,
    battingSide: state.current && !state.current.done ? state.current.batting : null,
  }
}

/**
 * Freezes (or clears) the Player of the Match award depending on whether the
 * match is finished. Returns true if the doc changed.
 */
export function settleAwards(doc: MatchDoc, current: PointsConfig): boolean {
  const state = deriveMatch(doc)
  const finished = state.status === 'completed' || state.status === 'abandoned'
  if (finished && !doc.awards) {
    const rows = playerMatchStats(doc, state, current)
    doc.awards = { pom: playerOfMatch(rows)?.pid, points: { ...current } as unknown as Record<string, number> }
    return true
  }
  if (!finished && doc.awards) {
    delete doc.awards
    return true
  }
  return false
}

/** What the server stores for a match. */
export function buildPayload(doc: MatchDoc, current: PointsConfig) {
  const state = deriveMatch(doc)
  const stats = playerMatchStats(doc, state, pointsFor(doc, current))
  return { doc, status: state.status, summary: summarize(doc, state), stats }
}

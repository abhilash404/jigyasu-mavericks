// Day summary: everything about one match day, worked out from the matches.

import {
  deriveMatch,
  playerMatchStats,
  type MatchDoc,
  type MatchState,
  type PlayerMatchStats,
  type PointsConfig,
} from '@/engine'
import { pointsFor } from './matchPayload'

export interface DayMatch {
  doc: MatchDoc
  state: MatchState
  rows: PlayerMatchStats[]
}

export interface DayTotals {
  pid: string
  runs: number
  balls: number
  sixes: number
  fours: number
  wickets: number
  bowlBalls: number
  bowlRuns: number
  points: number
  favs: number
  matches: number
}

export interface Rivalry {
  names: [string, string]
  wins: [number, number]
  ties: number
  played: number
}

export function buildDay(docs: MatchDoc[], current: PointsConfig) {
  const matches: DayMatch[] = docs
    .slice()
    .sort((a, b) => a.createdAt - b.createdAt)
    .map((doc) => {
      const state = deriveMatch(doc)
      return { doc, state, rows: playerMatchStats(doc, state, pointsFor(doc, current)) }
    })
  const done = matches.filter((m) => m.state.status === 'completed' || m.state.status === 'abandoned')

  const totals = new Map<string, DayTotals>()
  for (const m of done) {
    for (const r of m.rows) {
      let t = totals.get(r.pid)
      if (!t) {
        t = { pid: r.pid, runs: 0, balls: 0, sixes: 0, fours: 0, wickets: 0, bowlBalls: 0, bowlRuns: 0, points: 0, favs: 0, matches: 0 }
        totals.set(r.pid, t)
      }
      t.matches++
      t.runs += r.runs
      t.balls += r.balls
      t.sixes += r.sixes
      t.fours += r.fours
      t.wickets += r.wickets
      t.bowlBalls += r.bowlBalls
      t.bowlRuns += r.bowlRuns
      t.points += r.points
      if (m.doc.fav === r.pid) t.favs++
    }
  }
  const all = [...totals.values()]
  const top = <K extends keyof DayTotals>(key: K, filter: (t: DayTotals) => boolean = () => true, asc = false) => {
    const list = all.filter(filter).filter((t) => (asc ? true : (t[key] as number) > 0))
    list.sort((a, b) => (asc ? (a[key] as number) - (b[key] as number) : (b[key] as number) - (a[key] as number)))
    return list[0] ?? null
  }
  const sr = (t: DayTotals) => (t.balls ? (t.runs / t.balls) * 100 : 0)
  const econ = (t: DayTotals) => (t.bowlBalls ? (t.bowlRuns / t.bowlBalls) * 6 : 99)
  const bestSR = all.filter((t) => t.balls >= 6).sort((a, b) => sr(b) - sr(a))[0] ?? null
  const bestEcon = all.filter((t) => t.bowlBalls >= 6).sort((a, b) => econ(a) - econ(b))[0] ?? null

  // highlights
  let highestTotal: { doc: MatchDoc; side: 'A' | 'B'; runs: number; wickets: number } | null = null
  let bestFigures: { pid: string; wickets: number; runs: number; doc: MatchDoc } | null = null
  let sixFest: { doc: MatchDoc; sixes: number } | null = null
  let closest: { doc: MatchDoc; text: string; score: number } | null = null
  for (const m of done) {
    for (const inn of m.state.innings.filter((i) => !i.superOver)) {
      if (!highestTotal || inn.runs > highestTotal.runs)
        highestTotal = { doc: m.doc, side: inn.batting, runs: inn.runs, wickets: inn.wickets }
      for (const b of inn.bowlers) {
        if (!bestFigures || b.wickets > bestFigures.wickets || (b.wickets === bestFigures.wickets && b.runs < bestFigures.runs))
          if (b.wickets > 0) bestFigures = { pid: b.pid, wickets: b.wickets, runs: b.runs, doc: m.doc }
      }
    }
    const sixes = m.rows.reduce((s, r) => s + r.sixes, 0)
    if (sixes && (!sixFest || sixes > sixFest.sixes)) sixFest = { doc: m.doc, sixes }
    const res = m.state.result
    if (res && res.type !== 'abandoned') {
      // smaller = closer. Ties and super overs are the closest of all.
      const score = res.type === 'tie' || res.type === 'super' ? 0 : res.type === 'runs' ? res.margin ?? 99 : (res.margin ?? 9) * 3
      if (!closest || score < closest.score) closest = { doc: m.doc, text: res.text, score }
    }
  }

  return {
    matches,
    done,
    totals: all,
    topRuns: top('runs'),
    topWickets: top('wickets'),
    topSixes: top('sixes'),
    bestSR,
    bestEcon,
    playerOfDay: top('points'),
    favOfDay: top('favs'),
    rivalries: rivalries(done),
    highlights: { highestTotal, bestFigures, sixFest, closest },
  }
}

/** Running tally when the same two squads play more than once. */
function rivalries(done: DayMatch[]): Rivalry[] {
  const key = (a: string[]) => [...a].sort().join(',')
  const map = new Map<string, Rivalry & { keys: [string, string] }>()
  for (const m of done) {
    const ka = key(m.state.rosters.A)
    const kb = key(m.state.rosters.B)
    const pair = [ka, kb].sort().join('|')
    let r = map.get(pair)
    if (!r) {
      const flipped = ka > kb
      r = {
        keys: flipped ? [kb, ka] : [ka, kb],
        names: flipped ? [m.doc.teams.B.name, m.doc.teams.A.name] : [m.doc.teams.A.name, m.doc.teams.B.name],
        wins: [0, 0],
        ties: 0,
        played: 0,
      }
      map.set(pair, r)
    }
    r.played++
    const w = m.state.result?.winner
    if (!w) r.ties++
    else {
      const wk = key(m.state.rosters[w])
      r.wins[wk === r.keys[0] ? 0 : 1]++
    }
  }
  return [...map.values()].filter((r) => r.played > 1).map(({ names, wins, ties, played }) => ({ names, wins, ties, played }))
}

export type DaySummaryData = ReturnType<typeof buildDay>

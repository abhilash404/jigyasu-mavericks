// Per-player numbers for one match. These rows are what the server stores
// and adds up for leaderboards, caps and career stats.

import { type PointsConfig, totalPoints } from './points'
import type { InningsState, MatchDoc, MatchState, Side, WicketType } from './types'

export interface Shot {
  a: number
  r: number
}

export interface PlayerMatchStats {
  pid: string
  side: Side
  /** W, L, T, or A (abandoned) */
  result: 'W' | 'L' | 'T' | 'A' | ''
  batted: boolean
  runs: number
  balls: number
  fours: number
  sixes: number
  dots: number
  out: boolean
  how?: WicketType
  bowlBalls: number
  bowlRuns: number
  wickets: number
  maidens: number
  bowlDots: number
  wides: number
  noballs: number
  catches: number
  runOuts: number
  stumpings: number
  points: number
  shots: Shot[]
  /** runs conceded per over number, for the bowler graph */
  overs: number[]
}

function empty(pid: string, side: Side): PlayerMatchStats {
  return {
    pid, side, result: '', batted: false, runs: 0, balls: 0, fours: 0, sixes: 0, dots: 0, out: false,
    bowlBalls: 0, bowlRuns: 0, wickets: 0, maidens: 0, bowlDots: 0, wides: 0, noballs: 0,
    catches: 0, runOuts: 0, stumpings: 0, points: 0, shots: [], overs: [],
  }
}

/**
 * Player stats for one match. Super over innings are left out unless asked
 * for (they don't count towards career stats by default).
 */
export function playerMatchStats(
  _doc: MatchDoc,
  state: MatchState,
  points: PointsConfig,
  includeSuperOver = false,
): PlayerMatchStats[] {
  const rows = new Map<string, PlayerMatchStats>()
  for (const side of ['A', 'B'] as Side[]) {
    for (const pid of state.rosters[side]) rows.set(pid, empty(pid, side))
  }
  const get = (pid: string) => rows.get(pid)
  const innings = state.innings.filter((i) => includeSuperOver || !i.superOver)
  for (const inn of innings) addInnings(inn, get)

  const winner = state.result?.winner
  for (const r of rows.values()) {
    if (state.status === 'abandoned') r.result = 'A'
    else if (state.status === 'completed') r.result = winner ? (winner === r.side ? 'W' : 'L') : 'T'
    r.points = totalPoints(pointsInputOf(r), points)
  }
  return [...rows.values()]
}

function addInnings(inn: InningsState, get: (pid: string) => PlayerMatchStats | undefined) {
  for (const b of inn.batters) {
    const r = get(b.pid)
    if (!r) continue
    r.batted = true
    r.runs += b.runs
    r.balls += b.balls
    r.fours += b.fours
    r.sixes += b.sixes
    r.dots += b.dots
    if (b.out) {
      r.out = true
      r.how = b.how
    }
    if (b.fielder && b.how) {
      const f = get(b.fielder)
      if (f) {
        if (b.how === 'caught') f.catches++
        else if (b.how === 'runout') f.runOuts++
        else if (b.how === 'stumped') f.stumpings++
      }
    }
  }
  for (const w of inn.bowlers) {
    const r = get(w.pid)
    if (!r) continue
    r.bowlBalls += w.balls
    r.bowlRuns += w.runs
    r.wickets += w.wickets
    r.maidens += w.maidens
    r.bowlDots += w.dots
    r.wides += w.wides
    r.noballs += w.noballs
  }
  for (const ball of inn.balls) {
    if (ball.batRuns > 0 && ball.angle !== undefined) get(ball.striker)?.shots.push({ a: ball.angle, r: ball.batRuns })
    const r = get(ball.bowler)
    if (r) r.overs[ball.over] = (r.overs[ball.over] ?? 0) + ball.total
  }
}

/** Formula Player of the Match: most points, then wickets, then runs. */
export function playerOfMatch(rows: PlayerMatchStats[]): PlayerMatchStats | null {
  const played = rows.filter((r) => r.batted || r.bowlBalls > 0 || r.catches + r.runOuts + r.stumpings > 0)
  if (!played.length) return null
  return [...played].sort((a, b) => b.points - a.points || b.wickets - a.wickets || b.runs - a.runs)[0]
}

export function pointsInputOf(r: PlayerMatchStats) {
  return { ...r, dots: r.bowlDots }
}

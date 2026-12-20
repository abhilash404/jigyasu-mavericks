// Core types for the scoring engine. The engine is pure: no network, no UI.
// A match is a document (MatchDoc) holding the setup plus an ordered list of
// events. Every number on a scorecard is derived by replaying those events.

export type Side = 'A' | 'B'
export type ExtraType = 'none' | 'wide' | 'noball'
export type WicketType =
  | 'bowled'
  | 'caught'
  | 'lbw'
  | 'stumped'
  | 'runout'
  | 'hitwicket'
  | 'retired'
  | 'other'

export const BOWLER_CREDITED: WicketType[] = ['bowled', 'caught', 'lbw', 'stumped', 'hitwicket']

export const WICKET_LABEL: Record<WicketType, string> = {
  bowled: 'Bowled',
  caught: 'Caught',
  lbw: 'LBW',
  stumped: 'Stumped',
  runout: 'Run out',
  hitwicket: 'Hit wicket',
  retired: 'Retired out',
  other: 'Other',
}

export interface Rules {
  ballsPerOver: number
  overs: number
  wideRuns: number
  noBallRuns: number
  freeHit: boolean
  /** false = only warn when a bowler bowls two overs in a row */
  blockConsecutiveOvers: boolean
  superOverWickets: number
  /** which side of the main match bats first in a super over */
  superOverBatFirst: 'second' | 'first'
}

export const DEFAULT_RULES: Rules = {
  ballsPerOver: 6,
  overs: 6,
  wideRuns: 1,
  noBallRuns: 1,
  freeHit: false,
  blockConsecutiveOvers: false,
  superOverWickets: 2,
  superOverBatFirst: 'second',
}

export interface WicketInfo {
  type: WicketType
  /** player who is out */
  out: string
  fielder?: string
}

interface EvBase {
  id: string
  at?: number
}

/** Openers and opening bowler for an innings. */
export interface StartEv extends EvBase {
  t: 'start'
  inn: number
  striker: string
  nonStriker: string
  bowler: string
}

/**
 * One delivery.
 * - extra 'none':   runs = runs off the bat (or completed runs on a run-out)
 * - extra 'wide':   runs = additional runs run on the wide (all count as wides)
 * - extra 'noball': runs = runs hit off the bat (credited to the batter)
 */
export interface BallEv extends EvBase {
  t: 'ball'
  runs: number
  extra: ExtraType
  wicket?: WicketInfo
  /** shot direction, 0-359 degrees, 0 = straight down the ground */
  angle?: number
}

/** New batter walks in. striker true/false forces the end (run-outs). */
export interface BatterEv extends EvBase {
  t: 'batter'
  pid: string
  striker?: boolean
}
export interface BowlerEv extends EvBase {
  t: 'bowler'
  pid: string
  /** changed by the scorer mid-over (undone on its own) */
  manual?: boolean
}
export interface SwapEv extends EvBase {
  t: 'swap'
}
/** Retired = out. Counts as a wicket, not credited to the bowler. */
export interface RetireEv extends EvBase {
  t: 'retire'
  pid: string
}
/** Late player joins a side (goes to the end of the batting order). */
export interface AddEv extends EvBase {
  t: 'add'
  side: Side
  pid: string
}
export interface EndInningsEv extends EvBase {
  t: 'endInnings'
}
export interface DeclareTieEv extends EvBase {
  t: 'declareTie'
}
export interface AbandonEv extends EvBase {
  t: 'abandon'
}

export type MatchEvent =
  | StartEv
  | BallEv
  | BatterEv
  | BowlerEv
  | SwapEv
  | RetireEv
  | AddEv
  | EndInningsEv
  | DeclareTieEv
  | AbandonEv

export interface TeamInfo {
  name: string
  captain?: string
}

export interface MatchDoc {
  id: string
  rev: number
  date: string // YYYY-MM-DD in IST
  startTime?: string // HH:MM
  title?: string
  venue?: string
  rules: Rules
  teams: Record<Side, TeamInfo>
  /** players at match start, in batting order */
  lineup: Record<Side, string[]>
  toss?: { winner: Side; decision: 'bat' | 'bowl' }
  events: MatchEvent[]
  /** scorer's Favourite Player of the Match */
  fav?: string
  prevMatchId?: string
  /** Player of the Match frozen at completion with the points config of that time */
  awards?: FrozenAwards
  createdAt: number
  updatedAt: number
}

export interface FrozenAwards {
  pom?: string
  points: Record<string, number>
}

// ---------- derived ----------

export interface BatterCard {
  pid: string
  runs: number
  balls: number
  fours: number
  sixes: number
  dots: number
  out: boolean
  how?: WicketType
  bowler?: string
  fielder?: string
}

export interface BowlerCard {
  pid: string
  balls: number
  runs: number
  wickets: number
  maidens: number
  dots: number
  wides: number
  noballs: number
  fours: number
  sixes: number
}

export interface BallRec {
  inn: number
  /** 0-based over index */
  over: number
  legal: boolean
  striker: string
  nonStriker: string
  bowler: string
  /** runs off the bat (0 for wides) */
  batRuns: number
  extra: ExtraType
  /** extra runs on this ball (penalty + run wides) */
  extraRuns: number
  total: number
  /** runs the batters completed (used for strike rotation) */
  ran: number
  wicket?: WicketInfo
  angle?: number
  freeHit: boolean
  /** innings score after this ball */
  scoreAfter: number
  wicketsAfter: number
  legalAfter: number
}

export interface FallOfWicket {
  n: number
  runs: number
  legal: number
  pid: string
}

export interface Partnership {
  a: string
  b: string
  runs: number
  balls: number
}

export type EndReason = 'overs' | 'allout' | 'target' | 'manual'

export interface InningsState {
  no: number
  batting: Side
  bowling: Side
  superOver: boolean
  target?: number
  maxBalls: number
  runs: number
  wickets: number
  legalBalls: number
  wides: number
  noballs: number
  batters: BatterCard[]
  bowlers: BowlerCard[]
  striker: string | null
  nonStriker: string | null
  bowler: string | null
  /** bowler of the last completed over */
  lastOverBowler: string | null
  balls: BallRec[]
  fow: FallOfWicket[]
  partnerships: Partnership[]
  partnership: Partnership | null
  overRuns: number[]
  freeHitNext: boolean
  done: boolean
  endReason?: EndReason
}

export type MatchStatus = 'setup' | 'live' | 'break' | 'tied' | 'completed' | 'abandoned'
export type Need = null | 'openers' | 'batter' | 'bowler'

export interface MatchResult {
  winner?: Side
  type: 'runs' | 'wickets' | 'tie' | 'super' | 'abandoned'
  margin?: number
  text: string
}

export interface NextInnings {
  no: number
  batting: Side
  bowling: Side
  superOver: boolean
  target?: number
}

export interface MatchState {
  status: MatchStatus
  innings: InningsState[]
  rosters: Record<Side, string[]>
  current: InningsState | null
  need: Need
  next: NextInnings | null
  result: MatchResult | null
}

/** An event before it has been given an id. */
export type NewEvent = MatchEvent extends infer E ? (E extends MatchEvent ? Omit<E, 'id'> : never) : never

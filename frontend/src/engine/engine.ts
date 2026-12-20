import {
  BOWLER_CREDITED,
  type BallEv,
  type BatterCard,
  type BowlerCard,
  type ExtraType,
  type InningsState,
  type MatchDoc,
  type MatchEvent,
  type MatchResult,
  type MatchState,
  type NextInnings,
  type Rules,
  type Side,
  type WicketType,
} from './types'

export const other = (s: Side): Side => (s === 'A' ? 'B' : 'A')

/** "3.4" style overs from a count of legal balls. */
export function oversText(legalBalls: number, bpo = 6): string {
  return `${Math.floor(legalBalls / bpo)}.${legalBalls % bpo}`
}

/** Dismissals the scorer may pick for a given delivery. */
export function allowedDismissals(extra: ExtraType, freeHit: boolean): WicketType[] {
  if (extra === 'noball' || freeHit) return ['runout']
  if (extra === 'wide') return ['stumped', 'runout', 'hitwicket']
  return ['bowled', 'caught', 'lbw', 'stumped', 'runout', 'hitwicket', 'other']
}

/** Which side bats in innings `no`, its target, and whether it is a super over. */
export function inningsInfo(doc: MatchDoc, done: InningsState[], no: number): NextInnings {
  if (!doc.toss) throw new Error('Toss not done')
  const first: Side = doc.toss.decision === 'bat' ? doc.toss.winner : other(doc.toss.winner)
  if (no <= 2) {
    const batting = no === 1 ? first : other(first)
    const target = no === 2 && done[0] ? done[0].runs + 1 : undefined
    return { no, batting, bowling: other(batting), superOver: false, target }
  }
  const soFirst = doc.rules.superOverBatFirst === 'second' ? other(first) : first
  const isFirstOfPair = no % 2 === 1
  const batting = isFirstOfPair ? soFirst : other(soFirst)
  const target = !isFirstOfPair && done[no - 2] ? done[no - 2].runs + 1 : undefined
  return { no, batting, bowling: other(batting), superOver: true, target }
}

function newBatter(pid: string): BatterCard {
  return { pid, runs: 0, balls: 0, fours: 0, sixes: 0, dots: 0, out: false }
}

function newBowler(pid: string): BowlerCard {
  return { pid, balls: 0, runs: 0, wickets: 0, maidens: 0, dots: 0, wides: 0, noballs: 0, fours: 0, sixes: 0 }
}

function batterCard(inn: InningsState, pid: string): BatterCard {
  let c = inn.batters.find((b) => b.pid === pid)
  if (!c) {
    c = newBatter(pid)
    inn.batters.push(c)
  }
  return c
}

function bowlerCard(inn: InningsState, pid: string): BowlerCard {
  let c = inn.bowlers.find((b) => b.pid === pid)
  if (!c) {
    c = newBowler(pid)
    inn.bowlers.push(c)
  }
  return c
}

function maxWickets(inn: InningsState, rules: Rules, rosters: Record<Side, string[]>): number {
  const n = Math.max(rosters[inn.batting].length - 1, 1)
  return inn.superOver ? Math.min(rules.superOverWickets, n) : n
}

function checkEnd(inn: InningsState, rules: Rules, rosters: Record<Side, string[]>) {
  if (inn.done) return
  if (inn.target !== undefined && inn.runs >= inn.target) {
    inn.done = true
    inn.endReason = 'target'
  } else if (inn.wickets >= maxWickets(inn, rules, rosters)) {
    inn.done = true
    inn.endReason = 'allout'
  } else if (inn.legalBalls >= inn.maxBalls) {
    inn.done = true
    inn.endReason = 'overs'
  }
}

function swapEnds(inn: InningsState) {
  const s = inn.striker
  inn.striker = inn.nonStriker
  inn.nonStriker = s
}

function dismiss(inn: InningsState, pid: string, type: WicketType, bowler: string | null, fielder?: string) {
  const card = batterCard(inn, pid)
  card.out = true
  card.how = type
  if (bowler && BOWLER_CREDITED.includes(type)) {
    card.bowler = bowler
    bowlerCard(inn, bowler).wickets++
  }
  if (fielder) card.fielder = fielder
  inn.wickets++
  inn.fow.push({ n: inn.wickets, runs: inn.runs, legal: inn.legalBalls, pid })
  if (inn.striker === pid) inn.striker = null
  else if (inn.nonStriker === pid) inn.nonStriker = null
  if (inn.partnership) {
    inn.partnerships.push(inn.partnership)
    inn.partnership = null
  }
}

function applyBall(inn: InningsState, ev: BallEv, rules: Rules) {
  const striker = inn.striker
  const nonStriker = inn.nonStriker
  const bowler = inn.bowler
  if (!striker || !nonStriker || !bowler) throw new Error('Ball bowled without two batters and a bowler')
  const bpo = rules.ballsPerOver
  const legal = ev.extra === 'none'
  const freeHit = inn.freeHitNext
  const penalty = ev.extra === 'wide' ? rules.wideRuns : ev.extra === 'noball' ? rules.noBallRuns : 0
  const batRuns = ev.extra === 'wide' ? 0 : ev.runs
  const total = penalty + ev.runs
  const overIdx = Math.floor(inn.legalBalls / bpo)

  inn.runs += total
  if (ev.extra === 'wide') inn.wides += total
  if (ev.extra === 'noball') inn.noballs += penalty

  const bat = batterCard(inn, striker)
  if (ev.extra !== 'wide') {
    bat.balls++
    bat.runs += batRuns
    if (batRuns === 4) bat.fours++
    if (batRuns === 6) bat.sixes++
    if (legal && batRuns === 0) bat.dots++
  }

  const bowl = bowlerCard(inn, bowler)
  bowl.runs += total // no byes or leg-byes, so every run is conceded by the bowler
  if (legal) bowl.balls++
  if (legal && total === 0) bowl.dots++
  if (ev.extra === 'wide') bowl.wides++
  if (ev.extra === 'noball') bowl.noballs++
  if (batRuns === 4) bowl.fours++
  if (batRuns === 6) bowl.sixes++

  if (legal) inn.legalBalls++
  inn.overRuns[overIdx] = (inn.overRuns[overIdx] ?? 0) + total
  if (inn.partnership) {
    inn.partnership.runs += total
    if (ev.extra !== 'wide') inn.partnership.balls++
  }

  if (rules.freeHit) {
    if (ev.extra === 'noball') inn.freeHitNext = true
    else if (legal) inn.freeHitNext = false
  }

  // completed runs decide the strike; 4s and 6s are even so they never swap
  if (ev.runs % 2 === 1) swapEnds(inn)

  if (ev.wicket) {
    dismiss(inn, ev.wicket.out, ev.wicket.type, bowler, ev.wicket.fielder)
  }

  inn.balls.push({
    inn: inn.no,
    over: overIdx,
    legal,
    striker,
    nonStriker,
    bowler,
    batRuns,
    extra: ev.extra,
    extraRuns: total - batRuns,
    total,
    ran: ev.runs,
    wicket: ev.wicket,
    angle: ev.angle,
    freeHit,
    scoreAfter: inn.runs,
    wicketsAfter: inn.wickets,
    legalAfter: inn.legalBalls,
  })

  if (legal && inn.legalBalls % bpo === 0) {
    // over complete: maiden if one bowler bowled all of it and conceded nothing
    const overBalls = inn.balls.filter((b) => b.over === overIdx)
    if (overBalls.every((b) => b.bowler === bowler) && overBalls.every((b) => b.total === 0)) {
      bowl.maidens++
    }
    swapEnds(inn)
    inn.lastOverBowler = bowler
    inn.bowler = null
  }
}

function newInnings(info: NextInnings, rules: Rules): InningsState {
  return {
    no: info.no,
    batting: info.batting,
    bowling: info.bowling,
    superOver: info.superOver,
    target: info.target,
    maxBalls: info.superOver ? rules.ballsPerOver : rules.overs * rules.ballsPerOver,
    runs: 0,
    wickets: 0,
    legalBalls: 0,
    wides: 0,
    noballs: 0,
    batters: [],
    bowlers: [],
    striker: null,
    nonStriker: null,
    bowler: null,
    lastOverBowler: null,
    balls: [],
    fow: [],
    partnerships: [],
    partnership: null,
    overRuns: [],
    freeHitNext: false,
    done: false,
  }
}

/** Replays all events of a match and returns the full derived state. */
export function deriveMatch(doc: MatchDoc): MatchState {
  const rules = doc.rules
  const rosters: Record<Side, string[]> = { A: [...doc.lineup.A], B: [...doc.lineup.B] }
  const innings: InningsState[] = []
  let cur: InningsState | null = null
  let tieDeclared = false
  let abandoned = false

  for (const ev of doc.events) {
    switch (ev.t) {
      case 'start': {
        const info = inningsInfo(doc, innings, ev.inn)
        cur = newInnings(info, rules)
        innings.push(cur)
        cur.striker = ev.striker
        cur.nonStriker = ev.nonStriker
        cur.bowler = ev.bowler
        batterCard(cur, ev.striker)
        batterCard(cur, ev.nonStriker)
        bowlerCard(cur, ev.bowler)
        cur.partnership = { a: ev.striker, b: ev.nonStriker, runs: 0, balls: 0 }
        break
      }
      case 'ball':
        if (!cur || cur.done) throw new Error('No innings in progress')
        applyBall(cur, ev, rules)
        checkEnd(cur, rules, rosters)
        break
      case 'batter': {
        if (!cur) throw new Error('No innings in progress')
        batterCard(cur, ev.pid)
        const staying = cur.striker ?? cur.nonStriker
        if (ev.striker === true) {
          cur.nonStriker = staying
          cur.striker = ev.pid
        } else if (ev.striker === false) {
          cur.striker = staying
          cur.nonStriker = ev.pid
        } else if (cur.striker === null) {
          cur.striker = ev.pid
        } else {
          cur.nonStriker = ev.pid
        }
        if (staying) cur.partnership = { a: staying, b: ev.pid, runs: 0, balls: 0 }
        break
      }
      case 'bowler':
        if (!cur) throw new Error('No innings in progress')
        cur.bowler = ev.pid
        bowlerCard(cur, ev.pid)
        break
      case 'swap':
        if (cur) swapEnds(cur)
        break
      case 'retire':
        if (!cur) throw new Error('No innings in progress')
        dismiss(cur, ev.pid, 'retired', null)
        checkEnd(cur, rules, rosters)
        break
      case 'add':
        if (!rosters[ev.side].includes(ev.pid)) rosters[ev.side].push(ev.pid)
        break
      case 'endInnings':
        if (cur && !cur.done) {
          cur.done = true
          cur.endReason = 'manual'
        }
        break
      case 'declareTie':
        tieDeclared = true
        break
      case 'abandon':
        abandoned = true
        break
    }
  }

  for (const inn of innings) {
    if (inn.done && inn.partnership) {
      inn.partnerships.push(inn.partnership)
      inn.partnership = null
    }
  }

  const state: MatchState = {
    status: 'setup',
    innings,
    rosters,
    current: cur,
    need: null,
    next: null,
    result: null,
  }

  if (abandoned) {
    state.status = 'abandoned'
    state.result = { type: 'abandoned', text: 'Match abandoned' }
    return state
  }
  if (!doc.toss) return state

  if (cur && !cur.done) {
    state.status = 'live'
    if (cur.striker === null || cur.nonStriker === null) state.need = 'batter'
    else if (cur.bowler === null) state.need = 'bowler'
    return state
  }

  const n = innings.length
  if (n === 0) {
    state.need = 'openers'
    state.next = inningsInfo(doc, innings, 1)
    return state
  }
  if (n % 2 === 1) {
    // first innings of a pair is over
    state.status = 'break'
    state.need = 'openers'
    state.next = inningsInfo(doc, innings, n + 1)
    return state
  }

  const result = pairResult(doc, innings[n - 2], innings[n - 1], rosters)
  if (result) {
    state.status = 'completed'
    state.result = result
    return state
  }
  if (tieDeclared) {
    state.status = 'completed'
    state.result = { type: 'tie', text: 'Match tied' }
    return state
  }
  state.status = 'tied'
  state.need = 'openers'
  state.next = inningsInfo(doc, innings, n + 1)
  return state
}

function pairResult(
  doc: MatchDoc,
  first: InningsState,
  second: InningsState,
  rosters: Record<Side, string[]>,
): MatchResult | null {
  const name = (s: Side) => doc.teams[s].name
  if (first.runs === second.runs) return null
  if (second.superOver) {
    const winner = second.runs > first.runs ? second.batting : first.batting
    return { winner, type: 'super', text: `${name(winner)} won the super over` }
  }
  if (second.runs > first.runs) {
    const left = Math.max(rosters[second.batting].length - 1 - second.wickets, 0)
    return {
      winner: second.batting,
      type: 'wickets',
      margin: left,
      text: `${name(second.batting)} won by ${left} wicket${left === 1 ? '' : 's'}`,
    }
  }
  const diff = first.runs - second.runs
  return {
    winner: first.batting,
    type: 'runs',
    margin: diff,
    text: `${name(first.batting)} won by ${diff} run${diff === 1 ? '' : 's'}`,
  }
}

const SELECTION_EVENTS = new Set<MatchEvent['t']>(['batter', 'bowler'])

/**
 * Undo: removes the last action. A batter or bowler picked after a ball is part
 * of that ball, so those are removed together with it.
 */
export function undoEvents(events: MatchEvent[]): MatchEvent[] {
  const out = [...events]
  while (out.length) {
    const ev = out.pop()!
    if (!SELECTION_EVENTS.has(ev.t)) break
    if (ev.t === 'bowler' && ev.manual) break
  }
  return out
}

/** Can this bowler start the next over? */
export function bowlerCheck(inn: InningsState, pid: string, rules: Rules): 'ok' | 'warn' | 'blocked' {
  if (inn.lastOverBowler !== pid) return 'ok'
  return rules.blockConsecutiveOvers ? 'blocked' : 'warn'
}

/** Players of the batting side who can still come in. */
export function availableBatters(state: MatchState): string[] {
  const inn = state.current
  if (!inn) return []
  const used = new Set(inn.batters.map((b) => b.pid))
  return state.rosters[inn.batting].filter((p) => !used.has(p))
}

/** Short label for a ball, for the "this over" chips. */
export function ballLabel(b: { extra: ExtraType; batRuns: number; ran: number; extraRuns: number; wicket?: unknown }): string {
  let s: string
  if (b.extra === 'wide') s = b.ran ? `Wd+${b.ran}` : 'Wd'
  else if (b.extra === 'noball') s = b.batRuns ? `Nb+${b.batRuns}` : 'Nb'
  else s = String(b.batRuns)
  if (b.wicket) s = b.extra === 'none' && b.batRuns === 0 ? 'W' : `${s}W`
  return s
}

/** Balls of the over currently being bowled (or the last completed one). */
export function currentOverBalls(inn: InningsState, bpo = 6) {
  if (!inn.balls.length) return []
  const overIdx = inn.bowler === null && inn.legalBalls % bpo === 0
    ? inn.balls[inn.balls.length - 1].over
    : Math.floor(inn.legalBalls / bpo)
  return inn.balls.filter((b) => b.over === overIdx)
}

export function strikeRate(runs: number, balls: number): number {
  return balls ? (runs / balls) * 100 : 0
}

export function economy(runs: number, balls: number, bpo = 6): number {
  return balls ? (runs / balls) * bpo : 0
}

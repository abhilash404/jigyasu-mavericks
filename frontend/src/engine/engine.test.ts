import { describe, expect, it } from 'vitest'
import {
  DEFAULT_POINTS,
  DEFAULT_RULES,
  allowedDismissals,
  availableBatters,
  ballLabel,
  bowlerCheck,
  deriveMatch,
  playerMatchStats,
  playerOfMatch,
  pointsBreakdown,
  undoEvents,
  type MatchDoc,
  type MatchEvent,
  type NewEvent,
  type WicketType,
} from './index'

// Team A: a1..a5, Team B: b1..b5. A wins the toss and bats.
function makeDoc(opts: { overs?: number; a?: number; b?: number; freeHit?: boolean } = {}): MatchDoc {
  const n = (p: string, k: number) => Array.from({ length: k }, (_, i) => `${p}${i + 1}`)
  return {
    id: 'm1',
    rev: 0,
    date: '2026-12-26',
    rules: { ...DEFAULT_RULES, overs: opts.overs ?? 2, freeHit: opts.freeHit ?? false },
    teams: { A: { name: 'Team A' }, B: { name: 'Team B' } },
    lineup: { A: n('a', opts.a ?? 5), B: n('b', opts.b ?? 5) },
    toss: { winner: 'A', decision: 'bat' },
    events: [],
    createdAt: 0,
    updatedAt: 0,
  }
}

let seq = 0
const id = () => `e${++seq}`

class Score {
  doc: MatchDoc
  constructor(doc: MatchDoc) {
    this.doc = doc
  }
  push(ev: NewEvent) {
    this.doc.events.push({ ...ev, id: id() } as MatchEvent)
    return this
  }
  start(inn: number, striker: string, nonStriker: string, bowler: string) {
    return this.push({ t: 'start', inn, striker, nonStriker, bowler })
  }
  runs(...rs: number[]) {
    for (const r of rs) this.push({ t: 'ball', runs: r, extra: 'none' })
    return this
  }
  wide(ran = 0) {
    return this.push({ t: 'ball', runs: ran, extra: 'wide' })
  }
  nb(bat = 0) {
    return this.push({ t: 'ball', runs: bat, extra: 'noball' })
  }
  out(type: WicketType, out: string, opts: { fielder?: string; runs?: number; extra?: 'none' | 'wide' | 'noball' } = {}) {
    return this.push({
      t: 'ball',
      runs: opts.runs ?? 0,
      extra: opts.extra ?? 'none',
      wicket: { type, out, fielder: opts.fielder },
    })
  }
  batter(pid: string, striker?: boolean) {
    return this.push({ t: 'batter', pid, striker })
  }
  bowler(pid: string) {
    return this.push({ t: 'bowler', pid })
  }
  get state() {
    return deriveMatch(this.doc)
  }
  get inn() {
    return this.state.current!
  }
}

const fresh = (opts?: Parameters<typeof makeDoc>[0]) => new Score(makeDoc(opts)).start(1, 'a1', 'a2', 'b1')

describe('strike rotation', () => {
  it('odd runs swap ends, even runs do not', () => {
    const s = fresh().runs(1)
    expect(s.inn.striker).toBe('a2')
    s.runs(2)
    expect(s.inn.striker).toBe('a2')
    s.runs(3)
    expect(s.inn.striker).toBe('a1')
    s.runs(4)
    expect(s.inn.striker).toBe('a1')
  })

  it('swaps at the end of an over, after the odd-run swap', () => {
    const s = fresh().runs(0, 0, 0, 0, 0)
    expect(s.inn.striker).toBe('a1')
    s.runs(1) // a1 runs one: a2 on strike, then the over ends: a1 on strike again
    expect(s.inn.striker).toBe('a1')
    expect(s.inn.bowler).toBeNull()
    expect(s.state.need).toBe('bowler')
  })

  it('end of over with a dot ball moves the non-striker to strike', () => {
    const s = fresh().runs(0, 0, 0, 0, 0, 0)
    expect(s.inn.striker).toBe('a2')
  })

  it('odd runs run on a wide swap ends', () => {
    const s = fresh().wide(1)
    expect(s.inn.striker).toBe('a2')
  })
})

describe('extras', () => {
  it('wides and no-balls do not advance the over', () => {
    const s = fresh().wide().nb().runs(0)
    expect(s.inn.legalBalls).toBe(1)
    expect(s.inn.runs).toBe(2)
  })

  it('a wide is 1 + runs run, all to extras, not a ball faced', () => {
    const s = fresh().wide(2)
    const inn = s.inn
    expect(inn.runs).toBe(3)
    expect(inn.wides).toBe(3)
    expect(inn.batters[0].balls).toBe(0)
    expect(inn.bowlers[0].runs).toBe(3)
    expect(inn.bowlers[0].wides).toBe(1)
  })

  it('no-ball runs off the bat go to the batter, ball counts as faced', () => {
    const s = fresh().nb(4)
    const inn = s.inn
    expect(inn.runs).toBe(5)
    expect(inn.noballs).toBe(1)
    const a1 = inn.batters.find((b) => b.pid === 'a1')!
    expect(a1.runs).toBe(4)
    expect(a1.fours).toBe(1)
    expect(a1.balls).toBe(1)
    expect(inn.bowlers[0].runs).toBe(5)
    expect(inn.bowlers[0].balls).toBe(0)
  })

  it('free hit only when the rule is on', () => {
    const off = fresh().nb()
    expect(off.inn.freeHitNext).toBe(false)
    const on = fresh({ freeHit: true }).nb()
    expect(on.inn.freeHitNext).toBe(true)
    on.wide()
    expect(on.inn.freeHitNext).toBe(true)
    on.runs(0)
    expect(on.inn.freeHitNext).toBe(false)
  })

  it('allowed dismissals per delivery', () => {
    expect(allowedDismissals('noball', false)).toEqual(['runout'])
    expect(allowedDismissals('none', true)).toEqual(['runout'])
    expect(allowedDismissals('wide', false)).toContain('stumped')
    expect(allowedDismissals('wide', false)).not.toContain('bowled')
  })
})

describe('wickets', () => {
  it('caught: new batter takes strike', () => {
    const s = fresh().runs(1).out('caught', 'a2', { fielder: 'b3' })
    expect(s.state.need).toBe('batter')
    s.batter('a3')
    expect(s.inn.striker).toBe('a3')
    expect(s.inn.nonStriker).toBe('a1')
    const card = s.inn.batters.find((b) => b.pid === 'a2')!
    expect(card.out).toBe(true)
    expect(card.bowler).toBe('b1')
    expect(card.fielder).toBe('b3')
    expect(s.inn.bowlers[0].wickets).toBe(1)
  })

  it('run-out with completed runs; scorer picks who is on strike', () => {
    const s = fresh().out('runout', 'a2', { runs: 1, fielder: 'b2' })
    const inn = s.inn
    expect(inn.runs).toBe(1)
    expect(inn.batters.find((b) => b.pid === 'a1')!.runs).toBe(1)
    expect(inn.bowlers[0].wickets).toBe(0) // not credited to the bowler
    s.batter('a3', false)
    expect(s.inn.striker).toBe('a1')
    expect(s.inn.nonStriker).toBe('a3')
  })

  it('run-out of the striker, new batter chosen to take strike', () => {
    const s = fresh().out('runout', 'a1', { runs: 0 }).batter('a3', true)
    expect(s.inn.striker).toBe('a3')
    expect(s.inn.nonStriker).toBe('a2')
  })

  it('wicket on the last ball of the over: new batter, then new bowler', () => {
    const s = fresh().runs(0, 0, 0, 0, 0).out('bowled', 'a1')
    expect(s.state.need).toBe('batter')
    s.batter('a3')
    // over changed: a2 on strike, a3 at the non-striker's end
    expect(s.inn.striker).toBe('a2')
    expect(s.inn.nonStriker).toBe('a3')
    expect(s.state.need).toBe('bowler')
  })

  it('stumped off a wide counts the wide and the wicket', () => {
    const s = fresh().out('stumped', 'a1', { extra: 'wide', fielder: 'b5' })
    expect(s.inn.runs).toBe(1)
    expect(s.inn.wickets).toBe(1)
    expect(s.inn.legalBalls).toBe(0)
  })

  it('retired counts as a wicket, not to the bowler, and the batter cannot return', () => {
    const s = fresh().runs(4).push({ t: 'retire', pid: 'a1' })
    expect(s.inn.wickets).toBe(1)
    expect(s.inn.bowlers[0].wickets).toBe(0)
    expect(s.state.need).toBe('batter')
    expect(availableBatters(s.state)).toEqual(['a3', 'a4', 'a5'])
  })
})

describe('innings end', () => {
  it('n-1 wickets ends the innings', () => {
    const s = new Score(makeDoc({ a: 3 })).start(1, 'a1', 'a2', 'b1')
    s.out('bowled', 'a1').batter('a3')
    expect(s.state.status).toBe('live')
    s.out('bowled', 'a3')
    expect(s.state.innings[0].done).toBe(true)
    expect(s.state.innings[0].endReason).toBe('allout')
    expect(s.state.status).toBe('break')
  })

  it('a late player raises the n-1 threshold', () => {
    const s = new Score(makeDoc({ a: 3 })).start(1, 'a1', 'a2', 'b1')
    s.out('bowled', 'a1').batter('a3')
    s.push({ t: 'add', side: 'A', pid: 'a9' })
    s.out('bowled', 'a3')
    expect(s.state.status).toBe('live')
    expect(availableBatters(s.state)).toEqual(['a9'])
  })

  it('overs complete ends the innings and sets the target', () => {
    const s = fresh({ overs: 1 }).runs(1, 1, 1, 1, 1, 1)
    const st = s.state
    expect(st.status).toBe('break')
    expect(st.next).toMatchObject({ no: 2, batting: 'B', target: 7 })
  })

  it('chase ends as soon as the target is reached', () => {
    const s = fresh({ overs: 1 }).runs(4, 0, 0, 0, 0, 0)
    s.start(2, 'b1', 'b2', 'a1').runs(4)
    expect(s.state.status).toBe('live')
    s.runs(1)
    const st = s.state
    expect(st.status).toBe('completed')
    expect(st.innings[1].endReason).toBe('target')
    expect(st.result?.text).toBe('Team B won by 4 wickets')
  })

  it('defending side wins by runs', () => {
    const s = fresh({ overs: 1 }).runs(6, 0, 0, 0, 0, 0)
    s.start(2, 'b1', 'b2', 'a1').runs(1, 0, 0, 0, 0, 0)
    expect(s.state.result?.text).toBe('Team A won by 5 runs')
    expect(s.state.result?.winner).toBe('A')
  })

  it('ending an innings early', () => {
    const s = fresh().runs(4).push({ t: 'endInnings' })
    expect(s.state.status).toBe('break')
    expect(s.state.innings[0].endReason).toBe('manual')
  })
})

describe('undo', () => {
  it('undo across an over boundary removes the bowler pick and the last ball', () => {
    const s = fresh().runs(0, 0, 0, 0, 0, 1).bowler('b2')
    s.doc.events = undoEvents(s.doc.events)
    const inn = s.inn
    expect(inn.legalBalls).toBe(5)
    expect(inn.bowler).toBe('b1')
    expect(inn.striker).toBe('a1')
    expect(inn.runs).toBe(0)
  })

  it('undo of a wicket restores the batter', () => {
    const s = fresh().out('caught', 'a1', { fielder: 'b2' }).batter('a3')
    s.doc.events = undoEvents(s.doc.events)
    const inn = s.inn
    expect(inn.wickets).toBe(0)
    expect(inn.striker).toBe('a1')
    expect(inn.batters.find((b) => b.pid === 'a1')!.out).toBe(false)
    expect(inn.batters.find((b) => b.pid === 'a3')).toBeUndefined()
  })

  it('undo of a mid-over bowler change only removes that change', () => {
    const s = fresh().runs(1).push({ t: 'bowler', pid: 'b2', manual: true })
    expect(s.inn.bowler).toBe('b2')
    s.doc.events = undoEvents(s.doc.events)
    expect(s.inn.bowler).toBe('b1')
    expect(s.inn.runs).toBe(1)
  })

  it('undo can be pressed repeatedly', () => {
    const s = fresh().runs(1, 2, 3)
    s.doc.events = undoEvents(undoEvents(s.doc.events))
    expect(s.inn.runs).toBe(1)
  })
})

describe('super over', () => {
  function tiedMatch() {
    const s = fresh({ overs: 1 }).runs(2, 0, 0, 0, 0, 0)
    s.start(2, 'b1', 'b2', 'a1').runs(1, 1, 0, 0, 0, 0)
    return s
  }

  it('a tie asks for a super over; the side that batted second bats first', () => {
    const s = tiedMatch()
    const st = s.state
    expect(st.status).toBe('tied')
    expect(st.next).toMatchObject({ no: 3, batting: 'B', superOver: true })
  })

  it('super over ends after 2 wickets and decides the match', () => {
    const s = tiedMatch()
    s.start(3, 'b1', 'b2', 'a1').runs(4).out('bowled', 'b1').batter('b3').out('bowled', 'b3')
    expect(s.state.innings[2].endReason).toBe('allout')
    expect(s.state.next).toMatchObject({ no: 4, batting: 'A', target: 5 })
    s.start(4, 'a1', 'a2', 'b1').runs(6)
    expect(s.state.status).toBe('completed')
    expect(s.state.result?.text).toBe('Team A won the super over')
  })

  it('a tied super over leads to another one; scorer can declare a tie', () => {
    const s = tiedMatch()
    s.start(3, 'b1', 'b2', 'a1').runs(1, 0, 0, 0, 0, 0)
    s.start(4, 'a1', 'a2', 'b1').runs(1, 0, 0, 0, 0, 0)
    expect(s.state.status).toBe('tied')
    expect(s.state.next?.no).toBe(5)
    s.push({ t: 'declareTie' })
    expect(s.state.status).toBe('completed')
    expect(s.state.result?.text).toBe('Match tied')
  })

  it('super over stats stay out of player match stats', () => {
    const s = tiedMatch()
    s.start(3, 'b1', 'b2', 'a1').runs(6, 0, 0, 0, 0, 0)
    s.start(4, 'a1', 'a2', 'b1').runs(1, 0, 0, 0, 0, 0)
    const rows = playerMatchStats(s.doc, s.state, DEFAULT_POINTS)
    expect(rows.find((r) => r.pid === 'b1')!.runs).toBe(1)
    const withSo = playerMatchStats(s.doc, s.state, DEFAULT_POINTS, true)
    expect(withSo.find((r) => r.pid === 'b1')!.runs).toBe(7)
  })
})

describe('bowling', () => {
  it('maiden over', () => {
    const s = fresh().runs(0, 0, 0, 0, 0, 0)
    expect(s.state.innings[0].bowlers[0].maidens).toBe(1)
  })

  it('an over with a wide is not a maiden', () => {
    const s = fresh().wide().runs(0, 0, 0, 0, 0, 0)
    expect(s.state.innings[0].bowlers[0].maidens).toBe(0)
  })

  it('consecutive overs: warn by default, block when the rule says so', () => {
    const s = fresh().runs(0, 0, 0, 0, 0, 0)
    expect(bowlerCheck(s.inn, 'b1', s.doc.rules)).toBe('warn')
    expect(bowlerCheck(s.inn, 'b2', s.doc.rules)).toBe('ok')
    expect(bowlerCheck(s.inn, 'b1', { ...s.doc.rules, blockConsecutiveOvers: true })).toBe('blocked')
  })
})

describe('stats and points', () => {
  it('player match stats and Player of the Match', () => {
    const s = fresh({ overs: 1 }).runs(4, 6, 1, 0, 0, 0)
    s.start(2, 'b1', 'b2', 'a1').out('caught', 'b1', { fielder: 'a3' }).batter('b3').runs(0, 0, 0, 0, 0)
    const rows = playerMatchStats(s.doc, s.state, DEFAULT_POINTS)
    const a1 = rows.find((r) => r.pid === 'a1')!
    expect(a1).toMatchObject({ runs: 11, fours: 1, sixes: 1, wickets: 1, result: 'W' })
    expect(rows.find((r) => r.pid === 'a3')!.catches).toBe(1)
    expect(rows.find((r) => r.pid === 'b1')!).toMatchObject({ out: true, runs: 0, result: 'L' })
    expect(playerOfMatch(rows)?.pid).toBe('a1')
  })

  it('points: 50 replaces 25, duck penalty', () => {
    const base = { batted: true, runs: 52, fours: 0, sixes: 0, out: true, wickets: 0, dots: 0, maidens: 0, wides: 0, noballs: 0, catches: 0, runOuts: 0, stumpings: 0 }
    const lines = pointsBreakdown(base, DEFAULT_POINTS)
    expect(lines.map((l) => l.label)).toContain('50 milestone')
    expect(lines.map((l) => l.label)).not.toContain('25 milestone')
    const duck = pointsBreakdown({ ...base, runs: 0 }, DEFAULT_POINTS)
    expect(duck).toEqual([{ label: 'Duck', points: -2 }])
  })

  it('wagon wheel shots are recorded for the striker', () => {
    const s = fresh().push({ t: 'ball', runs: 4, extra: 'none', angle: 45 })
    const rows = playerMatchStats(s.doc, s.state, DEFAULT_POINTS)
    expect(rows.find((r) => r.pid === 'a1')!.shots).toEqual([{ a: 45, r: 4 }])
  })
})

describe('labels and abandon', () => {
  it('ball labels', () => {
    const s = fresh().runs(4).wide(1).nb(2).out('bowled', 'a1')
    expect(s.inn.balls.map(ballLabel)).toEqual(['4', 'Wd+1', 'Nb+2', 'W'])
  })

  it('abandoned match', () => {
    const s = fresh().runs(1).push({ t: 'abandon' })
    expect(s.state.status).toBe('abandoned')
    const rows = playerMatchStats(s.doc, s.state, DEFAULT_POINTS)
    expect(rows.find((r) => r.pid === 'a1')!.result).toBe('A')
  })
})

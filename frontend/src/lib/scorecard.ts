import type { BatterCard, InningsState } from '@/engine'

/** "c Rahul b Arjun" style dismissal text. */
export function dismissalText(b: BatterCard, name: (pid?: string) => string, atCrease: boolean): string {
  if (!b.out) return atCrease ? 'not out' : 'did not bat'
  const f = b.fielder ? name(b.fielder) : ''
  const w = b.bowler ? name(b.bowler) : ''
  switch (b.how) {
    case 'bowled':
      return `b ${w}`
    case 'caught':
      return b.fielder === b.bowler ? `c & b ${w}` : `c ${f} b ${w}`
    case 'lbw':
      return `lbw b ${w}`
    case 'stumped':
      return `st ${f} b ${w}`
    case 'runout':
      return f ? `run out (${f})` : 'run out'
    case 'hitwicket':
      return `hit wicket b ${w}`
    case 'retired':
      return 'retired out'
    default:
      return 'out'
  }
}

/** Cumulative score after each over, for the worm chart. */
export function wormPoints(inn: InningsState): number[] {
  const pts = [0]
  let total = 0
  const overs = Math.ceil(inn.legalBalls / 6) || inn.overRuns.length
  for (let o = 0; o < overs; o++) {
    total += inn.overRuns[o] ?? 0
    pts.push(total)
  }
  return pts
}

export function wicketsPerOver(inn: InningsState): number[] {
  const out: number[] = []
  for (const b of inn.balls) if (b.wicket) out[b.over] = (out[b.over] ?? 0) + 1
  return out
}

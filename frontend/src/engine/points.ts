// Player of the Match points. The values are editable by the admin in
// Settings; the ones in force when a match ends are frozen on that match.

export interface PointsConfig {
  run: number
  four: number
  six: number
  milestone25: number
  milestone50: number
  duck: number
  wicket: number
  dot: number
  maiden: number
  wideOrNoBall: number
  haul3: number
  haul5: number
  catch: number
  runOut: number
  stumping: number
}

export const DEFAULT_POINTS: PointsConfig = {
  run: 1,
  four: 1,
  six: 2,
  milestone25: 5,
  milestone50: 10,
  duck: -2,
  wicket: 20,
  dot: 1,
  maiden: 8,
  wideOrNoBall: -1,
  haul3: 10,
  haul5: 20,
  catch: 8,
  runOut: 10,
  stumping: 10,
}

export const POINTS_LABELS: Record<keyof PointsConfig, string> = {
  run: 'Each run scored',
  four: 'Each four (bonus)',
  six: 'Each six (bonus)',
  milestone25: 'Reaching 25 runs',
  milestone50: 'Reaching 50 runs (instead of 25)',
  duck: 'Out for 0',
  wicket: 'Each wicket (bowler credited)',
  dot: 'Each dot ball bowled',
  maiden: 'Each maiden over',
  wideOrNoBall: 'Each wide or no-ball bowled',
  haul3: '3-wicket haul',
  haul5: '5-wicket haul (instead of 3)',
  catch: 'Each catch',
  runOut: 'Each run-out',
  stumping: 'Each stumping',
}

export interface PointsInput {
  batted: boolean
  runs: number
  fours: number
  sixes: number
  out: boolean
  wickets: number
  dots: number
  maidens: number
  wides: number
  noballs: number
  catches: number
  runOuts: number
  stumpings: number
}

export interface PointsLine {
  label: string
  points: number
}

export function pointsBreakdown(s: PointsInput, c: PointsConfig): PointsLine[] {
  const lines: PointsLine[] = []
  const add = (label: string, points: number) => {
    if (points) lines.push({ label, points })
  }
  add(`${s.runs} runs`, s.runs * c.run)
  add(`${s.fours} fours`, s.fours * c.four)
  add(`${s.sixes} sixes`, s.sixes * c.six)
  if (s.runs >= 50) add('50 milestone', c.milestone50)
  else if (s.runs >= 25) add('25 milestone', c.milestone25)
  if (s.batted && s.out && s.runs === 0) add('Duck', c.duck)
  add(`${s.wickets} wickets`, s.wickets * c.wicket)
  if (s.wickets >= 5) add('5-wicket haul', c.haul5)
  else if (s.wickets >= 3) add('3-wicket haul', c.haul3)
  add(`${s.dots} dot balls`, s.dots * c.dot)
  add(`${s.maidens} maidens`, s.maidens * c.maiden)
  add(`${s.wides + s.noballs} wides/no-balls`, (s.wides + s.noballs) * c.wideOrNoBall)
  add(`${s.catches} catches`, s.catches * c.catch)
  add(`${s.runOuts} run-outs`, s.runOuts * c.runOut)
  add(`${s.stumpings} stumpings`, s.stumpings * c.stumping)
  return lines
}

export function totalPoints(s: PointsInput, c: PointsConfig): number {
  return pointsBreakdown(s, c).reduce((sum, l) => sum + l.points, 0)
}

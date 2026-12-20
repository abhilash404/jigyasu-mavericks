// Shot directions. Angle 0 = straight back past the bowler, increasing
// clockwise as seen from behind the batter (bowler at the top of the screen).
// For a right-hander the off side is on the right.

const ZONES_RH = ['Straight', 'Cover', 'Point', 'Third man', 'Fine', 'Fine leg', 'Square leg', 'Midwicket']

export function zoneName(angle: number, hand: 'R' | 'L' = 'R'): string {
  const a = hand === 'L' ? (360 - angle) % 360 : angle
  return ZONES_RH[Math.round(a / 45) % 8]
}

/** Angle in degrees from a point relative to the batter (x right, y down). */
export function angleFromPoint(dx: number, dy: number): number {
  const deg = (Math.atan2(dx, -dy) * 180) / Math.PI
  return Math.round((deg + 360) % 360)
}

/** Unit vector for drawing an angle (x right, y down). */
export function vectorOf(angle: number): { x: number; y: number } {
  const r = (angle * Math.PI) / 180
  return { x: Math.sin(r), y: -Math.cos(r) }
}

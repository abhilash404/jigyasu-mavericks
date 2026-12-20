// Shot directions. The stored angle: 0 = straight back past the bowler,
// increasing clockwise as seen from behind the batter.
//
// On screen the field is drawn from the UMPIRE's point of view: the batter's
// end is at the top, straight down the ground is at the bottom, and for a
// right-hander the off side is on the LEFT.

const ZONES_RH = ['Straight', 'Cover', 'Point', 'Third man', 'Fine', 'Fine leg', 'Square leg', 'Midwicket']

export function zoneName(angle: number, hand: 'R' | 'L' = 'R'): string {
  const a = hand === 'L' ? (360 - angle) % 360 : angle
  return ZONES_RH[Math.round(a / 45) % 8]
}

/** Angle in degrees from a screen point relative to the batter (x right, y down). */
export function angleFromPoint(dx: number, dy: number): number {
  const deg = (Math.atan2(-dx, dy) * 180) / Math.PI
  return Math.round((deg + 360) % 360)
}

/** Screen unit vector for drawing an angle (x right, y down). */
export function vectorOf(angle: number): { x: number; y: number } {
  const r = (angle * Math.PI) / 180
  return { x: -Math.sin(r), y: Math.cos(r) }
}

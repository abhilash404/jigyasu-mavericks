import { describe, expect, it } from 'vitest'
import { angleFromPoint, vectorOf, zoneName } from './field'

// Screen is the umpire's view: batter at the top, straight down the ground at the bottom.
describe('field (umpire view)', () => {
  it('tapping below the batter is straight', () => {
    expect(angleFromPoint(0, 100)).toBe(0)
    expect(zoneName(0)).toBe('Straight')
  })
  it('tapping above the batter is behind', () => {
    expect(angleFromPoint(0, -100)).toBe(180)
  })
  it("right-hander's off side is on the left of the screen", () => {
    const a = angleFromPoint(-100, 0)
    expect(zoneName(a, 'R')).toBe('Point')
    expect(zoneName(angleFromPoint(100, 0), 'R')).toBe('Square leg')
  })
  it('drawing an angle goes back to where it was tapped', () => {
    for (const [dx, dy] of [[30, 80], [-90, 10], [50, -60]]) {
      const v = vectorOf(angleFromPoint(dx, dy))
      const len = Math.hypot(dx, dy)
      // angles are whole degrees, so allow a couple of pixels
      expect(Math.abs(v.x * len - dx)).toBeLessThan(2)
      expect(Math.abs(v.y * len - dy)).toBeLessThan(2)
    }
  })
})

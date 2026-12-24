import { describe, expect, it } from 'vitest'
import { grassAt, sheetShot } from '../camera'
import { lookAt, multiply, perspective } from '../gl'

/** Every window it has to work in: a desktop, a phone, the smallest phone, one on its side, and a very wide one. */
const FRAMES = [
  { w: 1440, h: 900, top: 290, bottom: 800, man: 110 },
  { w: 390, h: 844, top: 180, bottom: 690, man: 48 },
  { w: 320, h: 568, top: 150, bottom: 400, man: 22 },
  { w: 844, h: 390, top: 120, bottom: 330, man: 24 },
  { w: 2560, h: 1080, top: 320, bottom: 970, man: 130 },
]

describe('the team sheet on the grass', () => {
  it.each(FRAMES)('puts a man right where his button is ($w x $h)', (frame) => {
    const shot = sheetShot(frame)
    const { view } = lookAt(shot.eye, shot.at)
    const m = multiply(perspective((shot.fov * Math.PI) / 180, frame.w / frame.h, 0.5, 500, 0, 0), view)
    for (const px of [20, frame.w / 2, frame.w - 20]) {
      for (const py of [frame.top, (frame.top + frame.bottom) / 2, frame.bottom]) {
        const { x, z } = grassAt(shot, frame.w, frame.h, px, py)
        const at = (r: number) => m[r] * x + m[8 + r] * z + m[12 + r]
        expect(((at(0) / at(3) + 1) / 2) * frame.w).toBeCloseTo(px, 0)
        expect(((1 - at(1) / at(3)) / 2) * frame.h).toBeCloseTo(py, 0)
      }
    }
  })

  it.each(FRAMES)('keeps the whole side on the field, short of halfway ($w x $h)', (frame) => {
    const shot = sheetShot(frame)
    expect(grassAt(shot, frame.w, frame.h, frame.w / 2, frame.top).x).toBeCloseTo(-3, 1)
    expect(grassAt(shot, frame.w, frame.h, frame.w / 2, frame.bottom).x).toBeGreaterThan(-54)
  })
})

import { perimeter, rowsOf, spotAt } from './bowl'
import type { Bowl } from './bowl'
import { rgb } from './gl'
import type { Vec3 } from './gl'

/** Floats per corner: where, what colour, what kind of glow (0 none, 1 the ribbon, 2 a light) and metres round. */
export const SHELL = 8

const CONCRETE = rgb('#1b0a12')
const CONCRETE_2 = rgb('#241019')
const ROOF = rgb('#150910')
const ROOF_EDGE = rgb('#33202b')
const APRON = rgb('#245a30')
const LAMP = rgb('#fff4cd')

/** Everything the crowd is sitting on: decks, the ribbon round the front of each, a back wall and the roof. */
export function buildShell(bowl: Bowl): { mesh: Float32Array; lamps: Vec3[]; top: number; back: number } {
  const out: number[] = []
  const lamps: Vec3[] = []
  const STEPS = 144
  const ring = (d0: number, y0: number, d1: number, y1: number, col: Vec3, kind = 0) => {
    const length = perimeter(bowl, d0)
    for (let i = 0; i < STEPS; i++) {
      const at = (i: number, d: number, y: number): number[] => {
        const s = spotAt(bowl, d, (i / STEPS) * perimeter(bowl, d))
        return [s.x, y, s.z, ...col, kind, (i / STEPS) * length]
      }
      const [a, b, c, d] = [at(i, d0, y0), at(i + 1, d0, y0), at(i + 1, d1, y1), at(i, d1, y1)]
      out.push(...a, ...b, ...c, ...a, ...c, ...d)
    }
  }

  const rows = rowsOf(bowl)
  let top = 0
  let back = 0
  // Grass right up to the fence.
  ring(-0.7, -0.07, Math.max(1 - bowl.corner, -40), -0.07, APRON)
  bowl.tiers.forEach((tier, t) => {
    const mine = rows.filter((r) => r.tier === t)
    const first = mine[0]
    const last = mine.at(-1)!
    const lip = first.back - 0.7
    const under = t === 0 ? 0 : first.y - 2.2
    ring(lip, under, lip, first.y + 0.25, t === 0 ? CONCRETE_2 : CONCRETE)
    // The ribbon of lights along the front.
    ring(lip - 0.06, first.y - (t === 0 ? 0.95 : 1.1), lip - 0.06, first.y - 0.05, CONCRETE, 1)
    ring(lip, first.y - 0.1, last.back + tier.deep, last.y - 0.1, t % 2 ? CONCRETE_2 : CONCRETE)
    top = last.y
    back = last.back + tier.deep
  })
  ring(back, 0, back, top + 9, CONCRETE)
  const lipIn = back - 21
  ring(lipIn, top + 8.4, back + 1, top + 8.8, ROOF)
  ring(lipIn, top + 8.4, back + 1, top + 11, ROOF)
  ring(lipIn, top + 7.9, lipIn, top + 9.2, ROOF_EDGE)
  if (!bowl.towers) {
    ring(lipIn + 0.7, top + 8.0, lipIn + 1.7, top + 8.0, LAMP, 2)
    const n = 26
    for (let i = 0; i < n; i++) {
      const s = spotAt(bowl, lipIn, ((i + 0.5) / n) * perimeter(bowl, lipIn))
      lamps.push([s.x, top + 8, s.z])
    }
  } else {
    // Six of the famous towers, over the back of the top deck.
    for (let i = 0; i < 6; i++) {
      const s = spotAt(bowl, back + 6, ((i + 0.5) / 6) * perimeter(bowl, back + 6))
      lamps.push([s.x, top + 30, s.z])
    }
  }
  return { mesh: new Float32Array(out), lamps, top, back }
}

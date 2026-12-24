import type { Vec3 } from './gl'

/** Where you're watching from. `fov` is top to bottom, in degrees. */
export interface Shot {
  eye: Vec3
  at: Vec3
  fov: number
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/**
 * The coach's box: up in the stand on halfway, panning with the ball. On a phone held upright there's no
 * width for that, so you're behind your own posts instead and Queensland play up the screen.
 */
export function boxShot(x: number, z: number, aspect: number, close = 0): Shot {
  if (aspect < 0.85) {
    return {
      eye: [clamp(x, -52, 46) - 31 + close * 8, 27 - close * 7, z * 0.62],
      at: [clamp(x, -52, 46) + 7, 0, z * 0.74],
      fov: 50 - close * 9,
    }
  }
  const px = clamp(x, -43, 43)
  // Narrower windows see less of the length, so lean in less.
  const wide = clamp((1.75 - aspect) * 9, 0, 9)
  return {
    eye: [px * 0.9, 27 - close * 9, 66 - close * 20],
    at: [px, 0.5 - close * 0.5, z * (0.3 + close * 0.45) - 5 + close * 4],
    fov: 27 + wide - close * 3,
  }
}

/** Round the back of the scorer, looking up at the stand going off behind him. */
export function tryShot(x: number, z: number, dir: number, t: number, aspect: number): Shot {
  const tall = aspect < 0.85
  return {
    eye: [x - dir * (tall ? 24 : 21), 4 + t * 0.9, z * 0.8 + (z > 0 ? -1 : 1) * t * 1.6],
    at: [x + dir * 20, tall ? 7.5 : 8, z * 0.2],
    fov: tall ? 64 : 46,
  }
}

/** The end where the winners' mob is, from out in the middle, for the grounds where they don't own the lot. */
export function endShot(now: number, dir: number, aspect: number): Shot {
  const tall = aspect < 0.85
  const sway = Math.sin(now / 9)
  return { eye: [dir * (tall ? -4 : 2), 6, sway * 3], at: [dir * 80, tall ? 11 : 10, 0], fov: tall ? 62 : 44 }
}

/** One slow lap, for half time, full time and behind the paperwork. */
export function lapShot(now: number, reach: number, aspect: number): Shot {
  const a = now / 21 + 0.6
  const tall = aspect < 0.85
  return {
    eye: [Math.sin(a) * (reach * 0.62), 21, Math.cos(a) * (reach * 0.42)],
    at: [Math.sin(a) * -18, 7, Math.cos(a) * -16],
    fov: tall ? 72 : 50,
  }
}

/** On the grass at halfway, both sides lined up, the far stand rising behind them. */
export function gateShot(now: number, aspect: number, still: boolean): Shot {
  const tall = aspect < 0.85
  const sway = still ? 0 : Math.sin(now / 9)
  return {
    eye: [sway * 2, tall ? 7.5 : 5.4, tall ? 40 : 36],
    at: [sway * 0.8, tall ? 12 : 13.2, -40],
    fov: tall ? 62 : 43,
  }
}

/** Above your own half, looking down the team as they stand in position. */
export function sheetShot(aspect: number): Shot {
  const tall = aspect < 0.85
  return tall ? { eye: [-66, 40, 0], at: [-24, 0, 0], fov: 46 } : { eye: [-23, 40, 47], at: [-23, 0, 3], fov: 40 }
}

/** Behind the tee. The gap between the posts is always about the same size on the screen, wherever it's from. */
export function kickShot(tee: Vec3, half: number, aspect: number): Shot {
  const goal: Vec3 = [50, 0, tee[2] * 0.12]
  const run = Math.hypot(goal[0] - tee[0], goal[2] - tee[2])
  const back = 17
  const ux = (goal[0] - tee[0]) / run
  const uz = (goal[2] - tee[2]) / run
  const share = aspect < 1.1 ? ((2 * half) / 320) * 1.5 * aspect : ((2 * half) / 156) * 0.86
  const tan = 5.5 / (2 * (run + back) * share)
  return {
    eye: [tee[0] - ux * back, 5.6, tee[2] - uz * back],
    at: [goal[0], 2.9, goal[2]],
    fov: clamp((Math.atan(tan) * 360) / Math.PI, 14, 62),
  }
}

/** A stiff-ish arm on the camera: `rate` higher is quicker. Far moves are flown, not cut. */
export function easeShot(from: Shot, to: Shot, dt: number, rate: number): Shot {
  const k = 1 - Math.exp(-dt * rate)
  const mix = (a: Vec3, b: Vec3): Vec3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]
  return { eye: mix(from.eye, to.eye), at: mix(from.at, to.at), fov: from.fov + (to.fov - from.fov) * k }
}

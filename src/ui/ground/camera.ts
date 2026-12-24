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

/** Behind your own line, high enough to see what's been chalked in front of it. Your left is their left. */
export function planShot(aspect: number): Shot {
  if (aspect < 0.85) return { eye: [-41, 27, 0], at: [2, 0, 0], fov: 58 }
  return { eye: [-30, 14, 0], at: [6, -1, 0], fov: 46 }
}

/** Down low in front of the plinths on halfway, drifting along them. */
export function plinthShot(now: number, aspect: number, still: boolean): Shot {
  const tall = aspect < 0.85
  const sway = still ? 0 : Math.sin(now / 11)
  return { eye: [sway * (tall ? 1 : 3), tall ? 9 : 6, tall ? 36 : 36], at: [sway * (tall ? 0.6 : 2), tall ? 6 : 4, -40], fov: tall ? 58 : 44 }
}

const LENS = 50
const HALF_LENS = Math.tan((LENS * Math.PI) / 360)
/** How far down you're looking at the team sheet: enough to tell the rows apart, and still see the crowd. */
const TILT = Math.atan(0.68 * 2 * HALF_LENS)
/** The front row packs down this far short of halfway. */
const FRONT = -3
/** As deep as the side can stand before the bench is up in the seats. */
const DEEP = 50

/** Where the rows of the team sheet sit in the window, in pixels: the front row's boots, the back row's, and how tall to draw the back row. */
export interface SheetFrame {
  w: number
  h: number
  top: number
  bottom: number
  man: number
}

const MAN_TALL = 2.9

/** From behind your own line, looking down the team: your left is their left. */
export function sheetShot({ h, top, bottom, man }: SheetFrame): Shot {
  const f = h / 2 / HALF_LENS
  // On a small screen the men are small, which would put you miles away. So look down more steeply instead.
  for (let tilt = TILT; ; tilt += 0.02) {
    const away = (y: number) => {
      const n = (h / 2 - y) / f
      const s = 1 / (Math.sin(tilt) - Math.cos(tilt) * n)
      return { s, x: s * (Math.cos(tilt) + Math.sin(tilt) * n) }
    }
    const up = (f * MAN_TALL * Math.cos(tilt)) / (away(bottom).s * man)
    if (up * (away(top).x - away(bottom).x) > DEEP && tilt < 1.3) continue
    const eye: Vec3 = [FRONT - up * away(top).x, up, 0]
    return { eye, at: [eye[0] + Math.cos(tilt) * 10, up - Math.sin(tilt) * 10, 0], fov: LENS }
  }
}

/** The bit of grass under a point in the window, for a camera looking straight down the ground. */
export function grassAt(shot: Shot, w: number, h: number, px: number, py: number): { x: number; z: number } {
  const f = h / 2 / Math.tan((shot.fov * Math.PI) / 360)
  const tilt = Math.atan2(shot.eye[1] - shot.at[1], shot.at[0] - shot.eye[0])
  const n = (h / 2 - py) / f
  const s = shot.eye[1] / Math.max(0.02, Math.sin(tilt) - Math.cos(tilt) * n)
  return { x: shot.eye[0] + s * (Math.cos(tilt) + Math.sin(tilt) * n), z: shot.eye[2] + (s * (px - w / 2)) / f }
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

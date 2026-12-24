import type { Side } from '../../engine'
import type { Pose } from './play'
import { rgb } from './gl'
import type { Vec3 } from './gl'

/**
 * Footballers, out of boxes: the same blocky men as the badge on the tin, stood up. A pose is just a
 * handful of angles, and everyone eases from one pose to the next.
 */
export interface Limbs {
  /** Tipping forward, and how far off the ground his hips are. */
  lean: number
  drop: number
  armL: number
  armR: number
  legL: number
  legR: number
}

const STAND: Limbs = { lean: 0.06, drop: 0, armL: 0.1, armR: 0.1, legL: 0, legR: 0 }
const POSES: Record<Pose, Limbs> = {
  stand: STAND,
  run: STAND,
  down: { lean: 1.45, drop: -0.95, armL: 1.6, armR: 0.8, legL: -0.2, legR: 0.25 },
  tackle: { lean: 0.95, drop: -0.45, armL: 1.5, armR: 1.5, legL: 0.5, legR: -0.4 },
  dive: { lean: 1.5, drop: -0.8, armL: 2.9, armR: 2.9, legL: -0.15, legR: 0.2 },
  joy: { lean: -0.12, drop: 0, armL: 2.7, armR: 2.9, legL: 0, legR: 0 },
  gutted: { lean: 0.5, drop: -0.08, armL: 0.5, armR: 0.5, legL: 0.12, legR: -0.12 },
  kick: { lean: -0.2, drop: 0, armL: 1.1, armR: -0.7, legL: -0.25, legR: 1.25 },
}

export interface Man {
  side: Side | 'REF'
  slot: number
  number: number
  x: number
  z: number
  /** Where he's off to. */
  tx: number
  tz: number
  heading: number
  /** Metres a second, for the legs. */
  speed: number
  stride: number
  pose: Pose
  face: { x: number; z: number } | null
  limbs: Limbs
  hop: number
  skin: Vec3
  hair: Vec3
  hidden: boolean
}

const SKIN = ['#e0ac82', '#c68a5c', '#8a5a3a', '#6b4329'].map(rgb)
const HAIR = ['#1a0e0a', '#3b2417', '#2a1a12', '#6b4a24'].map(rgb)

export function newMan(side: Man['side'], slot: number, x: number, z: number): Man {
  const roll = slot * 7 + (side === 'QLD' ? 1 : 0)
  return {
    side, slot, number: slot + 1, x, z, tx: x, tz: z, heading: side === 'NSW' ? -Math.PI / 2 : Math.PI / 2, speed: 0, stride: slot, pose: 'stand', face: null,
    limbs: { ...STAND }, hop: 0, skin: SKIN[roll % 4], hair: HAIR[(roll * 3 + 1) % 4], hidden: false,
  }
}

interface Kit { shirt: Vec3; trim: Vec3; shorts: Vec3; sock: Vec3 }
const KITS: Record<Man['side'], Kit> = {
  QLD: { shirt: rgb('#8d1839'), trim: rgb('#f4c430'), shorts: rgb('#5a0d25'), sock: rgb('#8d1839') },
  NSW: { shirt: rgb('#6fb4ea'), trim: rgb('#ffffff'), shorts: rgb('#123a6b'), sock: rgb('#6fb4ea') },
  REF: { shirt: rgb('#f2e23a'), trim: rgb('#2a2a2e'), shorts: rgb('#16181d'), sock: rgb('#16181d') },
}
const BRONZE: Kit & { skin: Vec3 } = { shirt: rgb('#b0743a'), trim: rgb('#e3ab62'), shorts: rgb('#7a4b24'), sock: rgb('#b0743a'), skin: rgb('#c98a4a') }
const MUD = rgb('#6b5130')
const BOOT = rgb('#17120f')
const BALL = rgb('#fff6dc')
const LACE = rgb('#a63a26')

/** A growing list of boxes: 16 floats each, three matrix rows and a colour. */
export class Boxes {
  data = new Float32Array(16 * 2600)
  count = 0

  reset(): void {
    this.count = 0
  }

  /** A box by its three axes (already scaled) and its middle. */
  axes(a: Vec3, b: Vec3, c: Vec3, m: Vec3, col: Vec3, glow = 1): void {
    if ((this.count + 1) * 16 > this.data.length) {
      const bigger = new Float32Array(this.data.length * 2)
      bigger.set(this.data)
      this.data = bigger
    }
    const d = this.data
    let o = this.count++ * 16
    for (let i = 0; i < 3; i++) {
      d[o++] = a[i]
      d[o++] = b[i]
      d[o++] = c[i]
      d[o++] = m[i]
    }
    d[o++] = col[0]
    d[o++] = col[1]
    d[o++] = col[2]
    d[o] = glow
  }

  /** A box square to the ground. */
  box(x: number, y: number, z: number, w: number, h: number, d: number, col: Vec3, glow = 1): void {
    this.axes([w, 0, 0], [0, h, 0], [0, 0, d], [x, y, z], col, glow)
  }
}

/** Bigger than life, or you'd never pick him from the back of the grandstand. */
export const MAN_SCALE = 1.5

const mix = (a: Vec3, b: Vec3, t: number): Vec3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]

/** Ease everyone toward where they should be. `rate` 1 means get there now. */
export function moveMan(m: Man, dt: number, rush: number, snap: boolean): void {
  const dx = m.tx - m.x
  const dz = m.tz - m.z
  const gap = Math.hypot(dx, dz)
  const k = snap ? 1 : 1 - Math.exp(-dt * 5.2 * rush)
  const vx = dx * k
  const vz = dz * k
  m.x += vx
  m.z += vz
  m.speed = snap || dt === 0 ? 0 : Math.hypot(vx, vz) / dt
  m.stride += Math.min(m.speed, 15 * rush) * dt * 1.15
  const running = m.speed > 1.1
  const want = running ? Math.atan2(vx, vz) : m.face ? Math.atan2(m.face.x - m.x, m.face.z - m.z) : m.heading
  let turn = ((want - m.heading + Math.PI * 3) % (Math.PI * 2)) - Math.PI
  if (turn < -Math.PI) turn += Math.PI * 2
  m.heading += turn * (snap ? 1 : 1 - Math.exp(-dt * 11 * rush))

  // He holds his run until he's there; then the pose takes over.
  const there = gap < 1.7
  const pose = POSES[there ? m.pose : 'run']
  const swing = running && (!there || m.pose === 'run') ? Math.sin(m.stride) * Math.min(1, m.speed / 5) : 0
  const lean = running && !there ? 0.26 : 0
  const ease = snap ? 1 : 1 - Math.exp(-dt * 13 * rush)
  const l = m.limbs
  l.lean += (pose.lean + lean - l.lean) * ease
  l.drop += (pose.drop - l.drop) * ease
  l.armL += (pose.armL - swing * 1.0 - l.armL) * ease
  l.armR += (pose.armR + swing * 1.0 - l.armR) * ease
  l.legL += (pose.legL + swing * 0.95 - l.legL) * ease
  l.legR += (pose.legR - swing * 0.95 - l.legR) * ease
}

export interface Dress {
  /** 0 to 1: how far through a wet night. The forwards wear it first; the wingers might get home clean. */
  mud?: number
  /** Ball under his arm. */
  ball?: boolean
  bronze?: boolean
  scale?: number
  y?: number
}

/** Draws him, and hands back the middle of his back for the number. */
export function pushMan(out: Boxes, m: Man, dress: Dress = {}): { at: Vec3; right: Vec3; up: Vec3; out: Vec3 } {
  const S = (dress.scale ?? 1) * MAN_SCALE
  const kit = dress.bronze ? BRONZE : KITS[m.side]
  const skin = dress.bronze ? BRONZE.skin : m.skin
  const hair = dress.bronze ? BRONZE.shorts : m.hair
  const mud = dress.mud ?? 0
  const dirt = (from: number, over: number) => Math.min(0.75, Math.max(0, mud - from) * over)
  const { lean, drop, armL, armR, legL, legR } = m.limbs
  const s = Math.sin(m.heading)
  const c = Math.cos(m.heading)
  const fwd: Vec3 = [s, 0, c]
  const right: Vec3 = [-c, 0, s]
  const hipY = (dress.y ?? 0) + (0.84 + drop) * S + m.hop
  const hip: Vec3 = [m.x, hipY, m.z]

  /** A frame tipped forward by `a` about his own left-right axis. */
  const frame = (a: number): [Vec3, Vec3] => {
    const ca = Math.cos(a)
    const sa = Math.sin(a)
    return [[fwd[0] * sa, ca, fwd[2] * sa], [fwd[0] * ca, -sa, fwd[2] * ca]]
  }
  const part = (o: Vec3, [up, front]: [Vec3, Vec3], x: number, y: number, z: number, w: number, h: number, d: number, col: Vec3) => {
    const at: Vec3 = [0, 1, 2].map((i) => o[i] + (right[i] * x + up[i] * y + front[i] * z) * S) as Vec3
    out.axes(right.map((v) => v * w * S) as Vec3, up.map((v) => v * h * S) as Vec3, front.map((v) => v * d * S) as Vec3, at, col)
    return at
  }

  for (const [x, a] of [[-0.16, legL], [0.16, legR]] as const) {
    // On the deck, his legs go out behind him.
    const f = frame(Math.PI + -a * 1 + (drop < -0.6 ? lean : 0))
    part(hip, f, x, 0.14, 0, 0.29, 0.32, 0.32, mix(kit.shorts, MUD, dirt(0.4 + (m.slot % 4) * 0.12, 1.4)))
    part(hip, f, x, 0.38, 0, 0.21, 0.2, 0.22, skin)
    part(hip, f, x, 0.61, 0, 0.23, 0.28, 0.24, mix(kit.sock, MUD, dirt(0.15 + (m.slot % 5) * 0.1, 1.8)))
    part(hip, f, x, 0.8, -0.05, 0.23, 0.12, 0.36, dress.bronze ? BRONZE.shorts : BOOT)
  }
  const body = frame(lean)
  const shirt = mix(kit.shirt, MUD, dirt(0.6 + (m.slot % 3) * 0.12, 1.3))
  part(hip, body, 0, 0.32, 0, 0.64, 0.64, 0.36, shirt)
  part(hip, body, 0, 0.36, 0, 0.66, 0.13, 0.38, kit.trim)
  part(hip, body, 0, 0.84, 0.02, 0.36, 0.38, 0.36, skin)
  part(hip, body, 0, 1.01, -0.03, 0.4, 0.14, 0.4, hair)
  const shoulder: Vec3 = [0, 1, 2].map((i) => hip[i] + body[0][i] * 0.56 * S) as Vec3
  const held = dress.ball
  for (const [x, a] of [[-0.41, armL], [0.41, held ? 0.9 : armR]] as const) {
    const f = frame(Math.PI - a + lean * 0.5)
    part(shoulder, f, x, 0.12, 0, 0.19, 0.28, 0.24, shirt)
    part(shoulder, f, x, 0.4, 0, 0.16, 0.32, 0.18, skin)
  }
  if (held) {
    part(hip, body, 0.36, 0.3, 0.26, 0.26, 0.26, 0.42, BALL)
    part(hip, body, 0.36, 0.3, 0.26, 0.28, 0.28, 0.09, LACE)
  }
  const back = [0, 1, 2].map((i) => hip[i] + (body[0][i] * 0.36 - body[1][i] * 0.2) * S) as Vec3
  return { at: back, right, up: body[0], out: body[1].map((v) => -v) as Vec3 }
}

/** The ball on its own, tumbling. */
export function pushBall(out: Boxes, x: number, y: number, z: number, spin: number, size = 1): void {
  const c = Math.cos(spin)
  const s = Math.sin(spin)
  const S = MAN_SCALE * size
  out.axes([0, 0, 0.3 * S], [c * 0.44 * S, s * 0.44 * S, 0], [-s * 0.3 * S, c * 0.3 * S, 0], [x, y, z], BALL)
  out.axes([0, 0, 0.32 * S], [c * 0.09 * S, s * 0.09 * S, 0], [-s * 0.32 * S, c * 0.32 * S, 0], [x, y, z], LACE)
}

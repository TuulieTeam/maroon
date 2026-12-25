import type { MatchEvent, Side } from '../../engine'
import { kickOffScene, sceneFor } from '../ground/play'
import type { OnField, Pose, Scene } from '../ground/play'

/** One of the twenty-six, wherever he is right now. Metres: x from -50 to 50 between the lines, z from -34 to 34 across. */
export interface Man {
  side: Side
  /** 0 to 12, his place in the side. */
  slot: number
  number: number
  name: string
  x: number
  z: number
  /** Metres a second. */
  speed: number
  /** Radians. 0 is the way Queensland run. */
  heading: number
  pose: Pose
  hasBall: boolean
  /** Metres covered, so his legs match the ground. */
  stride: number
}

export interface Ball {
  x: number
  z: number
  height: number
  inFlight: boolean
}

/** Further than this between two events and nobody could have run it: put them there. */
const LEAP = 3
/** Seconds for a pass to get there. */
const PASS = 0.22

/**
 * Gets everybody from one event to the next. `play.ts` says where they should be; this says where they
 * are on the way. No drawing and no page, so it can be tested on its own.
 */
export class Walk {
  readonly men: Man[]
  readonly ball: Ball = { x: 0, z: 0, height: 0, inFlight: false }
  event: MatchEvent | null = null
  /** Seconds since this event came up, at the speed the match is running. */
  age = 0
  scene: Scene = kickOffScene()
  private from = { x: 0, z: 0 }
  private rush = 1

  private readonly still: boolean

  constructor(still = false) {
    this.still = still
    this.men = (['QLD', 'NSW'] as const).flatMap((side) =>
      this.scene[side].map((m, slot) => ({
        side, slot, number: slot + 1, name: '', x: m.x, z: m.z, speed: 0, heading: side === 'QLD' ? 0 : Math.PI, pose: 'stand' as Pose, hasBall: false, stride: 0,
      })),
    )
  }

  /** Bring up an event. Saying the same one again only changes who's on, or how fast it's going. */
  play(event: MatchEvent, on: OnField, called: (id: string, name: string) => string, rush: number): void {
    this.rush = rush
    for (const m of this.men) {
      const who = on[m.side][m.slot]
      m.number = who.number
      m.name = called(who.id, who.name)
    }
    if (this.event?.seq === event.seq) {
      this.event = event
      return
    }
    const snap = this.still || !this.event || event.seq - this.event.seq > LEAP
    this.event = event
    this.age = 0
    this.from = { x: this.ball.x, z: this.ball.z }
    this.scene = sceneFor(event, this.scene.ball, on)
    const { carrier, flight, ball } = this.scene
    for (const m of this.men) {
      const mark = this.scene[m.side][m.slot]
      m.hasBall = carrier?.side === m.side && carrier.slot === m.slot
      if (!snap) continue
      m.x = mark.x
      m.z = mark.z
      m.speed = 0
    }
    if (snap) {
      const at = flight ? flight.from : ball
      this.from = { x: at.x, z: at.z }
    }
  }

  step(dt: number): void {
    const { scene, still, rush, ball } = this
    this.age += dt * rush
    const chase = still ? 1 : 1 - Math.exp(-dt * (4.2 + rush * 2.6))
    for (const m of this.men) {
      const mark = scene[m.side][m.slot]
      const dx = (mark.x - m.x) * chase
      const dz = (mark.z - m.z) * chase
      m.x += dx
      m.z += dz
      const moved = Math.hypot(dx, dz)
      m.stride += moved
      m.speed = dt > 0 && !still ? moved / dt : 0
      const settled = m.speed < 1.2
      const want = !settled ? Math.atan2(dz, dx) : mark.facing ? Math.atan2(mark.facing.z - m.z, mark.facing.x - m.x) : m.heading
      const turn = Math.atan2(Math.sin(want - m.heading), Math.cos(want - m.heading))
      m.heading += turn * (still ? 1 : Math.min(1, dt * 12))
      m.pose = settled ? mark.pose : 'run'
    }
    const { flight } = scene
    if (flight) {
      const t = still ? 1 : Math.min(1, this.age / flight.time)
      ball.x = flight.from.x + (flight.to.x - flight.from.x) * t
      ball.z = flight.from.z + (flight.to.z - flight.from.z) * t
      ball.height = Math.sin(Math.PI * t) * flight.height
      ball.inFlight = t < 1
      return
    }
    // A pass travels faster than the men do.
    const runner = this.men.find((m) => m.hasBall)
    const to = runner ?? scene.ball
    const t = still ? 1 : Math.min(1, this.age / PASS)
    ball.x = this.from.x + (to.x - this.from.x) * t
    ball.z = this.from.z + (to.z - this.from.z) * t
    ball.height = runner || t < 1 ? 1 : 0.1
    ball.inFlight = false
  }

  /** The man through and the man to beat, while the box makes up its mind. */
  get duel(): { runner: Man; last: Man } | null {
    const { duel } = this.scene
    if (!duel) return null
    const find = (w: { side: Side; slot: number }) => this.men.find((m) => m.side === w.side && m.slot === w.slot)!
    return { runner: find(duel.runner), last: find(duel.last) }
  }
}

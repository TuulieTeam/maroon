import type { AwayChoice, DefenceStyle, GamePlan, MatchEvent, SelectedTeam, Side } from '../../engine'
import type { Player, Position } from '../../data/types'
import { POSITION_META, STARTING_POSITIONS } from '../../data/positions'

/**
 * Turns an event into where everybody should be. Purely a read-out: it can't disagree with the
 * commentary, because the commentary's event is all it knows. Queensland always attack towards +x, so
 * "which way are we going" never needs asking. No drawing in here, and no clocks.
 */
export type Pose = 'run' | 'down' | 'tackle' | 'joy' | 'gutted' | 'kick' | 'dive' | 'stand'

export interface Mark {
  x: number
  z: number
  /** What he does once he's there. */
  pose: Pose
  /** Which way he's looking when he isn't running, as a point on the ground. */
  facing?: { x: number; z: number }
}

/** Man 0 to 12, in jersey order. */
export interface Who {
  side: Side
  slot: number
}

export interface Flight {
  from: { x: number; z: number }
  to: { x: number; z: number }
  height: number
  /** Seconds in the air at normal speed. */
  time: number
}

export interface Scene {
  QLD: Mark[]
  NSW: Mark[]
  ball: { x: number; z: number }
  /** Who's got it. Nobody, if it's in the air or on the deck. */
  carrier: Who | null
  flight: Flight | null
  /** One man to beat: the man through, and the last man. */
  duel: { runner: Who; last: Who } | null
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
/** 0 is the far touchline, 1 the near one: Queensland's left and right. */
export const acrossZ = (t: number) => (t - 0.5) * 60
export const fieldX = (metres: number) => metres - 50

/** By jersey: metres behind the ball, and place across the field from THEIR left (0) to right (1). */
const ATTACK: Array<[back: number, across: number]> = [
  [15, 0.5], [9, 0.95], [7, 0.82], [7, 0.18], [9, 0.05], [7, 0.34], [5, 0.62],
  [5, 0.43], [1.4, -1], [5, 0.57], [6, 0.26], [6, 0.74], [4, 0.5],
]
/** The line, from their own left to right. The fullback sits behind it. */
const LINE = [4, 3, 10, 5, 9, 12, 8, 7, 11, 6, 2, 1]

/** Where the last man is, in metres ahead of the runner and toward the middle. It shows what the gold line says. */
export const LAST_MAN: Record<AwayChoice, [ahead: number, inside: number]> = {
  BACK: [15, 8.4],
  PASS: [7, 0],
  CHIP: [5, 1.6],
  RUSH: [11, 2.1],
  SIDELINE: [9, 10.5],
  STALL: [13, 3.2],
}

const SPOKEN = new Set<MatchEvent['type']>([
  'COLOR', 'DECISION', 'TACTICS', 'RALLY', 'INTERCHANGE', 'HEAD_KNOCK', 'HIA_PASS', 'HIA_FAIL', 'SIN_BIN', 'SEND_OFF',
  'SIN_BIN_RETURN', 'INJURY_REPLACEMENT', 'RESERVE_ACTIVATED', 'CHALLENGE_WON', 'CHALLENGE_LOST', 'FOUL_PLAY',
])
const GOAL_SHOTS = new Set<MatchEvent['type']>(['CONVERSION', 'PENALTY_GOAL', 'PENALTY_GOAL_MISS', 'FIELD_GOAL'])
/** Plays where the man with the ball is worth naming. */
export const CARRIES = new Set<MatchEvent['type']>(['HIT_UP', 'TACKLE', 'MISSED_TACKLE', 'HALF_BREAK', 'LINE_BREAK', 'OFFLOAD'])

export const isGood = (e: MatchEvent) => e.type === 'PENALTY_GOAL' || e.type === 'FIELD_GOAL' || (e.type === 'CONVERSION' && e.reason === 'made')

/** The attacking side's lane (each side's left is the other's right), jittered so no two hit-ups match. */
export function laneZ(e: MatchEvent, attacking: Side): number {
  const wobble = (((e.seq * 2654435761) >>> 0) / 4294967296 - 0.5) * 0.16
  // A penalty's channel is the DEFENDING side's.
  const facing = e.type === 'PENALTY' ? e.side : attacking
  const channel = e.decision?.away?.channel ?? e.channel
  const base = channel === 'LEFT' ? 0.2 : channel === 'RIGHT' ? 0.8 : 0.5
  return acrossZ((facing === 'QLD' ? base : 1 - base) + wobble)
}

/** Who's wearing what, right now: the thirteen who started, with every change so far made. */
export interface OnField {
  QLD: Array<{ id: string; name: string; number: number }>
  NSW: Array<{ id: string; name: string; number: number }>
}

export function startersOf(qld: SelectedTeam, nsw: SelectedTeam): OnField {
  const thirteen = (t: SelectedTeam) => STARTING_POSITIONS.map((p) => ({ id: t.lineup[p].id, name: t.lineup[p].name, number: POSITION_META[p].jersey }))
  return { QLD: thirteen(qld), NSW: thirteen(nsw) }
}

export const numbersOf = (t: SelectedTeam): Map<string, number> =>
  new Map((Object.entries(t.lineup) as Array<[Position, Player]>).map(([p, man]) => [man.id, POSITION_META[p].jersey]))

/** Fold one change in. Returns the same object when nobody moved. */
export function applyChange(on: OnField, e: MatchEvent, numbers: Record<Side, Map<string, number>>): OnField {
  if (!e.playerOff || !e.playerOn) return on
  const { playerOff: off, playerOn: fresh } = e
  const slot = on[e.side].findIndex((m) => m.id === off.id)
  if (slot < 0) return on
  const next = [...on[e.side]]
  next[slot] = { id: fresh.id, name: fresh.name, number: numbers[e.side].get(fresh.id) ?? 0 }
  return { ...on, [e.side]: next }
}

/** Calls name men the way a caller does: surname only. */
const called = (surname: string) => (m: { name: string }) => m.name.split(/\s+/).at(-1) === surname

const other = (s: Side): Side => (s === 'QLD' ? 'NSW' : 'QLD')

export function kickOffScene(): Scene {
  const spread = (side: Side): Mark[] =>
    STARTING_POSITIONS.map((_, i) => {
      const s = side === 'QLD' ? -1 : 1
      const [back, across] = ATTACK[i]
      const t = across < 0 ? 0.5 : across
      return { x: s * (12 + back * 1.6 + (i % 3) * 2), z: acrossZ(side === 'QLD' ? t : 1 - t), pose: 'stand', facing: { x: 0, z: 0 } }
    })
  return { QLD: spread('QLD'), NSW: spread('NSW'), ball: { x: 0, z: 0 }, carrier: null, flight: null, duel: null }
}

type Path = Array<{ x: number; z: number }>

/** Where a plan sends the ball: your left, straight up, or your right. */
const LANE = { LEFT: -21, MIDDLE: 0, RIGHT: 21 }

/**
 * The game plan, walked through on the grass. Your men lean the way you're going to play, the arrows say
 * how, and the marks behind them are what the line does without the ball. The Blues stand the way the
 * scouting says they defend, so what you see is what you've been told.
 */
export function planScene(plan: GamePlan, theirs: DefenceStyle): { QLD: Mark[]; NSW: Mark[]; ball: { x: number; z: number }; runs: Path[]; wall: Path[] } {
  const lane = plan.focus === 'BALANCED' ? 0 : LANE[plan.focus]
  const ball = { x: -5, z: lane * 0.45 }
  const ahead = { x: 40, z: lane * 0.6 }
  const QLD = ATTACK.map(([back, across]): Mark => ({
    x: ball.x - back * 0.95 - 0.8,
    z: clamp(across < 0 ? ball.z : acrossZ(across) * 0.82 + lane * 0.28, -31, 31),
    pose: 'stand',
    facing: ahead,
  }))
  const line = { HOLD: 9, RUSH: 5.5, SLIDE: 11 }[theirs]
  const NSW: Mark[] = ATTACK.map(() => ({ x: 30, z: 0, pose: 'stand', facing: ball }))
  LINE.forEach((slot, i) => {
    NSW[slot] = { x: line, z: acrossZ(1 - (i + 0.5) / LINE.length), pose: 'stand', facing: ball }
  })

  const run = (to: number, reach: number): Path => {
    const from = { x: ball.x + 1.6, z: ball.z + (to - ball.z) * 0.12 }
    // Throw it, and it goes through hands to get there. Safe hands go straight up the guts of the lane.
    if (plan.style === 'EXPANSIVE') {
      const wide = to === 0 ? 7 : Math.sign(to) * 5
      return [from, { x: 0, z: (from.z + to) / 2 - wide }, { x: 4, z: to + wide * 0.7 }, { x: reach, z: to }]
    }
    if (plan.style === 'CONTROL') return [from, { x: 1, z: to }, { x: reach - 5, z: to }]
    return [from, { x: 3, z: to }, { x: reach, z: to }]
  }
  const runs = plan.focus === 'BALANCED' ? [run(LANE.LEFT, 13), run(0, 13), run(LANE.RIGHT, 13)] : [run(lane, 20)]

  const back = ball.x - 18
  const posts = [-25, -15, -5, 5, 15, 25]
  const wall: Path[] =
    plan.defence === 'HOLD'
      ? [[{ x: back, z: -28 }, { x: back, z: 28 }]]
      : posts.map((z) => (plan.defence === 'RUSH' ? [{ x: back - 1.5, z }, { x: back + 1.8, z }] : [{ x: back, z: z - Math.sign(z) * 3 }, { x: back, z: z + Math.sign(z) * 1.6 }]))
  return { QLD, NSW, ball, runs, wall }
}

/** `was` is where the ball had got to. */
export function sceneFor(e: MatchEvent, was: { x: number; z: number }, on: OnField): Scene {
  const live = e.live
  if (!live || e.type === 'KICKOFF' || e.type === 'GOLDEN_POINT' || e.type === 'HALF_TIME') return kickOffScene()
  if (e.type === 'FULL_TIME') return fullTime(e)

  const attacking = e.type === 'TRY' ? e.side : live.possession
  const dir = attacking === 'QLD' ? 1 : -1
  const away = e.decision?.away
  const slotOf = (side: Side, match: (m: { id: string; name: string }) => boolean, fallback: number) => {
    const i = on[side].findIndex(match)
    return i < 0 ? fallback : i
  }

  let x = fieldX(live.field)
  let z = away ? laneZ(e, attacking) : SPOKEN.has(e.type) || !e.channel ? was.z : laneZ(e, attacking)
  if (away) x = fieldX(clamp(live.field + dir * 6, 3, 97))
  if (e.type === 'TRY') x = dir * 54
  z = clamp(z, -31, 31)

  // Only one of the men in possession has it. If the event names him, that's him.
  let carrier: Who | null = null
  if (away) carrier = { side: attacking, slot: slotOf(attacking, called(away.runner), 3) }
  else if (e.attacker && (CARRIES.has(e.type) || e.type === 'TRY' || e.type === 'KICK' || GOAL_SHOTS.has(e.type) || e.type === 'ERROR')) {
    carrier = { side: attacking, slot: slotOf(attacking, (m) => m.id === e.attacker!.id, 12) }
  }

  const attack: Mark[] = ATTACK.map(([back, across]) => ({
    x: x - dir * back,
    z: across < 0 ? z : acrossZ(attacking === 'QLD' ? across : 1 - across),
    pose: 'stand',
    facing: { x, z },
  }))
  const defence: Mark[] = ATTACK.map(() => ({ x: x + dir * 26, z: z * 0.4, pose: 'stand', facing: { x, z } }))
  LINE.forEach((slot, i) => {
    const t = (i + 0.5) / LINE.length
    defence[slot] = { x: x + dir * 8, z: acrossZ(attacking === 'QLD' ? 1 - t : t), pose: 'stand', facing: { x, z } }
  })

  const scene: Scene = { QLD: [], NSW: [], ball: { x, z }, carrier, flight: null, duel: null }
  const nearest = (n: number, skip = 0) =>
    [...LINE].sort((a, b) => Math.abs(defence[a].z - z) - Math.abs(defence[b].z - z)).slice(skip, skip + n)

  if (e.type === 'TRY') {
    const hero = carrier?.slot ?? 3
    attack.forEach((m, i) => {
      if (i === hero) attack[i] = { x, z, pose: 'dive' }
      else {
        const angle = (i / 12) * Math.PI * 2
        const close = i % 4 !== 0
        attack[i] = close ? { x: x + Math.cos(angle) * 3.2, z: z + Math.sin(angle) * 3.2, pose: 'joy', facing: { x, z } } : { ...m, x: x - dir * (12 + i), pose: 'joy' }
      }
    })
    defence.forEach((m, i) => (defence[i] = { ...m, x: x - dir * (2 + (i % 4) * 2.5), z: m.z * 0.7 + z * 0.3, pose: 'gutted' }))
  } else if (GOAL_SHOTS.has(e.type)) {
    const spot = e.type === 'CONVERSION' ? dir * (50 - 24) : x
    const good = isGood(e)
    scene.ball = { x: spot, z }
    scene.flight = { from: { x: spot, z }, to: { x: dir * 57, z: good ? 0 : z > 0 ? -6.5 : 6.5 }, height: 11, time: 0.95 }
    if (carrier) attack[carrier.slot] = { x: spot - dir * 0.6, z: z - dir * 0.7, pose: 'kick', facing: { x: dir * 50, z: 0 } }
    attack.forEach((m, i) => { if (i !== carrier?.slot) attack[i] = { ...m, x: spot - dir * (9 + (i % 5) * 2) } })
    defence.forEach((_, i) => (defence[i] = { x: dir * 52.5, z: (i - 6) * 2.2, pose: 'stand', facing: { x: spot, z } }))
  } else if (e.type === 'KICK' || e.type === 'FORTY_TWENTY') {
    const reach = clamp(live.field + dir * (e.metres ?? 25), -5, 105)
    const height = e.kickType === 'GRUBBER' ? 0.6 : e.kickType === 'BOMB' ? 24 : 13
    const far = e.kickType === 'CROSS_FIELD' ? (z > 0 ? -27 : 27) : e.kickType === 'TOUCH' ? (z > 0 ? 35 : -35) : clamp(z * 0.5 + 9, -28, 28)
    scene.flight = { from: { x, z }, to: { x: fieldX(reach), z: far }, height, time: 0.95 }
    if (carrier) attack[carrier.slot] = { x, z, pose: 'kick', facing: { x: fieldX(reach), z: far } }
    // Everybody chases a kick.
    attack.forEach((m, i) => { if (i !== carrier?.slot && i !== 0) attack[i] = { ...m, x: x + dir * (4 + (i % 4) * 2) } })
    defence[0] = { x: fieldX(reach), z: far, pose: 'stand', facing: { x, z } }
  } else if (away) {
    const on2 = e.decision!.on as AwayChoice
    const inside = z > 0 ? -1 : 1
    const [ahead, across] = LAST_MAN[on2]
    const def = other(attacking)
    const last = slotOf(def, called(away.last), 0)
    const chasers = nearest(3)
    defence.forEach((m, i) => {
      if (i === last) defence[i] = { x: clamp(x + dir * ahead, -57, 57), z: z + inside * across, pose: 'stand', facing: { x, z } }
      // Beaten, and turning. The nearest few are hot on his heels when the cover is the clue.
      else defence[i] = { ...m, x: x - dir * (on2 === 'STALL' && chasers.includes(i) ? 4 : 9 + (i % 3) * 2.5), facing: { x: x + dir * 30, z } }
    })
    const mates = [2, 3, 5, 6].filter((i) => i !== carrier!.slot).slice(0, 2)
    attack.forEach((m, i) => {
      if (i === carrier!.slot) attack[i] = { x, z, pose: 'run', facing: { x: x + dir * 30, z } }
      else if (on2 === 'PASS' && mates.includes(i)) {
        const k = mates.indexOf(i) + 1
        attack[i] = { x: x - dir * 1.4 * k, z: z + inside * 6.8 * k, pose: 'run', facing: { x: x + dir * 30, z } }
      } else attack[i] = { ...m, x: x - dir * (8 + i * 1.2) }
    })
    scene.duel = { runner: carrier!, last: { side: def, slot: last } }
  } else {
    if (carrier && CARRIES.has(e.type)) {
      const broke = e.type === 'LINE_BREAK' || e.type === 'HALF_BREAK'
      attack[carrier.slot] = { x, z, pose: broke || e.type === 'MISSED_TACKLE' ? 'run' : 'down', facing: { x: x + dir * 20, z } }
      if (carrier.slot === 8) attack[12] = { ...attack[12], x: x - dir * 1.4, z }
      if (e.type === 'LINE_BREAK') defence.forEach((m, i) => { if (i !== 0) defence[i] = { ...m, x: x - dir * (4 + (i % 4)), facing: { x: x + dir * 30, z } } })
      else {
        // The nearest two make the tackle. Three on a one-out hit-up.
        nearest(e.type === 'HIT_UP' ? 3 : 2).forEach((slot, k) => {
          defence[slot] = { x: x + dir * (broke ? -1.6 : 0.9), z: z + (k - 1) * 1.1 + 0.3, pose: broke ? 'dive' : 'tackle', facing: { x, z } }
        })
      }
    }
    if (e.type === 'ERROR') scene.carrier = null
  }

  // Nobody stands in the front row of the crowd.
  for (const m of [...attack, ...defence]) {
    m.x = clamp(m.x, -58, 58)
    m.z = clamp(m.z, -33.5, 33.5)
  }
  scene[attacking] = attack
  scene[other(attacking)] = defence
  return scene
}

function fullTime(e: MatchEvent): Scene {
  const { qld, nsw } = e.score
  const knot = (side: Side): Mark[] => {
    const won = side === 'QLD' ? qld > nsw : nsw > qld
    // The winners get the middle. The others are wherever they happened to stop.
    const middle = won ? 0 : side === 'QLD' ? -9 : 9
    return STARTING_POSITIONS.map((_, i) => {
      const a = (i / 13) * Math.PI * 2
      return won
        ? { x: middle + Math.cos(a) * 4.6, z: 4 + Math.sin(a) * 4.6, pose: 'joy', facing: { x: middle, z: 4 } }
        : { x: middle + ((i * 7) % 13) * 1.9 * (side === 'QLD' ? -1 : 1), z: -10 + ((i * 5) % 13) * 1.8, pose: 'gutted' }
    })
  }
  return { QLD: knot('QLD'), NSW: knot('NSW'), ball: { x: 0, z: 0 }, carrier: null, flight: null, duel: null }
}

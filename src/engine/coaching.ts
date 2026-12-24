import type { Channel, Player, Position } from '../data/types'
import type { KickType, Side } from './types'
import { fieldGoalPoints } from './ratings'
import { pick } from './rng'
import type { Rng } from './rng'

/**
 * THE COACH'S BOX — live decisions inside a deterministic match.
 *
 * `simulateMatch(setup, seed)` stays pure. The coach's decisions are plain DATA on the setup
 * (`setup.coaching.calls`), each stamped with the event seq it was made at. The engine replays the
 * match from the top and honours each call when it reaches that seq, so:
 *  - everything already shown is byte-identical (a call can never touch an event before its seq),
 *  - the future re-forks from the call onward,
 *  - setup + seed + calls is a complete, shareable replay.
 *
 * With no `coaching` block the assistant coach makes every decision with the SAME defaults and the
 * SAME rng draws, so "coached, but never touched anything" is the same match as "not coached".
 */

export type AttackFocus = 'BALANCED' | Channel
export type AttackStyle = 'CONTROL' | 'BALANCED' | 'EXPANSIVE'
export type DefenceStyle = 'HOLD' | 'RUSH' | 'SLIDE'

export interface GamePlan {
  focus: AttackFocus
  style: AttackStyle
  defence: DefenceStyle
}

export const DEFAULT_PLAN: GamePlan = { focus: 'BALANCED', style: 'BALANCED', defence: 'HOLD' }

export type DecisionKind = 'PENALTY' | 'LAST_TACKLE' | 'CHALLENGE' | 'TEAM_TALK' | 'STRIKE' | 'AWAY'
export type PenaltyChoice = 'GOAL' | 'TOUCH' | 'TAP'
export type LastTackleChoice = 'BOMB' | 'GRUBBER' | 'CROSS_FIELD' | 'FIELD_GOAL' | 'RUN' | 'CLEARING' | 'FORTY_TWENTY'
export type ChallengeChoice = 'CHALLENGE' | 'ACCEPT'
/** One man through, one man to beat. The first three are Queensland's to call in attack, the rest in defence. */
export type AwayChoice = 'BACK' | 'PASS' | 'CHIP' | 'RUSH' | 'SIDELINE' | 'STALL'
export type TeamTalk = 'FIRE_UP' | 'CALM' | 'TIGHTEN'
/** Where a shot at goal was struck: inside the posts, onto the paint, or nowhere near. KICKER = he takes it himself. */
export type Strike = 'KICKER' | 'IN' | 'POST' | 'WIDE'
export type ShotKind = 'CONVERSION' | 'PENALTY_GOAL' | 'FIELD_GOAL'

/** A shot at goal, for whoever is drawing it. */
export interface Shot {
  kind: ShotKind
  kicker: string
  /** The kicker's own chance, 0 to 1. A better boot from a better spot gives the player more to aim at. */
  odds: number
  metresOut: number
  /** Which side of the field it's from, as the kicker sees it. */
  from: Channel
  /** What landing it would mean, when it means something. */
  stakes?: string
}

export interface DecisionOption {
  id: string
  label: string
  /** What it buys and what it risks, in one plain line. */
  detail: string
  /** An honest 0–100 chance where the engine has one (goal kicks). */
  odds?: number
}

export interface Decision {
  kind: DecisionKind
  title: string
  situation: string
  /** What the box can see right now. The clue: read it right and one option is well on. */
  read?: string
  /** The option the clue points to. Never shown before the call; the review afterwards uses it. */
  on?: string
  options: DecisionOption[]
  /** What the assistant does if the coach stays silent. */
  defaultId: string
  /** Only on a STRIKE: the kick to be taken. */
  shot?: Shot
  /** Only on an AWAY: who's through, and the last man, for whoever is drawing it. */
  away?: { side: Side; channel: Channel; runner: string; last: string }
}

export type CoachCall =
  | { type: 'PLAN'; atSeq: number; plan: GamePlan }
  | { type: 'SUB'; atSeq: number; offId: string; onId: string }
  /** Take the bench off the assistant, or hand it back. */
  | { type: 'BENCH'; atSeq: number; auto: boolean }
  /** The once-a-match cry from the box. Only the first one counts. */
  | { type: 'RALLY'; atSeq: number }
  /** Answers the DECISION event whose seq is exactly `atSeq`. */
  | { type: 'DECIDE'; atSeq: number; choice: string }

export interface CoachingSetup {
  plan: GamePlan
  calls: CoachCall[]
  /** Same match up to this decision, a fresh bounce of the ball after it. For "what are the odds from here". */
  rebounce?: { atSeq: number; seed: number }
}

/** Per-event broadcast state for the pitch view. Pure read-out; nothing reads it back. */
export interface LiveState {
  /** Ball position from QUEENSLAND'S line: 0 = QLD try-line, 100 = NSW try-line. */
  field: number
  possession: Side
  tackle: number
  /** -100 (all Blue) … +100 (all Maroon). */
  momentum: number
}

/** A periodic read-out of the Maroons' shed for the bench panel. */
export interface BenchSnapshot {
  seq: number
  minute: number
  onField: Array<{ id: string; name: string; slot: Position; energy: number }>
  bench: Array<{ id: string; name: string; energy: number; usable: boolean }>
  interchangesLeft: number
  challengeLeft: boolean
  /** How hard the Blues are covering each of YOUR attacking channels, in rating points (+ = loaded up). */
  bluesCover: Record<Channel, number>
}

/**
 * A wet night. The ball is a cake of soap, so throwing it around costs more than it does in the dry and
 * safe hands travel; the kicker's planting foot goes, and a high ball is worth putting up.
 */
export const WET = {
  /** Handling errors, by how much the side is asking of the ball. On top of the plan's own. */
  error: { CONTROL: 1.12, BALANCED: 1.35, EXPANSIVE: 1.6 } as Record<AttackStyle, number>,
  offload: 0.55,
  /** Nobody steps off a greasy deck. Rating points to the attack: the wider you play, the more it costs. */
  breakPts: { CONTROL: -0.8, BALANCED: -2.2, EXPANSIVE: -4.4 } as Record<AttackStyle, number>,
  /** Off the chance of any shot at goal. */
  goal: 0.06,
  /** Extra chance a bomb is spilled, and a grubber skids on and forces the drop-out. */
  bomb: 0.08,
  grubber: 0.06,
}

export const COACHING = {
  /** Traffic multiplier on the focused channel. */
  focusWeight: 2.4,
  /** Cover shifts toward where the ball keeps going, and away from where it doesn't. */
  coverMemory: 0.045,
  coverPerShare: 26,
  coverMax: 7,
  styles: {
    CONTROL: { error: 0.66, breakPts: -3.8, fatigue: 0.94 },
    BALANCED: { error: 1, breakPts: 0, fatigue: 1 },
    EXPANSIVE: { error: 1.45, breakPts: 6, fatigue: 1.06 },
  } as Record<AttackStyle, { error: number; breakPts: number; fatigue: number }>,
  defences: {
    HOLD: { oppError: 1, breakPts: 0, metres: 1, fatigue: 1, penalty: 1 },
    RUSH: { oppError: 1.5, breakPts: 0.2, metres: 0.84, fatigue: 1.08, penalty: 1.15 },
    SLIDE: { oppError: 0.82, breakPts: -2.4, metres: 1.16, fatigue: 0.98, penalty: 0.95 },
  } as Record<DefenceStyle, { oppError: number; breakPts: number; metres: number; fatigue: number; penalty: number }>,
  /**
   * Style against style, in rating points to the attack. A rushing line leaves the outside empty, so
   * throwing it beats it and one-out footy runs into it. A sliding line covers the width and gives up
   * the middle metres, so safe hands beat it and throwing it plays into its arms.
   */
  counters: {
    HOLD: { CONTROL: 0, BALANCED: 0, EXPANSIVE: 0 },
    RUSH: { CONTROL: -2, BALANCED: 0, EXPANSIVE: 2.4 },
    SLIDE: { CONTROL: 2.4, BALANCED: 0, EXPANSIVE: -2.4 },
  } as Record<DefenceStyle, Record<AttackStyle, number>>,
  /** Momentum: event swings on a ±100 bar, decaying every play; full bar = this many rating points. */
  momentum: { try: 26, lineBreak: 11, dropOut: 11, error: -10, penalty: -7, set: 3, big: 14, decay: 0.98, points: 1.5 },
  /** A side well behind plays with nothing to lose: rating points per point of deficit past `from`. */
  desperation: { from: 8, perPoint: 0.16, max: 3 },
  talkMinutes: 20,
  talks: {
    FIRE_UP: { attack: 3.2, defence: 0, error: 1.12, penalty: 1.25 },
    CALM: { attack: 0, defence: 0, error: 0.68, penalty: 0.65 },
    TIGHTEN: { attack: -0.4, defence: 2.4, error: 1, penalty: 1 },
  } as Record<TeamTalk, { attack: number; defence: number; error: number; penalty: number }>,
  /** Quick tap: a couple of plays against a line that isn't set. */
  tap: { plays: 3, breakPts: 4, error: 1.35 },
  /**
   * Reading the moment. Each last tackle the Blues give something away; the option that punishes it
   * gains this much, and the ones that don't are a little worse than usual, so a guess is worth
   * nothing and a good read is worth plenty.
   */
  reads: {
    GRUBBER: 0.2,
    CROSS_FIELD: 0.24,
    BOMB: 0.3,
    runBreakPts: 16,
    missed: 0.7,
    tapBreakPts: 14,
    tapUnset: 0.4,
    talkRight: 1.6,
    talkWrong: 0.6,
  },
  /**
   * QUEENSLANDER! Once a match, they lift for each other, then the legs pay for it. It bites hardest
   * with their backs to the wall: `strength` runs from `fresh` with the match going their way, up to
   * `wall` when the momentum bar is `wallAt` or worse against them.
   */
  rally: { minutes: 8, attack: 4, defence: 4, fresh: 0.4, wall: 2.2, wallAt: 40, momentum: 30, comedown: 6, tired: 1.4 },
  /** Off the paint, it's the bounce of the ball. */
  post: 0.5,
  /**
   * A man through with only the fullback to beat. Reading it right closes this share of the gap to a
   * certain try (or to a certain save); reading it wrong gives up the smaller share the other way.
   */
  away: { right: 0.28, wrong: 0.12, gap: 18, lateGap: 6 },
  /** Running it on the last: the line is up expecting the kick. */
  runLast: { breakPts: 5 },
  challenge: { contentious: 0.24, sure: 0.8, unsure: 0.4 },
  /** Minutes between last-tackle interruptions, so the box never nags. Lifted in a tight finish. */
  lastTackleGap: 7,
  goldenPointCap: 100,
} as const

export type LastTackleLook = 'GRUBBER' | 'CROSS_FIELD' | 'BOMB' | 'RUN'

const LOOK_LINES: Record<LastTackleLook, readonly string[]> = {
  GRUBBER: [
    '{fb} has crept up into the line. Nobody is home behind them.',
    'The line is flying up and there’s grass behind it.',
    '{fb} is on the wrong side of the field and hasn’t noticed.',
  ],
  CROSS_FIELD: [
    '{wing} has come in off his wing. Your winger is standing there with his hand up.',
    '{wing} is giving away a head in height out wide, and he knows it.',
    'They’ve packed the middle. {wing} is on his own out there.',
  ],
  BOMB: [
    '{fb} has his hands on his knees. He’s been running all night.',
    '{fb} fumbled the last one in the warm-up and he’s wiping his hands again.',
    'Your chasers are onside and fresh. {fb} is looking at them, not the ball.',
  ],
  RUN: [
    'Their markers are still getting up. There’s nobody at dummy half.',
    'They’ve dropped three men back for the kick. The line is thin.',
    'Two of them are arguing about who has who. The line is all over the place.',
  ],
}

/** What the Blues are giving away on this last tackle. `rng` is the look's own stream, never the match's. */
export function lastTackleLook(
  rng: Rng,
  fieldPosition: number,
  names: { fb: string; wing: string },
): { on: LastTackleLook; read: string } {
  const looks: LastTackleLook[] = fieldPosition >= 78 ? ['GRUBBER', 'CROSS_FIELD', 'BOMB', 'RUN'] : ['BOMB', 'RUN']
  const on = pick(rng, looks)
  const read = pick(rng, LOOK_LINES[on]).replace('{fb}', names.fb).replace('{wing}', names.wing)
  return { on, read }
}

/** What the shed needs, from the half they've just played. */
export function shedRead(v: { lead: number; errors: number; theirErrors: number; triesAgainst: number }): {
  on: TeamTalk
  read: string
} {
  if (v.errors >= 5 && v.errors >= v.theirErrors + 2) {
    return { on: 'CALM', read: `${v.errors} errors in the half. They’re trying to win it on every play.` }
  }
  if (v.lead <= -6) return { on: 'FIRE_UP', read: 'It’s dead quiet in there. Heads are down.' }
  if (v.triesAgainst >= 2) return { on: 'TIGHTEN', read: `${v.triesAgainst} tries let in. Nobody is talking in the line.` }
  if (v.lead >= 6) return { on: 'TIGHTEN', read: 'They’re in front and feeling good about it. The Blues will come hard.' }
  if (v.errors > v.theirErrors) return { on: 'CALM', read: 'Everyone is talking at once. They’re wound up tight.' }
  return { on: 'FIRE_UP', read: 'They’re going through the motions. It’s there to be won and they’re waiting for someone else to do it.' }
}

export interface TalkEffect {
  attack: number
  defence: number
  error: number
  penalty: number
}

/** A talk that fits the half they've had lands harder. One that doesn't goes in one ear and out the other. */
export function talkEffect(talk: TeamTalk, fits: boolean): TalkEffect {
  const t = COACHING.talks[talk]
  const k = fits ? COACHING.reads.talkRight : COACHING.reads.talkWrong
  // Only the good side of the talk scales. The price stays the price.
  const good = (v: number) => (v > 0 ? v * k : v)
  const mult = (v: number) => (v < 1 ? 1 - (1 - v) * Math.min(k, 1.35) : v)
  return { attack: good(t.attack), defence: good(t.defence), error: mult(t.error), penalty: mult(t.penalty) }
}

/** How the look changes this kick's chances. Null-effect for kicks that aren't about beating the line. */
export function readEdge(type: KickType, on: string): { add: number; scale: number } {
  if (type !== 'GRUBBER' && type !== 'CROSS_FIELD' && type !== 'BOMB') return { add: 0, scale: 1 }
  return type === on ? { add: COACHING.reads[type], scale: 1 } : { add: 0, scale: COACHING.reads.missed }
}

/** Chance of landing a penalty goal: the boot, the distance, and how wide out it is. */
export function goalOdds(kicker: Player, fieldPosition: number, channel: Channel, wet = false): number {
  const distance = Math.max(0, 92 - fieldPosition)
  const angle = channel === 'MIDDLE' ? 0 : 0.09
  const p = 0.62 + (kicker.goalKicking / 99) * 0.38 - distance * 0.0085 - angle - (wet ? WET.goal : 0)
  return Math.min(0.97, Math.max(0.08, p))
}

export interface PenaltyView {
  fieldPosition: number
  /** Kicking side's score minus the other side's. */
  lead: number
  clock: number
  odds: number
}

/** The assistant's penalty call, for both sides. `roll` is one match-rng draw. */
export function autoPenalty(v: PenaltyView, roll: number): PenaltyChoice {
  if (v.fieldPosition < 60 || v.odds < 0.55) return 'TOUCH'
  if (v.clock >= 80) return 'GOAL'
  if (v.clock >= 60 && v.lead >= -2 && v.lead <= 6) return 'GOAL'
  if (v.lead < -6 && v.clock >= 50) return 'TOUCH'
  return roll < 0.3 ? 'GOAL' : 'TOUCH'
}

export interface BluesView {
  clock: number
  /** NSW score minus QLD score. */
  lead: number
  /** NSW attack rating minus the QLD cover it runs at, by NSW attacking channel. */
  edges: Record<Channel, number>
  previous: GamePlan
  /** How this Blues side likes to defend when the scoreboard isn't telling them otherwise. */
  habit?: DefenceStyle
}

/** The Blues coach. Hunts your softest edge, opens up when behind, shuts up shop in front. No rng. */
export function bluesPlan(v: BluesView): GamePlan {
  const best = v.edges.LEFT >= v.edges.RIGHT ? 'LEFT' : 'RIGHT'
  const other = best === 'LEFT' ? 'RIGHT' : 'LEFT'
  const focus: AttackFocus = v.edges[best] - Math.max(v.edges[other], v.edges.MIDDLE) >= 1.5 ? best : 'BALANCED'
  if (v.clock >= 55 && v.lead <= -8) return { focus, style: 'EXPANSIVE', defence: 'RUSH' }
  if (v.clock >= 62 && v.lead >= 8) return { focus: 'BALANCED', style: 'CONTROL', defence: 'SLIDE' }
  return { focus, style: 'BALANCED', defence: v.habit ?? 'HOLD' }
}

const CHANNEL_WORD: Record<Channel, string> = { LEFT: 'left', MIDDLE: 'middle', RIGHT: 'right' }

/** The runner's message, read out when a new plan reaches the field. */
export function planMessage(from: GamePlan, to: GamePlan): string {
  const parts: string[] = []
  if (from.focus !== to.focus) {
    parts.push(
      to.focus === 'BALANCED'
        ? 'use the whole field'
        : to.focus === 'MIDDLE'
          ? 'straight up the middle'
          : `send it down the ${CHANNEL_WORD[to.focus]}`,
    )
  }
  if (from.style !== to.style) {
    parts.push({ CONTROL: 'complete your sets', BALANCED: 'play what’s in front of you', EXPANSIVE: 'throw it around' }[to.style])
  }
  if (from.defence !== to.defence) {
    parts.push({ HOLD: 'hold the line in defence', RUSH: 'get up in their faces', SLIDE: 'slide and cover' }[to.defence])
  }
  return parts.length === 0
    ? 'The trainer runs a message out: stick to the plan.'
    : `The trainer runs a message out from the Maroons box: ${parts.join(', ')}.`
}

export function decisionForPenalty(
  v: PenaltyView,
  kicker: Player,
  metresOut: number,
  score: string,
  auto: PenaltyChoice,
  lineUnset = false,
): Decision {
  const options: DecisionOption[] = [
    {
      id: 'GOAL',
      label: 'Take the two',
      detail: `${kicker.name} from ${metresOut} metres out. A miss hands the ball back.`,
      odds: Math.round(v.odds * 100),
    },
    { id: 'TOUCH', label: 'Kick for touch', detail: 'Safe metres and a fresh set of six.' },
  ]
  if (v.fieldPosition >= 72) {
    options.push({ id: 'TAP', label: 'Tap and go', detail: 'Hit them before the line is set. More breaks, more dropped ball.' })
  }
  return {
    kind: 'PENALTY',
    title: 'Penalty, Queensland',
    situation: `${metresOut} metres out. ${score}.`,
    ...(v.fieldPosition >= 72
      ? lineUnset
        ? { read: 'Half the Blues have their backs turned, walking back.', on: 'TAP' }
        : { read: 'The Blues are back on their line, set and waiting.' }
      : {}),
    options,
    defaultId: auto,
  }
}

export function decisionForLastTackle(
  fieldPosition: number,
  metresOut: number,
  kicker: Player,
  score: string,
  fieldGoalOn: boolean,
  fieldGoalOdds: number,
  auto: KickType,
  look: { on: LastTackleLook; read: string },
): Decision {
  const options: DecisionOption[] = []
  if (fieldGoalOn) {
    options.push({
      id: 'FIELD_GOAL',
      label: fieldGoalPoints(fieldPosition) === 2 ? 'Two-point field goal' : 'Field goal',
      detail:
        fieldGoalPoints(fieldPosition) === 2
          ? `${kicker.name} from outside the 40, so it’s worth two. A miss hands it over.`
          : `${kicker.name} for one point. A miss hands it over.`,
      odds: Math.round(fieldGoalOdds * 100),
    })
  }
  if (fieldPosition >= 78) {
    options.push(
      { id: 'GRUBBER', label: 'Grubber', detail: 'Along the ground, in behind. Often earns a repeat set.' },
      { id: 'CROSS_FIELD', label: 'Kick to the corner', detail: 'Winger against winger. A try, or they get the ball.' },
    )
  }
  options.push({ id: 'BOMB', label: 'Bomb', detail: 'Straight up, and make their fullback catch it.' })
  if (fieldPosition < 78) options.push({ id: 'CLEARING', label: 'Kick it long', detail: 'No glory. Make them come from their own line.' })
  options.push({ id: 'RUN', label: 'Run it', detail: 'They expect the kick. Break the line, or hand it over right here.' })
  return {
    kind: 'LAST_TACKLE',
    title: 'Last tackle',
    situation: `${metresOut} metres out. ${score}.`,
    read: look.read,
    on: look.on,
    options,
    defaultId: options.some((o) => o.id === auto) ? auto : 'BOMB',
  }
}

export function decisionForChallenge(player: Player, call: 'ERROR' | 'PENALTY', sure: boolean): Decision {
  const surname = player.name.split(/\s+/).at(-1) ?? player.name
  return {
    kind: 'CHALLENGE',
    title: 'Captain’s challenge?',
    situation:
      call === 'ERROR'
        ? sure
          ? `Ruled a knock-on. ${surname} is adamant it came off one of theirs.`
          : `Ruled a knock-on. ${surname} is shrugging. He isn’t sure.`
        : sure
          ? `Penalty against ${surname}. The captain is already signalling for the bunker.`
          : `Penalty against ${surname}. It could go either way.`,
    options: [
      { id: 'CHALLENGE', label: 'Challenge it', detail: 'Win and it’s your ball, and you keep the challenge. Lose and it’s gone.' },
      { id: 'ACCEPT', label: 'Cop it', detail: 'Save the challenge for later.' },
    ],
    defaultId: sure ? 'CHALLENGE' : 'ACCEPT',
  }
}

export function decisionForTeamTalk(score: string, shed: { on: TeamTalk; read: string }): Decision {
  return {
    kind: 'TEAM_TALK',
    title: 'The team talk',
    situation: `${score}. What do they need to hear? It lasts about twenty minutes.`,
    read: shed.read,
    on: shed.on,
    options: [
      { id: 'FIRE_UP', label: 'Fire them up', detail: 'More punch in attack. More errors and penalties too.' },
      { id: 'CALM', label: 'Settle them down', detail: 'Fewer errors, fewer penalties.' },
      { id: 'TIGHTEN', label: 'Fix the defence', detail: 'Harder to break. A touch less in attack.' },
    ],
    defaultId: 'CALM',
  }
}

/** How much a rally lifts them, given the momentum bar as Queensland sees it (-100 to +100). */
export function rallyStrength(momentum: number): number {
  const { fresh, wall, wallAt } = COACHING.rally
  const against = Math.min(1, Math.max(0, -momentum / wallAt))
  return fresh + (wall - fresh) * against
}

/** The chance a shot at goal lands, once we know who struck it and how. Same single dice roll either way. */
export function strikeOdds(strike: string, kickersOwn: number): number {
  if (strike === 'IN') return 1
  if (strike === 'POST') return COACHING.post
  if (strike === 'WIDE') return 0
  return kickersOwn
}

/** What a successful kick would do to the scoreboard. `lead` is Queensland's, before the kick. */
function shotStakes(lead: number, points: number, clock: number): string | undefined {
  const after = lead + points
  if (clock >= 80 && lead <= 0 && after > 0) return 'To win it.'
  if (lead < 0 && after === 0) return 'To level it up.'
  if (lead <= 0 && after > 0) return 'To hit the front.'
  if (clock >= 70 && lead > 0 && lead <= 6 && after > 6) return 'To make it two scores.'
  return undefined
}

const SHOT_NAME: Record<ShotKind, string> = {
  CONVERSION: 'The conversion',
  PENALTY_GOAL: 'Penalty goal',
  FIELD_GOAL: 'Field goal',
}

export function decisionForStrike(v: Omit<Shot, 'kicker' | 'stakes'> & { kicker: Player; points: number; lead: number; clock: number }): Decision {
  const { kicker, points, lead, clock, ...shot } = v
  const stakes = shotStakes(lead, points, clock)
  const where = v.from === 'MIDDLE' ? 'in front' : `from the ${v.from.toLowerCase()}`
  return {
    kind: 'STRIKE',
    title: SHOT_NAME[v.kind],
    situation: [`${kicker.name}, ${v.metresOut} metres out, ${where}.`, stakes].filter(Boolean).join(' '),
    options: [
      { id: 'KICKER', label: 'Leave it to him', detail: 'He takes it his way.', odds: Math.round(v.odds * 100) },
      { id: 'IN', label: 'Between the posts', detail: 'It’s good.' },
      { id: 'POST', label: 'Off the upright', detail: 'In or out.' },
      { id: 'WIDE', label: 'Wide', detail: 'No good.' },
    ],
    defaultId: 'KICKER',
    shot: { ...shot, kicker: kicker.name, stakes },
  }
}

const AWAY_LINES: Record<AwayChoice, readonly string[]> = {
  BACK: [
    '{last} is flat-footed, waiting to see what {runner} does.',
    '{last} has overrun it and he’s trying to turn around.',
    '{last} has slipped coming across. He’s getting back up.',
  ],
  PASS: [
    '{last} has eyes only for {runner}. There’s a Maroon jumper flying up on the inside.',
    '{last} is coming hard at the ball, and {runner} isn’t on his own out there.',
    'Two Maroons on {runner}’s hip, and {last} has already picked his man.',
  ],
  CHIP: [
    '{last} is right up in the line. There’s nobody behind him.',
    '{last} has rushed up. It’s all grass from there to the in-goal.',
    '{last} is closing fast, and he’s left the back door open.',
  ],
  RUSH: [
    '{runner} is still juggling it. He hasn’t looked up.',
    '{runner} is looking back over his shoulder.',
    '{runner} came through off balance. He’s only just finding his feet.',
  ],
  SIDELINE: [
    '{runner} only steps one way, and everyone in Queensland knows which.',
    '{runner} is running across the field, not up it.',
    '{runner} has it under the wrong arm. He can’t fend on the outside.',
  ],
  STALL: [
    'Two Maroons are flying back on the inside. They need a second or two.',
    '{runner} is blowing hard, and the cover is gaining on him.',
    'Your winger has turned and he’s coming. He’s closer than {runner} thinks.',
  ],
}

/** What the last man (or the runner) is giving away. `rng` is the look's own stream, never the match's. */
export function awayLook(rng: Rng, ours: boolean, runner: string, last: string): { on: AwayChoice; read: string } {
  const on = pick(rng, ours ? (['BACK', 'PASS', 'CHIP'] as const) : (['RUSH', 'SIDELINE', 'STALL'] as const))
  return { on, read: pick(rng, AWAY_LINES[on]).replaceAll('{runner}', runner).replaceAll('{last}', last) }
}

/** The attack's chance of scoring once the box has had its say. Anything it didn't call leaves the odds alone. */
export function awayOdds(odds: number, choice: string, look: AwayChoice): number {
  const { right, wrong } = COACHING.away
  if (choice === 'BACK' || choice === 'PASS' || choice === 'CHIP') return choice === look ? odds + (1 - odds) * right : odds * (1 - wrong)
  if (choice === 'RUSH' || choice === 'SIDELINE' || choice === 'STALL') return choice === look ? odds * (1 - right) : odds + (1 - odds) * wrong
  return odds
}

export function decisionForAway(v: {
  side: Side
  channel: Channel
  runner: string
  last: string
  metresOut: number
  look: { on: AwayChoice; read: string }
}): Decision {
  const { side, channel, runner, last, look } = v
  return {
    kind: 'AWAY',
    title: side === 'QLD' ? `${runner} is away!` : `${runner} is through!`,
    situation: `Only ${last} ${side === 'QLD' ? 'to beat' : 'left'}, ${v.metresOut} metres out.`,
    read: look.read,
    on: look.on,
    options:
      side === 'QLD'
        ? [
            { id: 'BACK', label: 'Back him', detail: 'One on one with the fullback.' },
            { id: 'PASS', label: 'Draw and pass', detail: 'Make him commit, then find support.' },
            { id: 'CHIP', label: 'Kick ahead', detail: 'Win the race to it, or it’s their ball.' },
          ]
        : [
            { id: 'RUSH', label: 'Go and get him', detail: 'Come up hard, right now.' },
            { id: 'SIDELINE', label: 'Show him the outside', detail: 'One way to go, then shut the gate.' },
            { id: 'STALL', label: 'Stand off him', detail: 'Back away and wait for the cover.' },
          ],
    // Nobody in the box: they sort it out themselves, at the odds they always had.
    defaultId: 'PLAY_ON',
    away: { side, channel, runner, last },
  }
}

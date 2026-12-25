/**
 * The real match, for trying looks on. It runs the game's own engine, calls and kicks, and says where all
 * twenty-six men and the ball are on every frame. It draws nothing: each look draws the field its own way.
 * Build: node design/flat-field/kit/build.mjs
 */
import { COACHING, DEFAULT_PLAN } from '../../../src/engine'
import type { CoachCall, GamePlan, MatchEvent, MatchEventType, MatchResult, SelectedTeam, Side, Strike } from '../../../src/engine'
import type { Player, Position } from '../../../src/data/types'
import { QLD_SQUAD } from '../../../src/data/qldSquad'
import { bluesById } from '../../../src/data/bluesVariants'
import { buildAutoLineup } from '../../../src/data/autoSelect'
import { MATCHDAY_POSITIONS, POSITION_META, POSITION_ORDER } from '../../../src/data/positions'
import { VENUES } from '../../../src/series/venues'
import { playFixture } from '../../../src/match/fixture'
import type { Fixture } from '../../../src/match/fixture'
import { benchNow } from '../../../src/match/bench'
import { readCount, readOf } from '../../../src/match/reads'
import { aimAt, aimFor, strikeAt } from '../../../src/match/kicking'
import { scoutingLine } from '../../../src/match/scouting'
import { applyChange, isGood, numbersOf, sceneFor, startersOf, kickOffScene } from '../../../src/ui/ground/play'
import type { Pose, Scene } from '../../../src/ui/ground/play'
import { knownAs } from '../../../src/ui/squad'

type Speed = 1 | 2 | 4
export type Moment = 'start' | 'play' | 'break' | 'try' | 'bluestry' | 'call' | 'away' | 'kick' | 'half' | 'full'

/** Same pacing as the game. */
const HOLD: Partial<Record<MatchEventType, number>> = {
  KICKOFF: 1600, TRY: 2600, CONVERSION: 1700, PENALTY_GOAL: 1900, PENALTY_GOAL_MISS: 1800, FIELD_GOAL: 2400,
  LINE_BREAK: 1150, KICK: 1050, FORTY_TWENTY: 1500, DROP_OUT: 1100, PENALTY: 1000, ERROR: 1000, SIN_BIN: 1900,
  SEND_OFF: 2400, HIA_FAIL: 1500, COLOR: 1500, TACTICS: 1700, CHALLENGE_WON: 2200, CHALLENGE_LOST: 2000,
  GOLDEN_POINT: 2600, RALLY: 2600, HALF_TIME: 900,
}
const BIG = new Set<MatchEventType>(['TRY', 'FIELD_GOAL', 'PENALTY_GOAL', 'HALF_TIME', 'GOLDEN_POINT', 'SEND_OFF', 'SIN_BIN', 'FULL_TIME'])
const SHOT_ENDS = new Set<MatchEventType>(['CONVERSION', 'PENALTY_GOAL', 'PENALTY_GOAL_MISS', 'FIELD_GOAL', 'TURNOVER_DOWNTOWN'])

function drama(e: MatchEvent): number {
  const margin = Math.abs(e.score.qld - e.score.nsw)
  if (margin <= 6 && e.minute >= 75) return 1.45
  if (margin <= 6 && e.minute >= 65) return 1.2
  return margin >= 24 && e.minute >= 60 ? 0.7 : 1
}

function setupFor(wet: boolean): Fixture['setup'] {
  const byId = new Map(QLD_SQUAD.map((p) => [p.id, p]))
  const auto = buildAutoLineup(QLD_SQUAD)
  const lineup = Object.fromEntries(POSITION_ORDER.map((p) => [p, byId.get(auto[p]!)!])) as Record<Position, Player>
  const blues = bluesById(undefined)
  const kicker = MATCHDAY_POSITIONS.slice(0, 13).map((p) => lineup[p]).sort((a, b) => (b.goalKicking ?? 0) - (a.goalKicking ?? 0))[0]
  const qld: SelectedTeam = { side: 'QLD', lineup, kickerId: kicker.id }
  const nsw: SelectedTeam = { side: 'NSW', lineup: blues.lineup, kickerId: blues.kickerId, edgeThreats: blues.edgeThreats, defence: blues.defence }
  return { qld, nsw, wet, series: { gameNumber: 3, seriesScore: { qld: 1, nsw: 1 }, venue: VENUES.SUNCORP, stakes: 'G3_DECIDER' } }
}

export interface Man {
  side: Side
  /** 0 to 12, his place in the side. Stable for the whole match, so it's a good key. */
  slot: number
  number: number
  name: string
  surname: string
  /** Metres. x runs -50 (Queensland's line) to 50 (New South Wales'), in-goal to ±58. z is -34 (top touchline) to 34. */
  x: number
  z: number
  /** Metres a second right now, and which way in radians (0 is towards +x). */
  speed: number
  heading: number
  pose: Pose
  hasBall: boolean
  /** Metres he's covered, for a running gait that matches the ground. */
  stride: number
}

export interface Frame {
  men: Man[]
  ball: { x: number; z: number; /** Metres off the ground. */ height: number; inFlight: boolean }
  /** The one-on-one while the box decides. */
  duel: { runner: Man; last: Man } | null
  event: MatchEvent
  /** Seconds this event has been up, at the match's own speed (0 to about 1 for an ordinary play). */
  age: number
}

const PLAN_WORDS = {
  focus: [['BALANCED', 'Spread it'], ['LEFT', 'Left edge'], ['MIDDLE', 'Middle'], ['RIGHT', 'Right edge']],
  style: [['CONTROL', 'Safe hands', 'Fewer errors, fewer breaks. Good against a slide, poor against a rush.'], ['BALANCED', 'Even', 'Play what’s in front of you.'], ['EXPANSIVE', 'Throw it', 'More breaks, more dropped ball. Good against a rush, poor against a slide.']],
  defence: [['HOLD', 'Hold', 'Keep the line and trust each other.'], ['RUSH', 'Rush up', 'Force errors and cut metres. Risky if they start throwing it.'], ['SLIDE', 'Slide', 'Hard to break. You’ll give up metres, and safe footy rolls you.']],
} as const

export function createMatch({ seed = 7, wet = false, calls: takeCalls = true, kicks: takeKicks = true }: { seed?: number; wet?: boolean; calls?: boolean; kicks?: boolean } = {}) {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  const fixture: Fixture = { setup: setupFor(wet), seed, plan: DEFAULT_PLAN }
  const numbers = { QLD: numbersOf(fixture.setup.qld), NSW: numbersOf(fixture.setup.nsw) }
  const people = new Map([...Object.values(fixture.setup.qld.lineup), ...Object.values(fixture.setup.nsw.lineup)].map((p) => [p.id, p]))
  const known = (id: string, name: string) => { const p = people.get(id); return p ? knownAs(p) : name.split(/\s+/).at(-1)! }

  let calls: CoachCall[] = []
  let result: MatchResult = playFixture(fixture, [])
  let count = 1
  let speed: Speed = 1
  let paused = false
  let plan: GamePlan = fixture.plan
  let assistantBench = true
  let answered = new Set<number>()
  let timer = 0
  const heard = new Set<() => void>()

  const now = () => result.events[Math.min(count, result.events.length) - 1]
  const stopsFor = (e: MatchEvent) => e.type === 'DECISION' && (e.decision?.kind === 'STRIKE' ? takeKicks : takeCalls)
  const asking = () => (stopsFor(now()) && !answered.has(now().seq) ? now() : null)
  const done = () => count >= result.events.length

  // ---- Where everyone is. ----
  let on = startersOf(fixture.setup.qld, fixture.setup.nsw)
  let scene: Scene = kickOffScene()
  let staged = -1
  let since = performance.now()
  let last = since
  let from = { x: 0, z: 0 }
  const ball = { x: 0, z: 0, height: 0, inFlight: false }
  const men: Man[] = (['QLD', 'NSW'] as Side[]).flatMap((side) =>
    scene[side].map((m, slot) => ({ side, slot, number: slot + 1, name: '', surname: '', x: m.x, z: m.z, speed: 0, heading: side === 'QLD' ? 0 : Math.PI, pose: 'stand' as Pose, hasBall: false, stride: 0 })),
  )
  const label = () => {
    for (const m of men) {
      const who = on[m.side][m.slot]
      m.number = who.number
      m.name = who.name
      m.surname = known(who.id, who.name)
    }
  }
  label()

  /** Bring the grass up to the event on screen. `snap` puts everybody there at once. */
  const restage = (snap = false) => {
    const upTo = Math.min(count, result.events.length) - 1
    if (upTo < staged) { staged = -1; on = startersOf(fixture.setup.qld, fixture.setup.nsw); scene = kickOffScene() }
    if (upTo === staged && !snap) return
    from = { x: ball.x, z: ball.z }
    while (staged < upTo) {
      staged++
      const e = result.events[staged]
      on = applyChange(on, e, numbers)
      scene = sceneFor(e, scene.ball, on)
    }
    label()
    since = performance.now()
    for (const m of men) {
      const mark = scene[m.side][m.slot]
      m.hasBall = scene.carrier?.side === m.side && scene.carrier.slot === m.slot
      if (snap || still) { m.x = mark.x; m.z = mark.z; m.speed = 0 }
    }
    if (snap || still) { const f = scene.flight; ball.x = f ? f.to.x : scene.ball.x; ball.z = f ? f.to.z : scene.ball.z; from = f ? f.from : { x: ball.x, z: ball.z } }
  }

  const frame = (at = performance.now()): Frame => {
    const dt = Math.min(0.05, Math.max(0, (at - last) / 1000))
    last = at
    const age = Math.max(0, (at - since) / 1000) * speed
    const chase = still ? 1 : 1 - Math.exp(-dt * (4.2 + speed * 2.6))
    let runner: Man | undefined
    for (const m of men) {
      const mark = scene[m.side][m.slot]
      const dx = (mark.x - m.x) * chase
      const dz = (mark.z - m.z) * chase
      m.x += dx
      m.z += dz
      const step = Math.hypot(dx, dz)
      m.stride += step
      m.speed = dt > 0 ? step / dt : 0
      const settled = m.speed < 1.2
      const want = settled ? (mark.facing ? Math.atan2(mark.facing.z - m.z, mark.facing.x - m.x) : m.heading) : Math.atan2(dz, dx)
      const turn = Math.atan2(Math.sin(want - m.heading), Math.cos(want - m.heading))
      m.heading += turn * (still ? 1 : Math.min(1, dt * 12))
      m.pose = settled ? mark.pose : 'run'
      if (m.hasBall) runner = m
    }
    const f = scene.flight
    ball.inFlight = false
    ball.height = 0
    if (f) {
      const t = still ? 1 : Math.min(1, age / f.time)
      ball.x = f.from.x + (f.to.x - f.from.x) * t
      ball.z = f.from.z + (f.to.z - f.from.z) * t
      ball.height = Math.sin(Math.PI * t) * f.height
      ball.inFlight = t < 1
    } else {
      // A pass travels faster than the men do.
      const to = runner ?? scene.ball
      const t = still ? 1 : Math.min(1, age / 0.22)
      ball.x = from.x + (to.x - from.x) * t
      ball.z = from.z + (to.z - from.z) * t
      ball.height = runner ? 1 : t < 1 ? 1 : 0.1
    }
    const find = (w: { side: Side; slot: number }) => men.find((m) => m.side === w.side && m.slot === w.slot)!
    return { men, ball, duel: scene.duel && { runner: find(scene.duel.runner), last: find(scene.duel.last) }, event: now(), age }
  }

  // ---- The clock. ----
  const tick = () => {
    window.clearTimeout(timer)
    if (done() || paused || asking()) return
    const e = now()
    const silent = e.type === 'DECISION'
    const hold = silent ? 0 : (HOLD[e.type] ?? 620) * drama(e)
    timer = window.setTimeout(() => { count++; changed() }, Math.max(silent ? 0 : BIG.has(e.type) ? 700 : 150, hold / speed))
  }
  const changed = (snap = false) => {
    if (now().type === 'HALF_TIME' && !halfSeen) paused = true
    restage(snap)
    heard.forEach((f) => f())
    tick()
  }
  let halfSeen = false

  const recoach = (atSeq: number, next: CoachCall[]) => {
    calls = next
    const again = playFixture(fixture, calls)
    result = { ...again, events: [...result.events.slice(0, atSeq), ...again.events.slice(atSeq)] }
  }
  const order = (make: (atSeq: number) => CoachCall) => {
    const at = Math.min(count, result.events.length)
    const call = make(at)
    recoach(at, [...calls.filter((c) => !(call.type === 'PLAN' && c.type === 'PLAN' && c.atSeq === at)), call])
    changed()
  }

  // ---- A shot at goal. ----
  let kick: ReturnType<typeof lineUp> | null = null
  function lineUp(e: MatchEvent) {
    const shot = e.decision!.shot!
    const aim = aimFor(shot)
    const start = Math.random() * Math.PI * 2
    const born = performance.now()
    let end = -1
    let how: Strike = 'KICKER'
    return {
      seq: e.seq,
      shot,
      /** The aim swings across. Everything's in the same units: `swing` either side of straight ahead, posts centred on `posts`, `half` is half the gap. */
      posts: aim.posts,
      half: aim.half,
      paint: aim.half * 0.3,
      swing: 104,
      at: (t = performance.now()) => aimAt(aim, t - born, start),
      /** Give it where the aim was on the frame the player saw, or null to leave it to the kicker. Says at once whether it's good; show it when the ball gets there (about 950ms), then call land(). */
      strike(x: number | null): { made: boolean; strike: Strike; aim: number } {
        how = x === null ? 'KICKER' : strikeAt(aim, x)
        const { events } = playFixture(fixture, [...calls, { type: 'DECIDE', atSeq: e.seq, choice: how }])
        const fin = events.find((v) => v.seq > e.seq && SHOT_ENDS.has(v.type))!
        end = fin.seq
        const made = isGood(fin)
        return { made, strike: how, aim: x ?? aim.posts + (made ? 0.35 : 1.8) * aim.half * (start > Math.PI ? 1 : -1) }
      },
      land() {
        if (end < 0) return
        recoach(e.seq, [...calls, { type: 'DECIDE', atSeq: e.seq, choice: how }])
        answered.add(e.seq)
        count = end + 1
        changed()
      },
    }
  }

  const tally = () => {
    const blank = () => ({ metres: 0, breaks: 0, errors: 0, penalties: 0, tries: 0, tackles: 0 })
    const t = { QLD: blank(), NSW: blank() }
    for (const e of result.events.slice(0, count)) {
      const s = t[e.side]
      if (e.type !== 'KICK' && e.metres) s.metres += e.metres
      if (e.type === 'LINE_BREAK') s.breaks++
      if (e.type === 'ERROR') s.errors++
      if (e.type === 'PENALTY' || e.type === 'FOUL_PLAY') s.penalties++
      if (e.type === 'TRY') s.tries++
      if ((e.type === 'HIT_UP' || e.type === 'TACKLE') && e.defender) t[e.side === 'QLD' ? 'NSW' : 'QLD'].tackles++
    }
    return t
  }

  const wants: Record<Moment, (e: MatchEvent) => boolean> = {
    start: (e) => e.type === 'KICKOFF',
    play: (e) => e.type === 'HIT_UP' && e.side === 'QLD' && e.minute >= 6 && Math.abs(e.live!.field - 50) < 20,
    break: (e) => e.type === 'LINE_BREAK' && e.side === 'QLD',
    try: (e) => e.type === 'TRY' && e.side === 'QLD',
    bluestry: (e) => e.type === 'TRY' && e.side === 'NSW',
    call: (e) => e.type === 'DECISION' && (e.decision!.kind === 'LAST_TACKLE' || e.decision!.kind === 'PENALTY'),
    away: (e) => e.type === 'DECISION' && e.decision!.kind === 'AWAY',
    kick: (e) => e.type === 'DECISION' && e.decision!.kind === 'STRIKE',
    half: (e) => e.type === 'HALF_TIME',
    full: (e) => e.type === 'FULL_TIME',
  }

  const match = {
    /** Fixed for the night. */
    info: {
      game: 'Origin III', stakes: 'The decider', series: { qld: 1, nsw: 1 }, venue: 'Suncorp Stadium', city: 'Brisbane', wet,
      /** Share of the crowd in blue. */
      blueCrowd: 0.2,
      scouting: scoutingLine(fixture.setup),
      positions: Object.fromEntries(POSITION_ORDER.map((p) => [p, POSITION_META[p].label])) as Record<Position, string>,
      squads: { QLD: squad(fixture.setup.qld), NSW: squad(fixture.setup.nsw) },
    },
    planWords: PLAN_WORDS,
    get event() { return now() },
    /** Everything shown so far, oldest first. `commentary` is the line to show. */
    get shown() { return result.events.slice(0, count) },
    get score() { return now().score },
    get minute() { return now().minute },
    /** Ball position 0 to 100 from Queensland's line, who has it, which tackle, and momentum -100 (Blue) to 100 (Maroon). */
    get live() { return now().live },
    get done() { return done() },
    get paused() { return paused },
    get speed() { return speed },
    /** The call on the table: `asking.decision` has title, situation, read (the clue) and options. Null when there isn't one. STRIKE calls come through `kick` instead. */
    get asking() { const a = asking(); return a && a.decision!.kind !== 'STRIKE' ? a : null },
    get kick() {
      const a = asking()
      if (!a || a.decision!.kind !== 'STRIKE') return null
      if (kick?.seq !== a.seq) kick = lineUp(a)
      return kick
    },
    get plan() { return plan },
    /** Who's on with what left in them, who's on the bench, interchanges and challenge left, and how hard the Blues are covering each edge. */
    get bench() { return benchNow(result.bench, result.events, calls, count).bench },
    get assistantBench() { return assistantBench },
    get tally() { return tally() },
    /** QUEENSLANDER! once a match. `wall` is when they'd hear it best. */
    get rally() {
      const cry = result.events.slice(0, count).find((e) => e.type === 'RALLY')
      return { calledAt: cry?.minute ?? null, sent: calls.some((c) => c.type === 'RALLY'), wall: (now().live?.momentum ?? 0) <= -COACHING.rally.wallAt / 2 }
    },
    /** How the last call read, for the few plays after it. */
    get verdict() {
      const shown = result.events.slice(0, count)
      const q = asking() ? undefined : shown.findLast((e) => e.type === 'DECISION' && e.decision?.kind !== 'STRIKE')
      if (!q || !calls.some((c) => c.type === 'DECIDE' && c.atSeq === q.seq) || now().seq - q.seq > 4) return null
      const read = readOf(q)
      return read ? { right: read.right, line: read.verdict, ...{ tally: readCount(shown, calls) } } : null
    },
    get halfTime() { return !halfSeen && now().type === 'HALF_TIME' ? result.broadcast.halfTime : null },
    /** Player of the match and what the desk made of it. Only once it's over. */
    get wrap() { return done() ? { best: result.playerOfMatch, desk: result.broadcast.postGame } : null },
    surnameOf: (p: { id: string; name: string }) => known(p.id, p.name),
    isGood,
    subscribe(f: () => void) { heard.add(f); return () => { heard.delete(f) } },
    frame,
    play() { paused = false; changed() },
    pause() { paused = true; changed() },
    setSpeed(s: Speed) { speed = s; changed() },
    answer(id: string) {
      const a = asking()
      if (!a) return
      recoach(a.seq, [...calls, { type: 'DECIDE', atSeq: a.seq, choice: id }])
      answered.add(a.seq)
      count++
      changed()
    },
    setPlan(next: GamePlan) { plan = next; order((atSeq) => ({ type: 'PLAN', atSeq, plan: next })) },
    sub(offId: string, onId: string) { order((atSeq) => ({ type: 'SUB', atSeq, offId, onId })) },
    setAssistantBench(auto: boolean) { assistantBench = auto; order((atSeq) => ({ type: 'BENCH', atSeq, auto })) },
    cry() { if (!calls.some((c) => c.type === 'RALLY')) order((atSeq) => ({ type: 'RALLY', atSeq })) },
    backOut() { halfSeen = true; paused = false; changed() },
    jump() {
      let i = Math.min(count, result.events.length)
      while (i < result.events.length - 1 && !BIG.has(result.events[i].type) && !stopsFor(result.events[i])) i++
      paused = false
      count = i + 1
      changed(true)
    },
    toEnd() { halfSeen = true; paused = false; count = result.events.length; changed(true) },
    restart() { calls = []; answered = new Set(); halfSeen = false; paused = false; plan = fixture.plan; assistantBench = true; count = 1; result = playFixture(fixture, []); staged = 99999; changed(true) },
    /** For looking at one moment. */
    go(m: Moment) {
      const i = result.events.findIndex(wants[m])
      if (i < 0) return false
      halfSeen = m !== 'half'
      paused = false
      // Start one play earlier where the arrival is the point.
      const early = m === 'try' || m === 'break' || m === 'bluestry' ? 1 : 0
      count = i - early
      restage(true)
      count = i + 1
      changed(!early)
      return true
    },
    /** `?at=try&seed=7&wet=1&paused=1`, so a page can be opened at a moment. Call once, after subscribing. */
    begin() {
      const q = new URLSearchParams(location.search)
      const at = q.get('at') as Moment | null
      if (!at || !(at in wants) || !match.go(at)) changed(true)
      if (q.has('paused')) { paused = true; changed() }
    },
  }
  return match

  function squad(t: SelectedTeam) {
    return MATCHDAY_POSITIONS.map((p) => ({ id: t.lineup[p].id, name: t.lineup[p].name, surname: knownAs(t.lineup[p]), number: POSITION_META[p].jersey, position: POSITION_META[p].label, club: t.lineup[p].club, starts: !p.startsWith('INT') }))
  }
}

export function fromUrl() {
  const q = new URLSearchParams(location.search)
  return createMatch({ seed: Number(q.get('seed')) || 7, wet: q.has('wet') })
}

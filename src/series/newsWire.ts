import type { Player, PlayerRole } from '../data/types'
import { POSITION_META, RESERVE_POSITIONS } from '../data/positions'
import { originLabel } from '../engine'
import type { PlayerStatLine } from '../engine'
import { originPerformanceDelta } from './conditions'
import type { ConditionMap, GameNo, InjuryCause } from './types'

/**
 * THE FORTNIGHT — the news wire for the gap between Origin games. The club round already simulates
 * everything (form swings, club injuries, carryover HIAs, suspensions); this module turns that silent
 * arithmetic into the stories an NRL news cycle would run: who's ruled out and WHY, who fronted the
 * judiciary, who's racing the clock, who's tearing club footy apart, and what's leaking out of the
 * Blues camp. Built ONCE at fold time (applyGameResult) from the before/after condition maps —
 * structured facts persisted on the series; the prose is rendered from authored pools at display.
 */

export type NewsKind =
  | 'ruled-out' // a Maroon lost to the next game (HIA / foul-play injury / club knock)
  | 'suspended' // a Maroon banned — the judiciary story
  | 'doubtful' // a fresh doubt (club knock / passed-HIA hangover)
  | 'returning' // back from an OUT spell, carrying a doubtful tag
  | 'cleared' // a served ban — available again
  | 'form-surge' // a Maroon running hot off the club round (or his Origin night)
  | 'form-slump' // a Maroon whose jersey is under pressure
  | 'door-knock' // a hot Maroon OUTSIDE the last 19, banging the door down
  | 'nsw-out' // a Blue ruled out — their camp scrambles
  | 'nsw-doubt' // the Blues sweating on one of their own
  | 'nsw-whisper' // form rumour from the south — no numbers, fog of war intact

export interface NewsItem {
  kind: NewsKind
  side: 'QLD' | 'NSW'
  playerId: string
  playerName: string
  club: string
  cause?: InjuryCause
  /** Rounded signed form move — carried for UI chips on form stories; whispers never show numbers. */
  delta?: number
  /** True when the swing was driven by his Origin performance rather than club footy. */
  origin?: boolean
}

export interface NewsWire {
  /** The game these stories build toward (the next to be played). */
  forGame: GameNo
  items: NewsItem[]
}

/** Short cause labels for injury chips — the WHY behind an OUT/DOUBTFUL tag, wherever it renders. */
export const INJURY_CAUSE_LABEL: Record<InjuryCause, string> = {
  'failed-hia': 'failed HIA',
  'foul-injury': 'foul play',
  'send-off': 'send-off',
  'head-knock': 'head knock',
  'club-knock': 'club injury',
}

export const WIRE_TUNING = {
  surgeMin: 64, // form floor for a surge story
  surgeDelta: 9, // minimum upward move
  slumpMax: 40,
  slumpDelta: -9,
  doorKnockMin: 66, // outside men need to be genuinely hot to make the page
  whisperHot: 72, // NSW rumours only at the extremes — the fog of war stays thick
  whisperCold: 30,
  originAttribution: 3, // |origin-performance delta| at/above which the Origin night gets the credit
  maxFormEach: 3,
  maxDoorKnock: 2,
  maxNswDoubt: 2,
  maxItems: 12,
} as const

export interface WireInputs {
  /** The upcoming game these stories preview. */
  forGame: GameNo
  /** Everyone the series tracks — the QLD pool + the drawn NSW side. */
  players: Player[]
  /** Which ids belong to the Blues. */
  nswIds: ReadonlySet<string>
  /** The lineup of the game just played (all 21 slots) — door-knockers sit outside its matchday 19. */
  priorQldLineup: Partial<Record<string, string>>
  /** Stat lines from the game just played — attributes a swing to the Origin night when it earned it. */
  lines: Record<string, PlayerStatLine>
}

function roleOf(p: Player): PlayerRole {
  return POSITION_META[p.naturalPositions[0]].role
}

/**
 * Diff the before/after condition maps into the fortnight's stories, boldest first. Pure and
 * deterministic — same inputs, same wire. Availability news always leads; form stories are capped so
 * the page never drowns; one whisper max escapes the Blues camp.
 */
export function buildNewsWire(prev: ConditionMap, next: ConditionMap, inputs: WireInputs): NewsWire {
  const byId = new Map(inputs.players.map((p) => [p.id, p]))
  const priorMatchday = new Set(
    Object.entries(inputs.priorQldLineup)
      .filter(([pos]) => !RESERVE_POSITIONS.includes(pos as (typeof RESERVE_POSITIONS)[number]))
      .map(([, id]) => id),
  )

  const availability: NewsItem[] = []
  const nswAvailability: NewsItem[] = []
  const surges: NewsItem[] = []
  const slumps: NewsItem[] = []
  const knocks: NewsItem[] = []
  const whispers: NewsItem[] = []
  const carrying = new Set<string>() // men already carrying an availability story — form is a footnote

  for (const id of Object.keys(next).sort()) {
    const p = byId.get(id)
    const before = prev[id]
    const after = next[id]
    if (!p || !before || !after) continue
    const isNsw = inputs.nswIds.has(id)
    const item = (kind: NewsKind, extra?: Partial<NewsItem>): NewsItem => ({
      kind,
      side: isNsw ? 'NSW' : 'QLD',
      playerId: id,
      playerName: p.name,
      club: p.club,
      ...extra,
    })

    // ---- Availability transitions (both sides) ----
    const was = before.injury.kind
    const now = after.injury.kind
    if (now === 'out' && was !== 'out') {
      carrying.add(id)
      ;(isNsw ? nswAvailability : availability).push(
        item(isNsw ? 'nsw-out' : 'ruled-out', { cause: after.injury.cause }),
      )
    } else if (now === 'suspended' && was !== 'suspended') {
      carrying.add(id)
      ;(isNsw ? nswAvailability : availability).push(
        item(isNsw ? 'nsw-out' : 'suspended', { cause: after.injury.cause }),
      )
    } else if (now === 'doubtful' && was === 'out') {
      carrying.add(id)
      if (!isNsw) availability.push(item('returning', { cause: after.injury.cause }))
    } else if (now === 'doubtful' && was === 'fit') {
      carrying.add(id)
      ;(isNsw ? nswAvailability : availability).push(
        item(isNsw ? 'nsw-doubt' : 'doubtful', { cause: after.injury.cause }),
      )
    } else if (now === 'fit' && was === 'suspended') {
      carrying.add(id)
      if (!isNsw) availability.push(item('cleared'))
    }

    // ---- Form stories ----
    const delta = Math.round(after.form - before.form)
    if (isNsw) {
      // Only a rumour at the extremes ever leaves the Blues camp — and never with numbers.
      if (now === 'fit' && !carrying.has(id) && (after.form >= WIRE_TUNING.whisperHot || after.form <= WIRE_TUNING.whisperCold)) {
        whispers.push(item('nsw-whisper', { delta: after.form >= WIRE_TUNING.whisperHot ? 1 : -1 }))
      }
      continue
    }
    if (carrying.has(id) || now !== 'fit') continue
    const originDelta = originPerformanceDelta(inputs.lines[id], roleOf(p))
    if (after.form >= WIRE_TUNING.surgeMin && delta >= WIRE_TUNING.surgeDelta) {
      surges.push(item('form-surge', { delta, origin: originDelta >= WIRE_TUNING.originAttribution }))
    } else if (after.form <= WIRE_TUNING.slumpMax && delta <= WIRE_TUNING.slumpDelta) {
      slumps.push(item('form-slump', { delta, origin: originDelta <= -WIRE_TUNING.originAttribution }))
    } else if (after.form >= WIRE_TUNING.doorKnockMin && !priorMatchday.has(id)) {
      knocks.push(item('door-knock', { delta }))
    }
  }

  const byHeat = (a: NewsItem, b: NewsItem) =>
    Math.abs(b.delta ?? 0) - Math.abs(a.delta ?? 0) || a.playerId.localeCompare(b.playerId)
  const whisperPick = whispers.sort(
    (a, b) => a.playerId.localeCompare(b.playerId),
  ).slice(0, 1)

  const items = [
    ...availability,
    ...nswAvailability.filter((i) => i.kind === 'nsw-out'),
    ...nswAvailability.filter((i) => i.kind === 'nsw-doubt').slice(0, WIRE_TUNING.maxNswDoubt),
    ...surges.sort(byHeat).slice(0, WIRE_TUNING.maxFormEach),
    ...slumps.sort(byHeat).slice(0, WIRE_TUNING.maxFormEach),
    ...knocks.sort(byHeat).slice(0, WIRE_TUNING.maxDoorKnock),
    ...whisperPick,
  ].slice(0, WIRE_TUNING.maxItems)

  return { forGame: inputs.forGame, items }
}

// ---------------------------------------------------------------------------------------------
// Rendering — authored wire-service pools, seeded picks, tabloid-adjacent voice. Tokens filled at
// display so the persisted wire stays small structured facts (a content tweak never stales a save).
// ---------------------------------------------------------------------------------------------

export interface WireLine {
  tag: string
  text: string
  side: 'QLD' | 'NSW'
  kind: NewsKind
}

const RULED_OUT: Record<string, string[]> = {
  'failed-hia': [
    '{name} will play no part in {game} — he failed his HIA in the {prevGame} cauldron and the protocols have him.',
    'The doctors, not the selectors, have ruled {surname} out of {game}. That head knock was worse than it looked.',
    '{name} is out of {game} under the concussion protocols. No argument worth having — but what a hole he leaves.',
  ],
  'foul-injury': [
    '{name} is OUT of {game} — the scans confirmed what the foul play left behind.',
    '{surname} will not make {game}. The bloke who put him in the casualty ward watches from his lounge room too.',
    'The dirtiest kind of news: {name} ruled out of {game} through an injury he did nothing to earn.',
  ],
  'club-knock': [
    '{name} went down on {club} duty and {game} has lost him. Club footy giveth, club footy taketh away.',
    'Club-round carnage: {surname} injured playing for the {club} — ruled out of {game}.',
    'The {club} confirmed the worst on Monday: {name} is done for {game}. The reshuffle starts now.',
  ],
}

const SUSPENDED: string[] = [
  '{name} fronted the judiciary and lost — banned for {game}. The early plea saved him nothing.',
  'The panel showed {surname} no mercy: suspended for {game}. His mates pay the real price.',
  "{name}'s moment of madness becomes a one-game ban. {game} goes on without him.",
]

const DOUBTFUL: Record<string, string[]> = {
  'head-knock': [
    '{name} passed his HIA on the night, but the doctors are not done with him — in real doubt for {game}.',
    'The {club} eased {surname} through the fortnight, but that head knock lingers. Doubtful for {game}.',
  ],
  'club-knock': [
    '{name} limped out of {club} training — racing the clock for {game}.',
    "{surname} is in a moon boot and a hurry. The {club} say 'precaution'; the camp says 'doubt'.",
    'Scans cleared {name} of the worst, but he is touch-and-go for {game}. A gamble either way.',
  ],
}

const RETURNING: string[] = [
  '{name} declares himself ready for {game}. The medical staff’s faces say ‘underdone’.',
  'The cavalry: {surname} is back for {game} — strapped, sore, and desperately needed.',
  '{name} returns from injury just in time for {game}. Nobody comes back from that unscathed — pick him at your own risk.',
]

const CLEARED: string[] = [
  '{name} has served his time — free to play {game}. The selectors have a call to make.',
  'Ban done: {surname} is available again for {game}, and he owes his state a performance.',
]

const SURGE_ORIGIN: string[] = [
  '{name} took his Origin form straight back to the {club} and kept going — the hottest man in the pool.',
  'Whatever {surname} found in the Origin arena, he brought it home to the {club}. Queensland next.',
]

const SURGE_CLUB: string[] = [
  '{name} tore the club round apart for the {club} — flying into {game}.',
  'Try-scorer, game-breaker, headline-writer: {surname}’s fortnight at the {club} was a selector’s dream.',
  '{name} is in the form of his life for the {club}. Leave him out at your peril.',
]

const SLUMP_ORIGIN: string[] = [
  '{name} carried his Origin bruises back to the {club} and it showed. His fortnight made grim viewing.',
  'The arena took something out of {surname} — the {club} got a shadow of him this fortnight.',
]

const SLUMP_CLUB: string[] = [
  '{name} was quiet again for the {club} — and the whispers about his jersey are getting louder.',
  'Two ordinary club games have {surname}’s spot under real pressure heading into {game}.',
  '{name}’s radar is off at the {club}. Form is temporary — but so are Origin jerseys.',
]

const DOOR_KNOCK: string[] = [
  '{name} is doing everything a man can do for the {club} — the selection door should be shaking.',
  'If club form picked Origin sides, {surname} would walk into this 17.',
  '{name} again for the {club}. At some point the selectors have to answer him.',
]

const NSW_OUT: string[] = [
  'Blues rocked: {name} is OUT of {game}.{replacement}',
  'Down south they are in mourning — {surname} ruled out of {game}.{replacement}',
  'NSW lose {name} for {game} — the kind of news that warms a Queensland winter.{replacement}',
]

const NSW_DOUBT: string[] = [
  'Word from the NSW camp: {name} is in doubt for {game}.',
  'The Blues are sweating on {surname} — trained away from the main group all week.',
]

const NSW_WHISPER_HOT: string[] = [
  'Whispers from the south: {name} is in frightening touch for the {club}. Consider yourselves warned.',
  'The word out of Sydney is that {surname} is playing the best footy of his life. Plan accordingly.',
]

const NSW_WHISPER_COLD: string[] = [
  'The word out of Sydney: {name} is horribly out of sorts at the {club}. Queensland won’t shed a tear.',
  'Rumour from down south — {surname} can’t buy a good game at the {club} right now.',
]

const TAGS: Record<NewsKind, string> = {
  'ruled-out': 'RULED OUT',
  suspended: 'JUDICIARY',
  doubtful: 'IN DOUBT',
  returning: 'RETURNING',
  cleared: 'CLEARED',
  'form-surge': 'RED-HOT',
  'form-slump': 'PRESSURE',
  'door-knock': 'DOOR-KNOCK',
  'nsw-out': 'BLUES ROCKED',
  'nsw-doubt': 'BLUES CAMP',
  'nsw-whisper': 'BLUES CAMP',
}

function surname(name: string): string {
  const parts = name.split(' ')
  return parts[parts.length - 1]
}

/** FNV-1a over the id+kind, folded with the seed — a stable per-story pick that never reshuffles
 *  when the wire reorders. */
function storyHash(item: NewsItem, seed: number): number {
  let h = 0x811c9dc5
  const key = `${item.playerId}|${item.kind}`
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return ((h ^ seed) >>> 0)
}

function poolFor(item: NewsItem): string[] {
  switch (item.kind) {
    case 'ruled-out':
      return RULED_OUT[item.cause ?? 'club-knock'] ?? RULED_OUT['club-knock']
    case 'suspended':
      return SUSPENDED
    case 'doubtful':
      return DOUBTFUL[item.cause === 'head-knock' ? 'head-knock' : 'club-knock']
    case 'returning':
      return RETURNING
    case 'cleared':
      return CLEARED
    case 'form-surge':
      return item.origin ? SURGE_ORIGIN : SURGE_CLUB
    case 'form-slump':
      return item.origin ? SLUMP_ORIGIN : SLUMP_CLUB
    case 'door-knock':
      return DOOR_KNOCK
    case 'nsw-out':
      return NSW_OUT
    case 'nsw-doubt':
      return NSW_DOUBT
    case 'nsw-whisper':
      return (item.delta ?? 0) > 0 ? NSW_WHISPER_HOT : NSW_WHISPER_COLD
  }
}

/**
 * Render the wire's structured facts into the page. `replacements` (outId → the man now wearing his
 * jersey) comes from the LIVE re-seated Blues sheet, so the call-up named is exactly the one who runs
 * out. Deterministic per story: reordering or re-rendering never changes a line.
 */
export function renderNewsWire(
  wire: NewsWire,
  seed: number,
  replacements?: ReadonlyMap<string, string>,
): WireLine[] {
  return wire.items.map((item) => {
    const pool = poolFor(item)
    const template = pool[storyHash(item, seed) % pool.length]
    const sub = replacements?.get(item.playerId)
    const text = template
      .replaceAll('{name}', item.playerName)
      .replaceAll('{surname}', surname(item.playerName))
      .replaceAll('{club}', item.club)
      .replaceAll('{game}', originLabel(wire.forGame))
      .replaceAll('{prevGame}', originLabel(Math.max(1, wire.forGame - 1) as GameNo))
      .replaceAll('{replacement}', sub ? ` ${sub} steps into the breach.` : '')
    return { tag: TAGS[item.kind], text, side: item.side, kind: item.kind }
  })
}

import { QLD_SQUAD } from '../data/qldSquad'
import { BLUES_IDS } from '../data/bluesVariants'
import type { Score } from '../engine'
import { DIFFICULTIES } from './difficulty'
import type { SeriesGameRecord, SeriesState } from './types'

/** Versioned localStorage key — bump the suffix on any breaking shape change. */
const STORAGE_KEY = 'maroon.series.v3'
const SCHEMA_VERSION = 3

/** Player ids that exist in the current squad — a stored lineup referencing anything else is stale. */
const SQUAD_IDS = new Set([
  ...QLD_SQUAD.map((p) => p.id),
  // Left the squad after saves were already in the wild. A finished game he played in is still a game.
  'arrow',
])

/** Valid Blues opponent ids — a stored opponentId outside this set is stale and discards the save. */
const OPPONENT_IDS = new Set(BLUES_IDS)

const VENUE_IDS = new Set(['SUNCORP', 'ACCOR_SYD', 'MCG'])
const INJURY_KINDS = new Set(['fit', 'doubtful', 'out', 'suspended'])
const DIFFICULTY_VALUES = new Set<string>(DIFFICULTIES)

/**
 * Load a saved series, or null if there is none / it is unreadable. Defensive by design: any parse
 * failure, schema-version mismatch, or stored player id that no longer resolves discards the save and
 * returns null (the caller then starts a fresh series). `finalScore`/`winner` are the immutable tally
 * source-of-truth, so a future engine/tuning change can never retroactively rewrite a finished series.
 *
 * `extraValidIds` widens the known-id set beyond the base squad — a dynasty year's saved lineups
 * legitimately contain generated rookie ids, which must not read as "stale" and wipe the save.
 */
export function loadSeries(extraValidIds?: ReadonlySet<string>): SeriesState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    const validIds = extraValidIds ? new Set([...SQUAD_IDS, ...extraValidIds]) : SQUAD_IDS
    return isValidSeries(parsed, validIds) ? parsed : null
  } catch {
    return null
  }
}

export function saveSeries(state: SeriesState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch {
    // Storage full or unavailable (private mode) — the series stays in memory; no-op.
  }
}

export function clearSeries(): void {
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch {
    // Nothing to do — already gone or storage unavailable.
  }
}

function isScore(v: unknown): v is Score {
  if (!v || typeof v !== 'object') return false
  const s = v as Record<string, unknown>
  return typeof s.qld === 'number' && typeof s.nsw === 'number'
}

/** The named man behind an award or a moment: enough to show him without tripping over a bad save. */
function isNamed(v: unknown, idKey: string, nameKey: string): v is Record<string, unknown> {
  if (!v || typeof v !== 'object') return false
  const x = v as Record<string, unknown>
  return typeof x[idKey] === 'string' && typeof x[nameKey] === 'string' && (x.side === 'QLD' || x.side === 'NSW')
}

function isValidGameRecord(v: unknown, validIds: ReadonlySet<string>): v is SeriesGameRecord {
  if (!v || typeof v !== 'object') return false
  const r = v as Record<string, unknown>
  if (r.gameNumber !== 1 && r.gameNumber !== 2 && r.gameNumber !== 3) return false
  if (typeof r.venueId !== 'string' || !VENUE_IDS.has(r.venueId)) return false
  if (typeof r.seed !== 'number') return false
  if (typeof r.qldKickerId !== 'string' || !validIds.has(r.qldKickerId)) return false
  if (!isScore(r.finalScore)) return false
  if (r.winner !== 'QLD' && r.winner !== 'NSW' && r.winner !== 'DRAW') return false
  // Older saves omit all three; reject only a present-but-bad value.
  const potm = r.playerOfMatch
  if (potm !== undefined && !(isNamed(potm, 'id', 'name') && typeof potm.rating === 'number' && !!potm.line && typeof potm.line === 'object'))
    return false
  const moment = r.iconicMoment
  if (moment !== undefined && !(isNamed(moment, 'playerId', 'playerName') && typeof moment.minute === 'number' && typeof moment.line === 'string'))
    return false
  if (r.speechTitle !== undefined && typeof r.speechTitle !== 'string') return false
  if (!r.qldLineup || typeof r.qldLineup !== 'object') return false
  for (const id of Object.values(r.qldLineup as Record<string, unknown>)) {
    if (typeof id !== 'string' || !validIds.has(id)) return false
  }
  return true
}

/** Every condition must have a numeric form in [0,100] and a valid injury kind + numeric countdown. */
function isValidConditionMap(v: unknown): boolean {
  if (!v || typeof v !== 'object') return false
  for (const cond of Object.values(v as Record<string, unknown>)) {
    if (!cond || typeof cond !== 'object') return false
    const c = cond as Record<string, unknown>
    if (typeof c.form !== 'number' || c.form < 0 || c.form > 100) return false
    const inj = c.injury
    if (!inj || typeof inj !== 'object') return false
    const i = inj as Record<string, unknown>
    if (typeof i.kind !== 'string' || !INJURY_KINDS.has(i.kind)) return false
    if (typeof i.gamesOut !== 'number') return false
  }
  return true
}

function isValidDamageTally(v: unknown): boolean {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false
  for (const t of Object.values(v as Record<string, unknown>)) {
    if (!t || typeof t !== 'object') return false
    const x = t as Record<string, unknown>
    if (typeof x.tries !== 'number' || typeof x.lineBreaks !== 'number' || typeof x.damage !== 'number') return false
    if (x.name !== undefined && typeof x.name !== 'string') return false
  }
  return true
}

const NEWS_KINDS = new Set([
  'ruled-out', 'suspended', 'doubtful', 'returning', 'cleared',
  'form-surge', 'form-slump', 'door-knock', 'nsw-out', 'nsw-doubt', 'nsw-whisper',
])

/** The Fortnight wire: structured facts only — every item needs a kind/side/name; rest is optional. */
function isValidNewsWire(v: unknown): boolean {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false
  const w = v as Record<string, unknown>
  if (w.forGame !== 1 && w.forGame !== 2 && w.forGame !== 3) return false
  if (!Array.isArray(w.items)) return false
  return w.items.every((item) => {
    if (!item || typeof item !== 'object') return false
    const i = item as Record<string, unknown>
    if (typeof i.kind !== 'string' || !NEWS_KINDS.has(i.kind)) return false
    if (i.side !== 'QLD' && i.side !== 'NSW') return false
    return typeof i.playerId === 'string' && typeof i.playerName === 'string' && typeof i.club === 'string'
  })
}

function isValidSeries(v: unknown, validIds: ReadonlySet<string> = SQUAD_IDS): v is SeriesState {
  if (!v || typeof v !== 'object') return false
  const s = v as Record<string, unknown>
  if (s.schemaVersion !== SCHEMA_VERSION) return false
  if (typeof s.rootSeed !== 'number') return false
  if (typeof s.opponentId !== 'string' || !OPPONENT_IDS.has(s.opponentId)) return false
  // difficulty is optional (pre-dial saves omit it → read as origin); reject only a present-but-bad value.
  if (s.difficulty !== undefined && (typeof s.difficulty !== 'string' || !DIFFICULTY_VALUES.has(s.difficulty)))
    return false
  if (s.currentGame !== 1 && s.currentGame !== 2 && s.currentGame !== 3) return false
  if (s.status !== 'in-progress' && s.status !== 'complete') return false
  if (s.seriesWinner !== undefined && s.seriesWinner !== 'QLD' && s.seriesWinner !== 'NSW') return false
  if (!isScore(s.seriesScore)) return false
  if (!isValidConditionMap(s.playerConditions)) return false
  // The nemesis tally is optional (pre-drop-7 saves omit it); reject only a present-but-bad value.
  if (s.nswDamage !== undefined && !isValidDamageTally(s.nswDamage)) return false
  // The Fortnight wire is optional (older saves omit it); reject only a present-but-bad value.
  if (s.newsWire !== undefined && !isValidNewsWire(s.newsWire)) return false
  if (!Array.isArray(s.games)) return false
  return s.games.every((g) => isValidGameRecord(g, validIds))
}

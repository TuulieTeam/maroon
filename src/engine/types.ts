import type { Channel, EdgeThreat, Player, Position } from '../data/types'
import type { BenchSnapshot, CoachingSetup, Decision, LiveState } from './coaching'

export type Side = 'QLD' | 'NSW'

/**
 * The kind of kick a side puts up on the last tackle (or off a penalty). Lives here in engine/types
 * so `ratings.ts` (which owns chooseKickType/resolveKick) can import it without a cycle — engine/types
 * imports only from ../data/types, and ratings imports from ./types, so the dependency stays one-way.
 *  - CLEARING — the default downfield kick to flip the field and hand over.
 *  - BOMB — a high ball hung up for the chasers (redzone / 60m+ territory) to force a drop-out or error.
 *  - GRUBBER — a low rolling kick into the in-goal (redzone) chasing a try or a drop-out.
 *  - CROSS_FIELD — a wide kick to a winger in the corner (redzone) chasing a try.
 *  - FORTY_TWENTY — a kick from inside one's own 40 that bounces out inside the opp 20 (regains the feed).
 *  - FIELD_GOAL — a drop goal attempt (late, tight, in range): one point, or two from outside the 40.
 *  - TOUCH — a penalty kick for touch (gains territory, retains possession). Set by the penalty branch.
 */
export type KickType =
  | 'CLEARING'
  | 'BOMB'
  | 'GRUBBER'
  | 'CROSS_FIELD'
  | 'FORTY_TWENTY'
  | 'FIELD_GOAL'
  | 'TOUCH'

export type MatchEventType =
  | 'KICKOFF'
  | 'HIT_UP'
  | 'TACKLE'
  | 'MISSED_TACKLE'
  | 'HALF_BREAK'
  | 'LINE_BREAK'
  | 'OFFLOAD'
  | 'ERROR'
  | 'PENALTY'
  | 'KICK'
  | 'TRY'
  | 'CONVERSION'
  | 'TURNOVER_DOWNTOWN'
  /** A forced goal-line drop-out — the kicking side bombed/grubbered it dead in-goal and gets it back. */
  | 'DROP_OUT'
  /** A successful 40/20 — the kick found touch inside the opp 20; the kicking side keeps the feed. */
  | 'FORTY_TWENTY'
  /** A one-point field goal (drop goal) made. */
  | 'FIELD_GOAL'
  /** A repeat set — possession retained off a regained kick (bomb knocked back / drop-out). */
  | 'REPEAT_SET'
  | 'INTERCHANGE'
  | 'HEAD_KNOCK'
  | 'HIA_PASS'
  | 'HIA_FAIL'
  | 'FOUL_PLAY'
  | 'SIN_BIN'
  | 'SIN_BIN_RETURN'
  | 'SEND_OFF'
  | 'INJURY_REPLACEMENT'
  | 'RESERVE_ACTIVATED'
  | 'HALF_TIME'
  | 'FULL_TIME'
  /** Two points from the tee, off a penalty. */
  | 'PENALTY_GOAL'
  | 'PENALTY_GOAL_MISS'
  /** A moment the coach gets to call. Carries `decision`; the outcome follows as ordinary events. */
  | 'DECISION'
  | 'CHALLENGE_WON'
  | 'CHALLENGE_LOST'
  /** A plan reaches the field (yours, or the Blues changing theirs). */
  | 'TACTICS'
  /** QUEENSLANDER! The cry from the box, once a match. */
  | 'RALLY'
  /** Level after eighty: next score wins. */
  | 'GOLDEN_POINT'
  /** Live color commentary — an analyst's reply, appended right after a triggering play. */
  | 'COLOR'

export interface Score {
  qld: number
  nsw: number
}

export interface SelectedTeam {
  side: Side
  lineup: Record<Position, Player>
  kickerId: string
  /**
   * The opponent's scouting profile — where this side will hurt you. Read by the booth's pre-game
   * facts; absent = no specific threat read (legacy/fixture behaviour falls back to a neutral default).
   */
  edgeThreats?: EdgeThreat[]
  /** How this side likes to defend. Absent = they hold their line. */
  defence?: 'HOLD' | 'RUSH' | 'SLIDE'
}

/** The three Origin venues, in series order. */
export type VenueId = 'SUNCORP' | 'ACCOR_SYD' | 'MCG'

export interface Venue {
  id: VenueId
  /** Full display name, e.g. "Suncorp Stadium", "Accor Stadium", "the MCG". */
  stadium: string
  /** Short, sentence-safe ground name the booth uses inline, e.g. "Suncorp", "Accor", "the MCG". */
  groundShort: string
  /** Host city, e.g. "Brisbane", "Sydney", "Melbourne". */
  city: string
  /** Which side runs out at home. */
  homeSide: Side
  /**
   * How much of a fortress this ground is, 0..1 — scales the home-ground edge (TUNING.homeEdge) the
   * home side enjoys and the visitor concedes. 1 = a true fortress (Suncorp); a neutral interstate
   * deck like the MCG sits near 0. Optional: an omitted or 0 value applies NO rating edge (the old
   * flavour-only behaviour), so a venue without it stays byte-identical to a form-free match.
   */
  homeAdvantage?: number
}

/**
 * Maroon-perspective pre-kickoff stakes for a game, derived from (gameNumber, series wins so far).
 * Draws are a no-result, so the "after a draw" variants reuse opener/decider phrasing with a level
 * series strip. See src/series/stakes.ts for the (gameNumber, seriesScore) -> stakes mapping.
 */
export type SeriesStakes =
  | 'OPENER'
  | 'G2_OPEN_AFTER_DRAW'
  | 'G2_CAN_CLINCH'
  | 'G2_MUST_WIN'
  | 'G3_DECIDER'
  | 'G3_DECIDER_AFTER_DRAW'
  | 'G3_DEAD_RUBBER_QLD_UP'
  | 'G3_DEAD_RUBBER_QLD_DOWN'

/**
 * Post-game wrap bucket — the resolved series consequence of a game, from (gameNumber, series wins
 * before, this game's winner). Drives the post-game booth clause and the UI ResultScreen copy.
 * Derived by `deriveWrap` (engine/series.ts) because the booth needs `result.winner`, which only the
 * engine has at broadcast time. Maroon-perspective.
 */
export type SeriesWrap =
  | 'LEAD_TAKEN'
  | 'TRAILING'
  | 'STALEMATE'
  | 'SERIES_CLINCHED_QLD'
  | 'LEVELLED_DECIDER'
  | 'KEPT_ALIVE_DECIDER'
  | 'SERIES_LOST_QLD'
  | 'G2_DRAW'
  | 'DECIDER_WON_QLD'
  | 'DECIDER_LOST_QLD'
  | 'DECIDER_DRAW_RETAIN'
  | 'SWEEP_QLD'
  | 'DEAD_RUBBER_CONSOLATION_NSW'
  | 'DEAD_RUBBER_CONSOLATION_QLD'
  | 'WHITEWASH_QLD'
  | 'DEAD_RUBBER_DRAW'

/**
 * Optional series context the booth reads to name the situation (game number, venue, stakes). Plain
 * data — no React/DOM, never touched by the match play-loop. It rides `setup` into buildBroadcast, so
 * `simulateMatch`/`buildBroadcast` keep their signatures and `series === undefined` is byte-identical
 * to the legacy single-match (Origin I, Brisbane) behaviour. Series tally/progression live in the UI.
 */
export interface SeriesContext {
  gameNumber: 1 | 2 | 3
  /** Games WON before this match (QLD/NSW). Draws don't count. */
  seriesScore: Score
  venue: Venue
  stakes: SeriesStakes
  /** A single match with no series around it (the Daily, a scenario): the booth never mentions a shield. */
  oneOff?: boolean
  /** Pre-match addresses already shown earlier this series — excluded so a speech never repeats. */
  usedSpeechTitles?: string[]
}

export interface PriorRecord {
  games: number
  tries: number
  /** Tonight is his first Origin. Only ever set when that's really so. */
  debut?: boolean
}

export interface MatchSetup {
  qld: SelectedTeam
  nsw: SelectedTeam
  /** When set, the booth narrates the series situation. Absent = legacy single-match behaviour. */
  series?: SeriesContext
  /**
   * Per-player FORM as a signed effective-attribute delta (player id -> points), already including any
   * play-hurt penalty. Read only as pure arithmetic in `effectiveAttr` — set before kickoff, never
   * mid-match. Absent/empty = form-free (byte-identical legacy behaviour).
   */
  form?: Record<string, number>
  /**
   * Per-player head-knock probability multiplier (player id -> multiplier) for DOUBTFUL/play-hurt men
   * carrying a re-injury risk. Scales the existing head-knock roll; absent = 1 (no extra risk).
   */
  reinjury?: Record<string, number>
  /** Rain all night. Absent = dry, and exactly the match it always was. */
  wet?: boolean
  /** What your men had done for you before tonight, by player id. Only the commentary reads it. */
  records?: Record<string, PriorRecord>
  /** The coach's box: opening plan + every live call so far. Absent = the assistant runs it all. */
  coaching?: CoachingSetup
}

export interface MatchEvent {
  minute: number
  seq: number
  type: MatchEventType
  side: Side
  channel?: Channel
  attacker?: Player
  defender?: Player
  /** For INTERCHANGE / personnel events: the player leaving the field. */
  playerOff?: Player
  /** For personnel events: the player coming onto the field. */
  playerOn?: Player
  /** Approx metres made on a carry (contest events). On a KICK event, the kick distance. */
  metres?: number
  /** For a KICK event: which kind of kick it was (clearing / bomb / 40-20 / field goal / touch …). */
  kickType?: KickType
  /** True on the play that completes/ends a set (kick on the last, or a try-ending raid). */
  setComplete?: boolean
  /** Why a personnel/discipline event happened: 'fatigue' | 'return' | 'hia' | 'foul-injury' | clock string. */
  reason?: string
  /** For COLOR events: the analyst's broadcast name (e.g. "Phil Gould"). */
  persona?: string
  /** For COLOR events: the analyst's role badge (e.g. "Analyst"). */
  personaRole?: string
  /** For DECISION events: what is being asked, and what was chosen. */
  decision?: Decision
  chosen?: string
  /** Where the game is up to at this event, for the pitch view. */
  live?: LiveState
  score: Score
  commentary: string
}

export interface ChannelTryBreakdown {
  qldTries: number
  nswTries: number
}

export interface PlayerStatLine {
  id: string
  name: string
  side: Side
  runs: number
  runMetres: number
  tackles: number
  missedTackles: number
  tackleBreaks: number
  lineBreaks: number
  tries: number
  errors: number
  /** Kicks attempted by this player (last-tackle kicks + kicks for touch off a penalty). */
  kicks: number
  /** Total kick distance (metres) by this player. */
  kickMetres: number
  /** Successful 40/20s landed by this player. */
  fortyTwenties: number
  /** Goal-line drop-outs forced by this player's kick (bomb/grubber dead in-goal). */
  forcedDropOuts: number
  /** One-point field goals made by this player. */
  fieldGoals: number
  /** Rough proxy of involvement (carries + tackles) — a stand-in for minutes played. */
  minutesProxy: number
}

export interface MatchStats {
  tries: Record<Side, number>
  lineBreaks: Record<Side, number>
  errors: Record<Side, number>
  byChannel: Record<Channel, ChannelTryBreakdown>
  runMetres: Record<Side, number>
  completedSets: Record<Side, number>
  totalSets: Record<Side, number>
  penalties: Record<Side, number>
  /** Total kicks per side (last-tackle kicks + kicks for touch off a penalty). */
  kicks: Record<Side, number>
  /** Total kick metres per side. */
  kickMetres: Record<Side, number>
  /** Successful 40/20s per side. */
  fortyTwenties: Record<Side, number>
  /** Goal-line drop-outs forced per side. */
  forcedDropOuts: Record<Side, number>
  /** One-point field goals made per side. */
  fieldGoals: Record<Side, number>
  /** How many of those came from outside the 40 and were worth two. */
  twoPointFieldGoals: Record<Side, number>
  /** Two-point penalty goals landed per side. */
  penaltyGoals: Record<Side, number>
  /** Count of each kick type put up, per side (sums to `kicks[side]`). */
  kickTypes: Record<Side, Record<KickType, number>>
  players: Record<string, PlayerStatLine>
}

export interface PlayerOfMatch {
  id: string
  name: string
  side: Side
  rating: number
  line: PlayerStatLine
}

export type SegmentSlot = 'preGame' | 'halfTime' | 'postGame'

export interface Segment {
  /** Display name of the broadcaster speaking (e.g. "Andrew Johns"). */
  persona: string
  /** Their role badge (e.g. "Analyst", "Sideline"). */
  role: string
  /** The fully-rendered line — no unsubstituted tokens. */
  line: string
}

/** A Phil "Gus" Gould-style pre-game address — the stirring send-off shown right before kick off. */
export interface PreMatchSpeech {
  /** The address title, e.g. "The First Hit". */
  title: string
  /** The address, one line per paragraph, in order. */
  lines: string[]
}

export interface MatchBroadcast {
  preGame: Segment[]
  halfTime: Segment[]
  postGame: Segment[]
  /** The Gus Gould address for this game (mood-matched to the series stakes, seeded + deterministic). */
  preMatchSpeech: PreMatchSpeech
}

/** Coarse match-state buckets used to tag context-aware in-play commentary + broadcast facts. */
export type ScorelineBucket =
  | 'tight'
  | 'handy-lead-qld'
  | 'handy-lead-nsw'
  | 'blowout-qld'
  | 'blowout-nsw'

export type PhaseBucket = 'early' | 'middle' | 'last10' | 'post-siren'

/**
 * The match's defining play, crowned by a pure zero-rng scan AFTER the final whistle (see
 * iconicMoment.ts). Crowned regardless of side; `line` is the rendered booth call — frozen text,
 * which is what the career archives (the MVP-label rule: results, never re-renderables).
 */
export interface IconicMoment {
  playerId: string
  playerName: string
  side: Side
  minute: number
  kind: 'TRY' | 'FIELD_GOAL' | 'LINE_BREAK' | 'PENALTY_GOAL'
  scoreAfter: Score
  line: string
}

export interface MatchResult {
  finalScore: Score
  winner: Side | 'DRAW'
  events: MatchEvent[]
  stats: MatchStats
  playerOfMatch: PlayerOfMatch
  /** Pre/half/post-game broadcaster build-up & wrap, always populated by simulateMatch. */
  broadcast: MatchBroadcast
  /** The defining play — set by simulateMatch whenever one is scannable (a 0-0 slog has none). */
  iconicMoment?: IconicMoment
  /** The Maroons' shed, minute by minute, for the bench panel. */
  bench: BenchSnapshot[]
}

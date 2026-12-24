import type { Channel, Player } from '../data/types'
import type { PriorRecord, KickType, MatchEventType, PhaseBucket, ScorelineBucket, Side, Venue } from './types'
import type { Rng } from './rng'

const CHANNEL_PHRASE: Record<Channel, string> = {
  LEFT: 'left edge',
  MIDDLE: 'middle',
  RIGHT: 'right edge',
}

/** Coarse field-position bucket (B2). Derived from the loop's `fieldPosition` (0 = own line, 100 =
 *  opposition line). Threaded purely so an additive `redzone` tag can colour goal-line moments — it
 *  never adds an rng() draw, so the play-stream draw count is unaffected. */
export type FieldZone = 'own-end' | 'middle' | 'redzone'

export interface CommentaryContext {
  rng: Rng
  /** How many times the current attacking channel has been targeted this match. */
  channelTargetCount: number
  score: { qld: number; nsw: number }
  /** Tracks the last template index used per event type to avoid immediate repeats. */
  lastTemplateIndex: Map<string, number>
  /** Rounded clock minute of the event being rendered. */
  minute: number
  /** Coarse scoreline state (margin + leader) at the time of the event. */
  scoreline: ScorelineBucket
  /** Coarse phase of the match (early / middle / last10 / post-siren). */
  phase: PhaseBucket
  /** Coarse attacking field position (B2). Optional — defaults to 'middle' if a caller omits it. */
  fieldZone?: FieldZone
  /** The match venue, for {ground}/{city} tokens. Omitted = the legacy Suncorp/Brisbane default. */
  venue?: Venue
  /** How many times each defender has been beaten (id -> count). Filled in by renderCommentary. */
  beaten?: Map<string, number>
  /** Tries so far by player id, for "that's two" and hat-tricks. Filled in by renderCommentary. */
  tries?: Map<string, number>
  /** What tonight's Maroons had done before tonight. Absent = nobody's keeping count. */
  records?: Record<string, PriorRecord>
  /** Debutants the crowd has already met. Filled in by renderCommentary. */
  met?: Set<string>
  wet?: boolean
  /** Dropped balls so far tonight. Filled in by renderCommentary. */
  spills?: number
  /** The game label for {gameLabel} (e.g. "Origin II"). Omitted = the legacy "Origin I" default. */
  gameLabel?: string
}

/** Bucket the loop's raw 0–100 attacking field position into a coarse zone for the `redzone` tag. */
export function bucketFieldZone(fieldPosition: number): FieldZone {
  if (fieldPosition >= 80) return 'redzone'
  if (fieldPosition <= 35) return 'own-end'
  return 'middle'
}

/**
 * Margin buckets: ≤6 is tight (within a converted try), ≤12 a handy lead (two scores),
 * beyond that a blowout. Leader determines the QLD/NSW suffix.
 */
export function bucketScoreline(score: { qld: number; nsw: number }): ScorelineBucket {
  const margin = score.qld - score.nsw
  const abs = Math.abs(margin)
  if (abs <= 6) return 'tight'
  if (margin > 0) return abs <= 12 ? 'handy-lead-qld' : 'blowout-qld'
  return abs <= 12 ? 'handy-lead-nsw' : 'blowout-nsw'
}

/** Phase buckets keyed off the clock: openings, the grind, the last ten, and post-siren. */
export function bucketPhase(minute: number): PhaseBucket {
  if (minute >= 80) return 'post-siren'
  if (minute >= 70) return 'last10'
  if (minute <= 12) return 'early'
  return 'middle'
}

/**
 * The active context tags for an event — derived purely from phase + scoreline. 'any' is always
 * present so an 'any'-tagged template is never filtered out, guaranteeing a non-empty pool.
 */
function activeTags(ctx: CommentaryContext): Set<ContextTag> {
  const tags = new Set<ContextTag>(['any'])
  if (ctx.phase === 'early') tags.add('early')
  if (ctx.phase === 'last10') tags.add('last10')
  if (ctx.scoreline === 'tight') tags.add('tight')
  if (ctx.scoreline === 'blowout-qld' || ctx.scoreline === 'blowout-nsw') tags.add('blowout')
  // A tight scoreline in the back end of the match reads as a live, swinging contest.
  if (ctx.scoreline === 'tight' && (ctx.phase === 'last10' || ctx.phase === 'middle')) tags.add('comeback')
  // Goal-line pressure (B2). Additive only — never gates the pool empty (every pool has an 'any' line).
  if (ctx.fieldZone === 'redzone') tags.add('redzone')
  return tags
}

export interface CommentaryInput {
  type: MatchEventType
  side: Side
  channel?: Channel
  attacker?: Player
  defender?: Player
  playerOff?: Player
  playerOn?: Player
  metres?: number
  /** For a KICK event: which kind of kick it was. Pass 2 keys kick-type-aware lines off this. */
  kickType?: KickType
  setComplete?: boolean
  reason?: string
}

/** Context selectors a template opts into. 'any' templates are always eligible (the safe fallback). */
export type ContextTag = 'two' | 'opener' | 'takesLead' | 'levels' | 'trailing' | 'run' | 'any' | 'tight' | 'blowout' | 'comeback' | 'last10' | 'early' | 'redzone'

export interface TaggedTemplate {
  tags: ContextTag[]
  text: string
  /**
   * For KICK templates only: the kick type this line is written for. `pickTemplate` filters the KICK
   * pool to lines matching `input.kickType` BEFORE the tag filter + the single rng draw, so a BOMB
   * fires a bomb line, a GRUBBER a grubber line, etc. A KICK template with no `kickType` is a
   * universal fallback (eligible for any kick type). Ignored for non-KICK event types.
   */
  kickType?: KickType
}

/** Wrap flat phrasings as 'any'-tagged so the rare/scripted event types stay context-agnostic. */
function flat(...lines: string[]): TaggedTemplate[] {
  return lines.map((text) => ({ tags: ['any'], text }))
}

const TEMPLATES: Record<MatchEventType, TaggedTemplate[]> = {
  KICKOFF: flat(
    'And we are underway at {ground} — {side} get us started.',
    'The whistle goes, the ball is in the air, {gameLabel} is LIVE.',
    'Here we go. {side} kick off and the place erupts.',
  ),
  // HIGH-FREQUENCY — tagged pools (12-16 each). 'any' lines carry the load; tagged ones colour the
  // moment (some carry {score} so the call references the scoreboard; some are goal-line 'redzone').
  HIT_UP: [
    { tags: ['any'], text: '{attacker} of the {club} crashes it up through the {channelPhrase}.' },
    { tags: ['any'], text: '{attacker} takes the carry down the {channelPhrase}, met head-on by {defender}.' },
    { tags: ['any'], text: 'Hard yards from {attacker}, {defender} there to stop the momentum.' },
    { tags: ['any'], text: '{attacker} hammers into the line, {defender} holds firm.' },
    { tags: ['any'], text: '{attacker} gets the front foot, drags {defender} a couple of extra metres.' },
    { tags: ['any'], text: 'Up the guts goes {attacker} — straight into the meat of the {defender} defence.' },
    { tags: ['any'], text: '{attacker} carts it into the {channelPhrase}, made to work by {defender} on the tackle.' },
    { tags: ['any'], text: 'No nonsense from {attacker} — head down, one out off the ruck, and {defender} stops the roll.' },
    { tags: ['any'], text: 'Strong leg drive from {attacker}, {defender} dragged back a metre but the tackle’s made.' },
    { tags: ['any'], text: '{attacker} props, steps off the right foot and barges into {defender} for the hard metres.' },
    { tags: ['any'], text: 'Bash and barge from {attacker} — {defender} brings him down but not before the front foot.' },
    { tags: ['any'], text: 'Quick play-the-ball the aim — {attacker} drives low into {defender} and works to get to his feet.' },
    { tags: ['early'], text: 'Feeling each other out early — {attacker} tests the {channelPhrase} with a hit-up.' },
    { tags: ['early'], text: '{attacker} sets the tone first carry, {defender} meets him square.' },
    { tags: ['tight', 'comeback'], text: 'Every metre matters here — {attacker} grinds it forward, {defender} won’t give an inch.' },
    { tags: ['tight', 'comeback'], text: 'At {score}, this is where it’s won — {attacker} earns the tough metres, {defender} hangs on.' },
    { tags: ['redzone'], text: 'Right on the line now — {attacker} throws himself at it, {defender} holds him up short.' },
    { tags: ['last10'], text: 'Tired bodies now — {attacker} still finds the energy to crash it up at {defender}.' },
    { tags: ['blowout'], text: '{attacker} keeps chipping away through the {channelPhrase}, the result long since decided.' },
  ],
  TACKLE: [
    { tags: ['any'], text: '{defender} wraps up {attacker} — good defence.' },
    { tags: ['any'], text: 'Brought down by {defender}. Held.' },
    { tags: ['any'], text: '{attacker} goes nowhere, {defender} all over it.' },
    { tags: ['any'], text: 'Solid tackle from {defender}, {attacker} grounded.' },
    { tags: ['any'], text: '{defender} times it beautifully and {attacker} is stopped in his tracks.' },
    { tags: ['any'], text: 'Gang-tackled — {defender} and the cavalry swallow up {attacker} and slow the play-the-ball.' },
    { tags: ['any'], text: '{defender} gets under the ball and lifts — {attacker} taken backwards, that’s a dominant tackle.' },
    { tags: ['any'], text: 'Chop tackle from {defender}, {attacker} chopped down at the ankles.' },
    { tags: ['any'], text: '{defender} reads the run perfectly and shuts {attacker} down a metre behind the ruck.' },
    { tags: ['any'], text: 'Big shot from {defender}! {attacker} stood up in the tackle and held.' },
    { tags: ['any'], text: '{defender} jams up out of the line and drives {attacker} backwards — dominant.' },
    { tags: ['any'], text: 'Two in the tackle — {defender} and his mate wrap {attacker} up and milk the seconds.' },
    { tags: ['early'], text: 'Defensive line up fast and proud — {defender} pins {attacker} behind the advantage line.' },
    { tags: ['tight', 'comeback'], text: 'This is desperation defence — {defender} drives {attacker} back, the line holding under siege.' },
    { tags: ['tight', 'comeback'], text: 'It’s {score} and every tackle’s a war — {defender} stands {attacker} up and won’t let him fall forward.' },
    { tags: ['redzone'], text: 'Goal-line defence at its best — {defender} gets under {attacker} and holds him up. The line holds!' },
    { tags: ['last10'], text: 'Legs gone, hearts still pumping — {defender} digs in and drops {attacker}.' },
    { tags: ['last10'], text: '{defender} throws the body on the line late, {attacker} held up short.' },
    { tags: ['blowout'], text: '{defender} still completing his tackles even with the game gone — {attacker} held.' },
  ],
  MISSED_TACKLE: [
    { tags: ['any'], text: '{defender} misses! {attacker} slips through the {channelPhrase}.' },
    { tags: ['any'], text: 'Ohh, {defender} can’t hold him — {attacker} breaks the line attempt.' },
    { tags: ['any'], text: '{attacker} beats {defender} on the {channelPhrase}, the defence is scrambling.' },
    { tags: ['any'], text: 'That’s a poor read from {defender}, {attacker} surges through.' },
    { tags: ['any'], text: '{attacker} steps {defender} clean out of his boots in the {channelPhrase}.' },
    { tags: ['any'], text: 'Fend! {attacker} plants a palm in {defender}’s chest and bursts off the {channelPhrase}.' },
    { tags: ['any'], text: '{defender} goes for the big one and whiffs it — {attacker} through the gate.' },
    { tags: ['any'], text: 'Footwork from {attacker} — left-right and {defender} is grasping at air in the {channelPhrase}.' },
    { tags: ['any'], text: '{attacker} bumps off the tackle, {defender} left holding nothing but a fistful of jersey.' },
    { tags: ['early'], text: 'Early warning sign — {defender} flies out of the line and {attacker} skips through the {channelPhrase}.' },
    { tags: ['tight', 'comeback'], text: 'Could be the moment! {defender} jams in, {attacker} darts through the gap in the {channelPhrase}.' },
    { tags: ['tight', 'comeback'], text: 'At {score} you cannot miss them — {defender} does, and {attacker} is away through the {channelPhrase}!' },
    { tags: ['redzone'], text: 'Metres out and {defender} misses the tackle — {attacker} is over the top of him and it takes three men to drag him down!' },
    { tags: ['last10'], text: 'Fatigue tells — {defender} can’t get there and {attacker} slices through late.' },
    { tags: ['last10'], text: 'Tired legs, soft shoulder — {attacker} brushes {defender} aside down the {channelPhrase}.' },
    { tags: ['blowout'], text: '{defender}’s heart isn’t in it now — {attacker} waltzes through the {channelPhrase}.' },
  ],
  HALF_BREAK: flat(
    '{attacker} half-breaks down the {channelPhrase} before the cover arrives!',
    'Half a gap for {attacker}! Dragged down just in time.',
    '{attacker} sniffs an opening on the {channelPhrase} — nearly clean.',
    '{attacker} threatens through the {channelPhrase}, the cover does just enough.',
  ),
  LINE_BREAK: [
    { tags: ['any'], text: 'LINE BREAK! {attacker} carves through the {channelPhrase}!' },
    { tags: ['any'], text: '{attacker} is GONE through the {channelPhrase} — clean break!' },
    { tags: ['any'], text: 'They’ve sliced it open! {attacker} into open space down the {channelPhrase}!' },
    { tags: ['any'], text: 'The line’s split! {attacker} away through the {channelPhrase} with grass in front!' },
    { tags: ['any'], text: '{attacker} hits the hole at pace — clean line break in the {channelPhrase}!' },
    { tags: ['any'], text: 'Dummy and away! {attacker} sells it, takes off through the {channelPhrase}, the line’s in bits!' },
    { tags: ['any'], text: '{attacker} steps back inside and there’s nobody home — clean break in the {channelPhrase}!' },
    { tags: ['any'], text: 'Half-gap turned full break — {attacker} accelerates through the {channelPhrase}, cover scrambling!' },
    { tags: ['any'], text: 'They’ve been cut to ribbons! {attacker} streaks through the {channelPhrase} into open field!' },
    { tags: ['early'], text: 'And it’s wide open early! {attacker} bursts through the {channelPhrase} — what a start!' },
    { tags: ['tight', 'comeback'], text: 'THIS could break it open! {attacker} tears through the {channelPhrase}, the cover in tatters!' },
    { tags: ['tight', 'comeback'], text: 'At {score} this is the crack they needed — {attacker} splits the line in the {channelPhrase}!' },
    { tags: ['redzone'], text: 'Right on the line and they’ve broken through! {attacker} barges past the cover in the {channelPhrase}!' },
    { tags: ['last10'], text: 'In the dying stages — {attacker} finds the legs to crack the line in the {channelPhrase}!' },
    { tags: ['last10'], text: 'When it matters most! {attacker} splits them down the {channelPhrase}!' },
    { tags: ['blowout'], text: 'Adding insult to injury — {attacker} strolls through the {channelPhrase} for another break.' },
  ],
  OFFLOAD: flat(
    'Brilliant offload from {attacker} to keep it alive!',
    '{attacker} flicks it out of the tackle — the play rolls on.',
    'Magic hands from {attacker}, the offload sticks.',
    '{attacker} keeps the arms free and pops it away — second phase on!',
  ),
  ERROR: [
    { tags: ['any'], text: 'Knock-on! {attacker} spills it cold. Turnover.' },
    { tags: ['any'], text: '{attacker} coughs it up — the handling lets them down.' },
    { tags: ['any'], text: 'Dropped! {attacker} can’t hold the pill, and that’s a turnover.' },
    { tags: ['any'], text: 'Loose carry from {attacker}, the ball goes to ground.' },
    { tags: ['any'], text: '{attacker} tries to force it and puts it down — possession gone.' },
    { tags: ['any'], text: 'Stripped in the tackle — {attacker} loses the footy and the whistle says handover.' },
    { tags: ['any'], text: 'Forward pass off the hands of {attacker} — the move breaks down, scrum the other way.' },
    { tags: ['any'], text: 'Played at and lost — {attacker} can’t reel in the offload and it bounces dead.' },
    { tags: ['any'], text: '{attacker} overplays his hand, throws the cut-out and it goes to ground. Sloppy.' },
    { tags: ['early'], text: 'Nerves there — {attacker} grasses it cold inside the first set or two.' },
    { tags: ['tight', 'comeback'], text: 'Costly! In a game this tight, {attacker} fumbles it and hands the momentum straight back.' },
    { tags: ['tight', 'comeback'], text: 'You cannot do that here — {attacker} drops it cold with everything in the balance.' },
    { tags: ['tight', 'comeback'], text: 'At {score} that is criminal — {attacker} butchers it and gifts the footy back.' },
    { tags: ['redzone'], text: 'On the line and they’ve dropped it! {attacker} grasses it cold over the chalk — try-scoring chance gone!' },
    { tags: ['last10'], text: 'Heartbreak — {attacker} butchers it late, and that could be the ballgame.' },
    { tags: ['blowout'], text: '{attacker} loses it forward, but it barely matters on this scoreline.' },
  ],
  PENALTY: flat(
    'Penalty against {defender} — discipline cracks under pressure.',
    'There’s the whistle. {defender} gives one away cheaply.',
    '{defender} caught offside, and the {side} hand over field position.',
    'Ill-discipline from {defender} — the referee’s arm is out.',
  ),
  // KICK is kick-type-aware (Pass 2). pickTemplate filters this pool to lines whose `kickType` matches
  // input.kickType FIRST (universal — no kickType — lines are always eligible), THEN by context tag,
  // THEN the single rng draw. Each KickType has ≥3 phrasings so repeat-avoidance has room. The handful
  // of untyped 'any' lines are safe universal fallbacks for any kick.
  KICK: [
    // CLEARING — the default long downfield kick to flip the field.
    { tags: ['any'], kickType: 'CLEARING', text: 'Last tackle — {attacker} sends up a long spiral downfield to flip the field.' },
    { tags: ['any'], kickType: 'CLEARING', text: '{attacker} hoists a clearing kick deep, the territory swap is on.' },
    { tags: ['any'], kickType: 'CLEARING', text: '{attacker} drills it long and high to end the set — handing over field position the smart way.' },
    { tags: ['tight', 'comeback'], kickType: 'CLEARING', text: '{attacker} pins them deep with a clearer — territory is gold at {score}.' },
    { tags: ['last10'], kickType: 'CLEARING', text: 'Clock winding down — {attacker} just clears his lines and trusts the defence.' },
    // BOMB — a high ball hung up for the chasers to contest.
    { tags: ['any'], kickType: 'BOMB', text: 'Bomb on the last! {attacker} puts it up and the chasers tear after it.' },
    { tags: ['any'], kickType: 'BOMB', text: '{attacker} hangs one up under the high ball — the chase has time to get there.' },
    { tags: ['any'], kickType: 'BOMB', text: 'Up it goes from {attacker} — a towering bomb, and it’s anyone’s in the air.' },
    { tags: ['tight', 'comeback'], kickType: 'BOMB', text: 'At {score} {attacker} hangs one up and trusts the chase to win it back.' },
    { tags: ['last10'], kickType: 'BOMB', text: 'Clock winding down — {attacker} sends up a bomb and chases the contest.' },
    // GRUBBER — a low rolling kick into the in-goal.
    { tags: ['any'], kickType: 'GRUBBER', text: 'Grubber in behind from {attacker}, chasing a repeat set.' },
    { tags: ['any'], kickType: 'GRUBBER', text: '{attacker} rolls one along the deck — the grubber skids in behind the line.' },
    { tags: ['any'], kickType: 'GRUBBER', text: '{attacker} stabs a low grubber through the legs of the defence, chasers swarming.' },
    { tags: ['redzone'], kickType: 'GRUBBER', text: '{attacker} stabs a grubber into the in-goal — anyone’s ball over the line!' },
    // CROSS_FIELD — a wide kick to a winger in the corner.
    { tags: ['any'], kickType: 'CROSS_FIELD', text: '{attacker} floats a cross-field kick to the corner — the winger climbs for it!' },
    { tags: ['any'], kickType: 'CROSS_FIELD', text: 'Banana kick across field from {attacker}, curling away from the fullback toward the corner.' },
    { tags: ['any'], kickType: 'CROSS_FIELD', text: '{attacker} goes wide with the cross-fielder — it’s a jump-ball out on the flank.' },
    { tags: ['redzone'], kickType: 'CROSS_FIELD', text: 'Cross-field bomb from {attacker} to the corner — the winger out-leaps his man on the chalk!' },
    // FORTY_TWENTY — the attempt: low, raking, hunting the sideline inside the 20.
    { tags: ['any'], kickType: 'FORTY_TWENTY', text: 'Forty-twenty in the making? {attacker} drills it low and it’s racing for the sideline.' },
    { tags: ['any'], kickType: 'FORTY_TWENTY', text: '{attacker} is going for the 40/20 — raking it along the touchline, will it sit up?' },
    { tags: ['any'], kickType: 'FORTY_TWENTY', text: '{attacker} aims one at the corner from deep — that’s a 40/20 attempt all day.' },
    { tags: ['tight', 'comeback'], kickType: 'FORTY_TWENTY', text: 'At {score} {attacker} backs the boot — drilling it for the sideline, a 40/20 the difference here.' },
    // FIELD_GOAL — the attempt: dropping into the pocket for the one-pointer.
    { tags: ['any'], kickType: 'FIELD_GOAL', text: '{attacker} drops into the pocket… lining up the one-pointer.' },
    { tags: ['any'], kickType: 'FIELD_GOAL', text: 'Here’s the field-goal attempt — {attacker} steps back into the pocket and takes aim at the posts.' },
    { tags: ['any'], kickType: 'FIELD_GOAL', text: '{attacker} sets for the drop goal — one point on offer, and up it goes.' },
    { tags: ['two'], kickType: 'FIELD_GOAL', text: '{attacker} drops back outside the 40. He’s having a crack at the two-pointer!' },
    { tags: ['two'], kickType: 'FIELD_GOAL', text: 'No, surely not. {attacker} from halfway-ish... he’s going for two!' },
    { tags: ['last10', 'tight'], kickType: 'FIELD_GOAL', text: 'This could win it! At {score} {attacker} drops into the pocket for the one-pointer…' },
    // TOUCH — a penalty kick for touch (set by the penalty branch).
    { tags: ['any'], kickType: 'TOUCH', text: '{attacker} takes the kick for touch — territory gained, and the {side} keep the feed.' },
    { tags: ['any'], kickType: 'TOUCH', text: 'Penalty taken — {attacker} finds the sideline and the {side} march downfield.' },
    { tags: ['any'], kickType: 'TOUCH', text: '{attacker} thumps it out on the full into touch — a big chunk of field, and possession stays put.' },
    // Universal fallbacks (no kickType) — always eligible for any kick. Generic, never type-specific.
    { tags: ['any'], text: 'Last tackle — {attacker} puts the boot to it.' },
    { tags: ['any'], text: '{attacker} hoists a kick downfield to end the set.' },
    { tags: ['last10'], text: 'Time almost up — {attacker} kicks, the chasers desperate to force the error.' },
  ],
  // Every line here names the scorer. That is the rule for this pool (pinned in commentary.test.ts).
  TRY: [
    { tags: ['any'], text: 'TRY! {attackerFull} plants it down on the {channelPhrase}!' },
    { tags: ['any'], text: 'They’ve scored! {attackerFull} crashes over on the {channelPhrase}!' },
    { tags: ['any'], text: '{attackerFull} dives in! Four points on the {channelPhrase}!' },
    { tags: ['any'], text: 'Over he goes! {attackerFull} gets it down and {defender} can only watch!' },
    { tags: ['any'], text: 'FOUR POINTS! {attackerFull} finishes it off on the {channelPhrase}!' },
    { tags: ['any'], text: 'He’s reached out and got it down! {attackerFull}, over the line on the {channelPhrase}!' },
    { tags: ['any'], text: 'What a finish! {attackerFull} beats the fullback and slides in!' },
    { tags: ['any'], text: 'Through {defender}, through the cover, and {attackerFull} is IN! TRY!' },
    { tags: ['any'], text: '{attackerFull} skips out of the tackle and reaches out one-handed. TRY!' },
    { tags: ['any'], text: 'Quick hands, half a gap, gone! {attackerFull} scores on the {channelPhrase}!' },
    { tags: ['any'], text: 'Nobody’s catching him! {attackerFull} runs it in from {metres} out!' },
    { tags: ['any'], text: '{defender} comes up, misses, and {attackerFull} says thank you very much. TRY!' },
    { tags: ['opener'], text: 'First blood to the {side}! {attackerFull} opens the scoring on the {channelPhrase}!' },
    { tags: ['opener'], text: 'The deadlock’s broken! {attackerFull} is over, and the {side} strike first!' },
    { tags: ['takesLead'], text: 'THEY HIT THE FRONT! {attackerFull} crosses on the {channelPhrase}, and it’s {score}!' },
    { tags: ['takesLead'], text: 'The lead changes hands! {attackerFull} barges over and the {side} are in front, {score}!' },
    { tags: ['levels'], text: 'ALL SQUARE! {attackerFull} goes over and it’s {score} with the kick to come!' },
    { tags: ['trailing'], text: 'They’re not done yet! {attackerFull} drags the {side} back into it, {score}!' },
    { tags: ['trailing'], text: 'A sniff! {attackerFull} is over and the {side} have a pulse at {score}!' },
    { tags: ['last10'], text: 'LATE TRY! {attackerFull} goes over on the {channelPhrase}! Drama at the death!' },
    { tags: ['last10'], text: 'When the legs are gone and the heart takes over! {attackerFull} finds the line!' },
    { tags: ['blowout'], text: 'They’re piling it on now. {attackerFull} adds another on the {channelPhrase}.' },
  ],
  CONVERSION: flat(
    '{attacker} lines it up... and it sails through. Conversion good. {score}.',
    'The kick from {attacker} is true. Extras added, {score}.',
    '{attacker} slots the conversion. {score}.',
    '{attacker} makes no mistake from the tee. Two more, {score}.',
    'Never looked like missing. {attacker} adds the two and it’s {score}.',
  ),
  PENALTY_GOAL: [
    { tags: ['any'], text: '{attacker} from {metres} out... straight through. Two points, {score}.' },
    { tags: ['any'], text: 'They take the two and {attacker} makes it count. {score}.' },
    { tags: ['any'], text: 'Head down, follow through, flags up. {attacker} lands the penalty goal, {score}.' },
    { tags: ['takesLead'], text: '{attacker} knocks it over and the {side} hit the front! {score}.' },
    { tags: ['levels'], text: '{attacker} levels it up from the tee! {score} and we go again.' },
    { tags: ['last10'], text: 'All the noise in the world and {attacker} doesn’t hear any of it. Two points. {score}.' },
  ],
  PENALTY_GOAL_MISS: flat(
    '{attacker} from {metres} out... no. It’s drifted away, and the {side} get nothing.',
    'Hits the upright! {attacker} can’t believe it. No points for the {side}.',
    '{attacker} pushes it wide. They passed up a set of six for that.',
  ),
  // (Neutral on purpose: either side can challenge.)
  CHALLENGE_WON: flat(
    'The bunker has a look... and it’s overturned! {attacker} was right all along. {side} ball.',
    'There it is on the replay, clear as day! Challenge successful, and the {side} keep it.',
    'Overturned! The {side} get the ball, and they hang on to their challenge.',
  ),
  CHALLENGE_LOST: flat(
    'The bunker isn’t having it. The call stands and the {side} have burnt their challenge.',
    'No good. {attacker} knew it too, by the look of him. Challenge lost.',
    'Call stands. That’s the challenge burnt, and it’s a long way home without one.',
  ),
  TACTICS: flat('{reason}'),
  RALLY: flat(
    'QUEENSLANDER! You can hear it from the box. You can hear it from the car park. The Maroons lift.',
    '“QUEENSLANDER!” The whole side turns around. The whole bench is on its feet.',
    'QUEENSLANDER! One word down the sideline and thirteen men stand up straighter.',
  ),
  GOLDEN_POINT: flat(
    'Eighty minutes can’t split them! {score}, and we’re going to GOLDEN POINT. Next score wins Origin.',
    'The siren goes and nobody moves. {score}. Golden point. One field goal, one try, one mistake.',
  ),
  // Rendered by simulate.ts straight from the question itself.
  DECISION: flat(''),
  // Pass 2 — full tagged outcome pools. These are emitted by the engine AFTER the KICK event as the
  // resolved result of the kicking game. Each substitutes cleanly (no leftover {token}) and is non-empty.
  // DROP_OUT — the kicking side forced it dead in-goal and WINS the drop-out (possession retained).
  DROP_OUT: [
    { tags: ['any'], text: 'Forced it dead! The {side} earn the drop-out — fresh set, great field position.' },
    { tags: ['any'], text: 'Bombed dead in-goal — the {side} force the drop-out and get the ball straight back.' },
    { tags: ['any'], text: 'Pressure pays off — the {side} pin them in-goal and it’s a drop-out, ball back to the {side}.' },
    { tags: ['any'], text: 'They’ve squeezed the error in-goal — drop-out coming, and the {side} reload deep in attack.' },
    { tags: ['tight', 'comeback'], text: 'Huge moment at {score} — the {side} force the drop-out and keep the squeeze on.' },
    { tags: ['last10'], text: 'Exactly what they needed late — the {side} force a drop-out and stay camped on attack.' },
    { tags: ['redzone'], text: 'Right on the line the chase wins it — the {side} force the drop-out, the heat stays on.' },
  ],
  // FORTY_TWENTY — a SUCCESSFUL 40/20. The kicking side regains the feed deep in the opp half.
  FORTY_TWENTY: [
    { tags: ['any'], text: 'FORTY-TWENTY! {attacker} nails it — the {side} get the ball back deep in the opposition half!' },
    { tags: ['any'], text: '{attacker} lands the 40/20! What a weapon — it bounced out inside the 20 and the {side} keep the ball.' },
    { tags: ['any'], text: 'Oh, that is sensational from {attacker} — a perfect 40/20, and the {side} have the feed in attack!' },
    { tags: ['any'], text: 'He’s found the corner! {attacker} drills the 40/20 and the {side} have flipped the whole game with one boot.' },
    { tags: ['last10', 'tight'], text: 'WHAT A TIME! At {score} {attacker} pulls out a 40/20 — the {side} steal the field position and the feed!' },
    { tags: ['comeback'], text: 'That could be the swing — {attacker}’s 40/20 hands the {side} a set deep in opposition territory.' },
  ],
  // FIELD_GOAL — a MADE one-point drop goal. {score} already reflects the point at emit time.
  FIELD_GOAL: [
    { tags: ['any'], text: '{attacker} drops into the pocket… and it’s ONE POINT to the {side}! {score}.' },
    { tags: ['any'], text: 'It’s over! {attacker} steers the field goal through — a one-pointer for the {side}, {score}.' },
    { tags: ['any'], text: 'FIELD GOAL! {attacker} splits the posts from the pocket — the {side} nudge ahead, {score}.' },
    { tags: ['any'], text: '{attacker} makes no mistake with the drop goal — one point, and it could be huge. {score}.' },
    { tags: ['last10', 'tight'], text: 'ICE IN THE VEINS! At the death {attacker} slots the one-pointer for the {side} — {score} and you can’t separate them!' },
    { tags: ['last10'], text: 'The dagger! {attacker} calmly drops one over for the {side} late — {score}.' },
    { tags: ['two'], text: 'FROM DOWNTOWN! {attacker} from outside the 40, and that is TWO POINTS to the {side}! {score}.' },
    { tags: ['two'], text: 'He’s absolutely walloped it... it’s got the legs... TWO! {attacker} from another postcode! {score}.' },
  ],
  // REPEAT_SET — possession retained off a regained kick (bomb knocked back by the chasers).
  REPEAT_SET: [
    { tags: ['any'], text: 'Knocked back by the chasers — the {side} get another crack with a fresh set.' },
    { tags: ['any'], text: 'They’ve regained it! The bomb’s batted back and the {side} reload with a repeat set.' },
    { tags: ['any'], text: 'Repeat set for the {side} — the chase did its job and the pressure stays on.' },
    { tags: ['any'], text: 'The {side} live to fight another six — the kick’s regained and it’s a fresh set on attack.' },
    { tags: ['tight', 'comeback'], text: 'Massive at {score} — the {side} win the ball back off the chase, repeat set and the squeeze is on.' },
    { tags: ['redzone'], text: 'Right on the line they get it back — a repeat set for the {side}, the line under siege again.' },
  ],
  // Filtered by the kick that ended the set, so a clearing kick is never called a wasted bomb.
  TURNOVER_DOWNTOWN: [
    { tags: ['any'], kickType: 'CLEARING', text: 'Good chase, good line. That’s a set completed and the {side} will take it.' },
    { tags: ['any'], kickType: 'CLEARING', text: 'Finds the grass, rolls on. They’ll bring it back from deep in their own end.' },
    { tags: ['any'], kickType: 'CLEARING', text: 'Six tackles, kick to the corner, next man up. The {side} are happy with that.' },
    { tags: ['any'], kickType: 'CLEARING', text: 'The {side} chase in a line and pin them there. Arm wrestle stuff.' },
    { tags: ['last10'], kickType: 'CLEARING', text: 'Down the other end it goes. Every metre’s a mile at this stage.' },
    { tags: ['any'], kickType: 'BOMB', text: 'Taken! Safe as houses under the high ball, and the {side} come up empty.' },
    { tags: ['any'], kickType: 'BOMB', text: 'The fullback calls for it and swallows it whole. No joy for the {side}.' },
    { tags: ['tight', 'comeback'], kickType: 'BOMB', text: 'Defused at {score}! That took some courage with the chasers bearing down.' },
    { tags: ['any'], kickType: 'GRUBBER', text: 'Cleaned up behind the line and worked back into the field of play. The {side} get nothing.' },
    { tags: ['any'], kickType: 'GRUBBER', text: 'Too much on it, or not enough. Either way the {side} hand it over.' },
    { tags: ['any'], kickType: 'CROSS_FIELD', text: 'Batted down in the corner! So close for the {side}.' },
    { tags: ['any'], kickType: 'CROSS_FIELD', text: 'The winger gets up for it but can’t bring it in. Chance gone.' },
    { tags: ['any'], kickType: 'FORTY_TWENTY', text: 'Not quite! It stays in the field, but that’s still a mile of territory for the {side}.' },
    { tags: ['any'], kickType: 'FORTY_TWENTY', text: 'Missed the sideline by a coat of paint. No 40/20, but they’ll start from deep.' },
    { tags: ['any'], kickType: 'FIELD_GOAL', text: 'Wide! The field goal’s missed and the {side} hand it over.' },
    { tags: ['any'], kickType: 'FIELD_GOAL', text: 'Charged at, hurried, and it never got up. No good.' },
    { tags: ['run'], text: 'They ran it on the last and got nothing! The {side} hand it over right there.' },
    { tags: ['run'], text: 'Brave call to run it. Good read to stop it. Changeover.' },
    { tags: ['any'], text: 'Turnover on the last. The {side} hand it back.' },
  ],
  INTERCHANGE: flat(
    '{side} go to the bench — {playerOn} on for {playerOff}.',
    'Fresh legs for the {side}: {playerOff} comes off, {playerOn} into the fray.',
    'Interchange. {playerOff} gets a spell, {playerOn} injects himself.',
    'Rotation for the {side} — {playerOff} to the sideline, {playerOn} on.',
  ),
  HEAD_KNOCK: flat(
    '{attacker} stays down after that one — trainers waving for an HIA.',
    'Oh, {attacker} copped that flush. He goes off for a head check.',
    'Concern for {attacker} — straight down the tunnel for an HIA.',
  ),
  HIA_PASS: flat(
    'Good news — {attacker} is cleared and available to return.',
    '{attacker} passes his HIA. No lasting damage.',
    'The doctors clear {attacker} — he can come back on.',
  ),
  HIA_FAIL: flat(
    '{attacker} fails his HIA — he is done for the night.',
    "That's it for {attacker} — ruled out under the concussion protocol.",
    '{attacker} does not pass the head check. No return.',
  ),
  FOUL_PLAY: flat(
    'Ugly stuff — {defender} caught {attacker} high. The whistle is going.',
    "That's foul play from {defender} on {attacker}. The bunker takes a look.",
    '{defender} oversteps the mark on {attacker} — penalty, and worse may follow.',
  ),
  SIN_BIN: flat(
    'TEN MINUTES! {defender} is in the bin and the {side} are down a man.',
    "{defender} sees yellow — off for ten, and it's twelve against thirteen.",
    'Into the sin bin goes {defender}. The {side} must hold on short-handed.',
  ),
  SIN_BIN_RETURN: flat(
    '{defender} is back from the bin — the {side} are back to a full thirteen.',
    "Ten minutes served. {defender} returns and it's even numbers again.",
    '{defender} jogs back on for the {side} — the sin-bin period is up.',
  ),
  SEND_OFF: flat(
    'OFF! {defender} is sent from the field — the {side} finish a man down.',
    'Red card. {defender} is gone for the rest of the match.',
    '{defender} has been marched. No reprieve — the {side} play out short.',
  ),
  INJURY_REPLACEMENT: flat(
    '{attacker} cannot continue — a forced change for the {side}.',
    "That's a match-ending knock for {attacker}. The {side} reshuffle.",
    '{attacker} is helped off injured — the {side} bring on cover.',
  ),
  RESERVE_ACTIVATED: flat(
    'The extra man is in play — {playerOn} is activated for the {side}.',
    'They unlock the extra man: {playerOn} comes on for the {side}.',
    '{playerOn} gets the call — the {side} tap into their reserve bench.',
  ),
  HALF_TIME: flat(
    'HALF TIME. {score} after forty minutes of Origin football.',
    'The siren sounds for the break — {score}.',
  ),
  FULL_TIME: flat(
    'FULL TIME! It finishes {score}.',
    'The siren! That’s the match — {score}.',
  ),
  // COLOR is an analyst's reply, NOT play-by-play. It has its own salted-rng pools + rendering in
  // colorCommentary.ts and is appended directly by simulateMatch — it NEVER goes through pickTemplate
  // / renderCommentary. This stub exists only to satisfy the exhaustive Record<MatchEventType, …> type;
  // it is never read. (Guarded in renderCommentary too, as belt-and-braces.)
  COLOR: flat(''),
}

/** A break the box had a say in, run down short of the line. {defender} is the last man. */
const AWAY_STOPPED: Record<string, string[]> = {
  BACK: ['{attacker} takes him on... and {defender} hangs on! Got him!', '{attacker} goes himself, but {defender} reads the step and brings him down.'],
  PASS: ['{attacker} draws {defender} and gets the pass away, but the cover is there! So close.', '{attacker} looks for the support... {defender} gets a hand in, and they’re hauled down.'],
  CHIP: ['{attacker} chips over the top... it won’t sit up! {defender} wins the race.', '{attacker} toes it ahead, and it skids away from everyone but {defender}.'],
  RUSH: ['{defender} comes up and absolutely buries {attacker}! What a hit!', '{defender} goes for him, all of it, and stops {attacker} cold!'],
  SIDELINE: ['{defender} shows {attacker} the outside, then shuts the gate! What a tackle!', '{attacker} takes the space he’s given, and {defender} was waiting for it. Saved!'],
  STALL: ['{defender} backs off, backs off... and the cover drags {attacker} down!', '{defender} holds him up just long enough. Maroon jumpers everywhere, and {attacker} is swallowed!'],
}
/** The same, when there was no stopping it. Goes in front of the try call. */
const AWAY_SCORED: Record<string, string[]> = {
  BACK: ['He backs himself and leaves {defender} grabbing at air!', 'One on one with {defender}, and there’s only one winner!'],
  PASS: ['{defender} commits, the pass goes, and there’s a man there!', 'Draw, pass, textbook. {defender} never had a chance!'],
  CHIP: ['Over the top of {defender}, and it sits up beautifully!', 'He’s kicked it past {defender} and won the race!'],
  RUSH: ['{defender} flies up and grabs nothing.', '{defender} comes at him, and he’s stepped him.'],
  SIDELINE: ['{defender} gives him the outside, and he’s got the toe for it.', '{defender} shows him the touchline and he says thanks very much.'],
  STALL: ['{defender} waits for help that never comes.', '{defender} keeps backing away until there’s nowhere left to back.'],
}

const CONVERSION_MISSED = [
  '{attacker} from out wide... no, he’s pulled it. It stays {score}.',
  'It hits the post and stays out! {attacker} can’t add the extras. {score}.',
  'Never quite came back. {attacker} misses the conversion, {score}.',
  '{attacker} shakes his head. No conversion, and in Origin those two points can haunt you.',
]

const QLD_TRY_LIFT = [
  'QUEEEEENSLANDER!',
  'The Maroons faithful are on their feet!',
  'Get up, get up!',
  'You could hear that roar in Cunnamulla!',
  'Strangers are hugging strangers up there!',
  'Oh, how good is Origin!',
]
const NSW_TRY_GROAN = [
  'And the Blues make you pay.',
  'That one hurts, Maroons fans.',
  'Hands on hips behind the Queensland posts.',
  'Somewhere in Sydney someone is being unbearable about that.',
  'Queensland need the next one. Badly.',
]

// Drama partisanship: an event happening TO NSW lifts the Maroon crowd; TO QLD draws a groan.
// These are substituted (not raw-appended) so the {ground}/{city} tokens resolve per venue.
const DRAMA_AGAINST_NSW = ['Advantage Queensland.', 'The Maroons smell blood.', '{ground} roars.']
const DRAMA_AGAINST_QLD = ['Heartbreak for the Maroons.', 'You can feel the dread in {city}.', 'This is a body blow.']
const DRAMA_TYPES = new Set<MatchEventType>(['HIA_FAIL', 'SIN_BIN', 'SEND_OFF', 'INJURY_REPLACEMENT'])

/** What the booth adds ABOUT the men involved. Always follows the call; never replaces it. */
function tagAside(input: CommentaryInput): string | null {
  const a = input.attacker
  const d = input.defender
  if (input.type === 'TRY' && input.side === 'NSW' && d?.tag === 'bolter' && d.attrs.defence < 60) {
    return `${surname(d.name)}, the bolter, will want that one back.`
  }
  if (input.type === 'LINE_BREAK' && input.side === 'QLD' && a?.tag === 'veteran' && a.attrs.composure >= 85) {
    return `You can’t coach that. ${surname(a.name)} has seen it all before.`
  }
  return null
}

/**
 * The running story of a man being hunted: counted per DEFENDER, told only on the beats that matter
 * (second, third, fifth, eighth time), and always after the call itself. It used to be counted per
 * play through the channel and to REPLACE the call, which swallowed nine tries in ten.
 */
function beatenAside(input: CommentaryInput, ctx: CommentaryContext): string | null {
  if (!input.defender || !input.channel) return null
  if (input.type !== 'MISSED_TACKLE' && input.type !== 'LINE_BREAK' && input.type !== 'TRY') return null
  const beaten = (ctx.beaten ??= new Map())
  const count = (beaten.get(input.defender.id) ?? 0) + 1
  beaten.set(input.defender.id, count)
  const name = input.defender.name
  if (count === 3) return `That’s the third time they’ve got past ${name}. They’ve found something.`
  if (count === 5) return `They are living at ${name} tonight.`
  if (count === 8) return `${name} can’t wait for this one to end.`
  return null
}

function scorerAside(input: CommentaryInput, ctx: CommentaryContext): string | null {
  if (input.type !== 'TRY' || !input.attacker) return null
  const tries = (ctx.tries ??= new Map())
  const count = (tries.get(input.attacker.id) ?? 0) + 1
  tries.set(input.attacker.id, count)
  const record = ctx.records?.[input.attacker.id]
  if (record && count < 3) {
    const career = record.tries + count
    if (count === 1 && record.debut) return 'ON DEBUT! He’ll tell his grandkids about that one.'
    if (career === 1 && record.games >= 5) return `${record.games} games he’s waited for that, and look what it means to them.`
    if (career % 5 === 0) return `That’s ${career} tries for this coach.`
  }
  if (count === 2) return `That’s two for ${surname(input.attacker.name)}.`
  if (count === 3) return `HAT-TRICK! Three for ${surname(input.attacker.name)} on the biggest stage of all!`
  if (count > 3) return `That’s ${count} for ${surname(input.attacker.name)}. This is getting silly.`
  return null
}

/** A man coming off the bench for the first time ever. Said once. */
function debutAside(input: CommentaryInput, ctx: CommentaryContext): string | null {
  const on = input.playerOn
  if (input.type !== 'INTERCHANGE' || !on || !ctx.records?.[on.id]?.debut) return null
  const met = (ctx.met ??= new Set())
  if (met.has(on.id)) return null
  met.add(on.id)
  return 'First time in the jersey. Listen to that.'
}

const WET_SPILLS = [
  'It’s like a cake of soap out there.',
  'You can’t throw it around in this.',
  'Greasy ball, wet hands, and that’ll keep happening.',
  'The ball boys have given up on the towels.',
]

/** The weather gets a mention at kick-off and with every third dropped ball. Any more is a forecast. */
function wetAside(input: CommentaryInput, ctx: CommentaryContext): string | null {
  if (!ctx.wet) return null
  if (input.type === 'KICKOFF') return 'And it is bucketing down.'
  if (input.type !== 'ERROR') return null
  const spills = (ctx.spills = (ctx.spills ?? 0) + 1)
  return spills % 3 === 1 ? WET_SPILLS[Math.floor(spills / 3) % WET_SPILLS.length] : null
}

/** Score-story tags for a scoring play: who it put in front, given the score AFTER it. */
function scoreTags(input: CommentaryInput, ctx: CommentaryContext): ContextTag[] {
  const points = input.type === 'TRY' ? 4 : input.type === 'PENALTY_GOAL' ? 2 : 0
  if (points === 0) return []
  const after = input.side === 'QLD' ? ctx.score.qld - ctx.score.nsw : ctx.score.nsw - ctx.score.qld
  const before = after - points
  if (ctx.score.qld + ctx.score.nsw === points) return ['opener']
  if (after > 0 && before <= 0) return ['takesLead']
  if (after === 0) return ['levels']
  if (after < 0 && after >= -12) return ['trailing']
  return []
}

/** The canonical scoreboard phrase used wherever {score} appears (play-by-play + color). */
export function scorePhrase(score: { qld: number; nsw: number }): string {
  return `QLD ${score.qld} - ${score.nsw} NSW`
}

/** A caller's in-play reference: the surname only (e.g. "Nathan Cleary" -> "Cleary"), as you'd hear on
 *  the call. Single-word fixture ids ("def-CL") are returned unchanged. */
export function surname(name?: string): string {
  if (!name) return ''
  const parts = name.split(/\s+/)
  return parts[parts.length - 1]
}

// Full names are reserved for {attackerFull}/{defenderFull}; the everyday {attacker}/{defender}
// resolve to the SURNAME so the call reads like a real broadcaster ("Cleary", not "Nathan Cleary").
const TOKENS: Record<string, (input: CommentaryInput, ctx: CommentaryContext) => string> = {
  attackerFull: (i) => i.attacker?.name ?? '',
  defenderFull: (i) => i.defender?.name ?? '',
  attacker: (i) => surname(i.attacker?.name),
  defender: (i) => surname(i.defender?.name),
  playerOff: (i) => i.playerOff?.name ?? '',
  playerOn: (i) => i.playerOn?.name ?? i.attacker?.name ?? '',
  club: (i) => i.attacker?.club ?? '',
  channelPhrase: (i) => CHANNEL_PHRASE[i.channel ?? 'MIDDLE'],
  side: (i) => (i.side === 'QLD' ? 'Maroons' : 'Blues'),
  score: (_, ctx) => scorePhrase(ctx.score),
  ground: (_, ctx) => ctx.venue?.groundShort ?? 'Suncorp',
  city: (_, ctx) => ctx.venue?.city ?? 'Brisbane',
  reason: (i) => i.reason ?? '',
  metres: (i) => String(i.metres ?? ''),
  gameLabel: (_, ctx) => ctx.gameLabel ?? 'Origin I',
}

function substitute(template: string, input: CommentaryInput, ctx: CommentaryContext): string {
  return template.replace(/\{(\w+)\}/g, (raw, token: string) => TOKENS[token]?.(input, ctx) ?? raw)
}

function pickTemplate(input: CommentaryInput, ctx: CommentaryContext): string {
  const pool = TEMPLATES[input.type]
  // (Pass 2) Pre-draw kick-type filter — for a KICK event, narrow to the lines written for this
  // kickType plus the untyped universal fallbacks; a line with a *different* kickType is dropped. This
  // runs BEFORE the tag filter and BEFORE the single rng draw (exactly like the tag filter), so the
  // draw count is unchanged. For non-KICK events `kickType` is undefined on every template, so this is
  // a no-op pass-through. If a kickType somehow has no matching line, fall back to the full pool.
  let typePool = pool
  if (input.type === 'KICK' || input.type === 'TURNOVER_DOWNTOWN') {
    const byType = pool.filter((t) => t.kickType === undefined || t.kickType === input.kickType)
    if (byType.length > 0) typePool = byType
  }
  // Pre-draw, pure tag filter — narrows the pool to context-appropriate phrasings. 'any' is always
  // in the active set, and every pool has ≥1 'any' template, so `filtered` is never empty.
  const tags = activeTags(ctx)
  const story = scoreTags(input, ctx)
  for (const t of story) tags.add(t)
  const special = input.reason === 'run' || input.reason === 'two' ? input.reason : null
  if (special) tags.add(special)
  // A line about the last ten minutes is only ever true in the last ten minutes, whatever else it says.
  let filtered = typePool.filter(
    (t) => t.tags.some((tag) => tags.has(tag)) && (!t.tags.includes('last10') || tags.has('last10')),
  )
  // A line written for exactly this moment (the lead changing, a run on the last, a kick that has its
  // own ending) beats a generic one.
  const exact = filtered.filter(
    (t) =>
      t.tags.some((tag) => story.includes(tag) || tag === special) ||
      (input.type === 'TURNOVER_DOWNTOWN' && t.kickType !== undefined),
  )
  if (exact.length > 0) filtered = exact
  const effective = filtered.length > 0 ? filtered : typePool

  const key = input.type
  const last = ctx.lastTemplateIndex.get(key)
  // Exactly ONE rng() draw — identical draw count to the pre-tag implementation, so the match
  // event stream stays byte-identical. Repeat-avoidance runs over the filtered subset.
  let idx = Math.floor(ctx.rng() * effective.length)
  if (effective.length > 1 && idx === last) {
    idx = (idx + 1) % effective.length
  }
  ctx.lastTemplateIndex.set(key, idx)
  return effective[idx].text
}

export function renderCommentary(input: CommentaryInput, ctx: CommentaryContext): string {
  // COLOR is rendered + appended by simulateMatch via colorCommentary.ts and never reaches here. The
  // exhaustive TEMPLATES.COLOR entry is a stub, so guard rather than draw against an empty pool.
  if (input.type === 'COLOR') return ''
  const oneOf = (pool: string[]) => pool[Math.floor(ctx.rng() * pool.length)]
  const stopped = input.type === 'LINE_BREAK' ? AWAY_STOPPED[input.reason ?? ''] : undefined
  const scored = input.type === 'TRY' ? AWAY_SCORED[input.reason ?? ''] : undefined
  let line = substitute(
    input.type === 'CONVERSION' && input.reason === 'missed'
      ? oneOf(CONVERSION_MISSED)
      : stopped
        ? oneOf(stopped)
        : scored
          ? `${oneOf(scored)} ${pickTemplate(input, ctx)}`
          : pickTemplate(input, ctx),
    input,
    ctx,
  )
  // The last man just made the tackle of the night: no story here about who got past him.
  const aside = stopped ? null : (scorerAside(input, ctx) ?? debutAside(input, ctx) ?? wetAside(input, ctx) ?? beatenAside(input, ctx) ?? tagAside(input))
  if (aside) line = `${line} ${aside}`

  if (input.type === 'TRY') {
    const partisan = input.side === 'QLD' ? QLD_TRY_LIFT : NSW_TRY_GROAN
    const idx = Math.floor(ctx.rng() * partisan.length)
    // Substitute so the venue tokens (e.g. {ground} in the NSW groan) resolve per venue.
    line = `${line} ${substitute(partisan[idx], input, ctx)}`
  } else if (DRAMA_TYPES.has(input.type)) {
    // The event befalls input.side; bad luck for NSW is good news for the Maroons.
    const partisan = input.side === 'NSW' ? DRAMA_AGAINST_NSW : DRAMA_AGAINST_QLD
    const idx = Math.floor(ctx.rng() * partisan.length)
    line = `${line} ${substitute(partisan[idx], input, ctx)}`
  }
  return line
}

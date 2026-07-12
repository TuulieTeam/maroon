// Live COLOR commentary — the analysts' replies that land right after a big play. This is the second
// voice of the broadcast (the callers do play-by-play in commentary.ts). It is driven ENTIRELY by a
// SEPARATE salted `colorRng` passed in from simulateMatch — it NEVER touches the match `rng`, so it
// cannot perturb the per-play draw count and the play stream stays byte-identical.
//
// Each persona gets ~4-6 authentically in-voice lines per moment. Only {attacker}/{defender}/{score}
// tokens are used, and they're substituted + guarded here so no unsubstituted {token} ever leaks.

import type { PersonaId } from './personas'
import { PERSONAS } from './personas'
import { scorePhrase } from './commentary'
import type { Rng } from './rng'

/** The narrative beats that can draw a color reply. */
export type ColorMoment = 'try' | 'break' | 'middle' | 'discipline' | 'swing' | 'late'

/** Tokens a color line may reference. Substituted + guarded so nothing leaks unrendered. */
export interface ColorVars {
  attacker?: string
  defender?: string
  score: { qld: number; nsw: number }
}

/**
 * Per-persona, per-moment line pools for THE BOOTH's two experts (the studio desk has its own pools
 * in broadcast.ts). Voices, per personas.ts:
 *  - johns (Joey):   halves play & tactical detail — ruck speed, kicking game, the spine. Excitable.
 *  - smith (Cam):    forwards / dummy-half / game-management — dry, understated, reads the middle.
 * Lines are side-neutral (only {attacker}/{defender}/{score} tokens), so either expert can take
 * either side's moment — their LEAN colours the phrasing, never the facts.
 */
export const COLOR_LINES: Record<ColorMoment, Partial<Record<PersonaId, string[]>>> = {
  // A try has just been scored.
  try: {
    johns: [
      'Tactically that was set up two plays earlier — by the time {attacker} got it, {defender} was already beaten. {score}.',
      'Lovely shape in the attack — they fixed the man inside and {attacker} had the overlap to finish. Clinical.',
      'That’s what a good kicking game buys you — field position, then {attacker} cashes it in.',
      'Second-man play — the decoy holds {defender} and {attacker} runs onto a flat ball. Beautiful design.',
      'Quick play-the-ball, numbers on the edge, and {attacker} only has to catch and pass. Ten out of ten.',
      'They’ve targeted that edge all night — pull {defender} in, then go round him. {attacker} finishes it off.',
      'How good is that! {attacker} at the line, one look each way, and {defender} never had a prayer. {score}.',
      'Watch the spine on that one — everyone touched it, everyone moved a defender, and {attacker} gets the glory.',
    ],
    smith: [
      'No accident, that — the platform was laid three sets ago. {attacker} just collects what the forwards earned. {score}.',
      'That’s a try built in the middle. Quick ruck, tired markers, and {attacker} strolls in off the back of it.',
      'Tidy finish from {attacker}. The work was done long before the line — that’s how you build four points.',
      'You win the wrestle, you win the ruck, and eventually {defender} runs out of mates. {attacker} says thanks.',
      'No panic, no wasted play — they went through their shapes and {attacker} took the one that was on. {score}.',
      'The scoreboard says {attacker}, but that try belongs to the blokes who carried the middle for the last ten minutes.',
      'That’s what patience looks like. Hold the ball, ask questions, and {defender} eventually gives the wrong answer.',
      'Simple footy done well — draw, pass, finish. {attacker} won’t score an easier one. {score}.',
    ],
  },

  // A line break — the defence has been split open.
  break: {
    johns: [
      'There’s your ruck speed — quick play-the-ball and {defender} is flat-footed, {attacker} straight through.',
      'That’s a spine working in sync. {attacker} hits the gap because the man inside held {defender} a beat too long.',
      'Watch the footwork — {attacker} fixes one defender and the line folds. That’s halves craft.',
      'Ruck speed again — {attacker} hits it before the line’s set. You can’t defend that.',
      'They’ve isolated {defender} on the edge and gone right at him. {attacker} the obvious out.',
      'How good is that! {attacker} onto it at pace — the line never had a chance to reset.',
      'The scan before the catch — {attacker} saw {defender} isolated two plays back and filed it away. That’s vision.',
    ],
    smith: [
      'That break starts in the middle — tire the big men out and the edge opens up for {attacker}. Simple as that.',
      'Dummy-half’s done his job there. Quick ball, {defender} reaching, and {attacker} is gone.',
      'Watch the middle before you watch the break — the markers were slow, and {attacker} was through before anyone set.',
      'That’s a tired defensive line. {defender} bit in because his legs made the decision for him, and {attacker} punished it.',
      'The break’s made at the play-the-ball. Win the roll, {attacker} gets that half-second, and half a second is plenty.',
      'No stepping, no fending — just timing. {attacker} hit the hole exactly when it opened.',
      'Someone owes {attacker} a thank-you — that gap was bought by the last six carries up the guts.',
    ],
  },

  // Repeated middle-targeting (channelTargetCount >= 3) — Cam Smith's wheelhouse.
  middle: {
    smith: [
      'They keep going back through the middle at {defender} and it keeps giving — you have to wonder when they’ll change it up.',
      'This is game management 101 — soften the middle, wear {defender} down, and the edges open up later. Patient stuff.',
      'Dry truth — {defender}’s middle is leaking, and good sides smell that and just keep coming. {score}.',
      'Win the ruck, win the game. They’re bossing {defender} through the guts and the platform’s only getting better.',
      'Same shop, same result — they keep ordering off {defender} through the middle and it keeps arriving.',
      'Forward-pack footy, this. Grind {defender} down, get the quick ruck, and the back end of the set is theirs.',
      'You watch the play-the-ball speed either side of {defender} — that’s the whole game, right there.',
      'No tricks in that, just intent. Run hard at {defender}, get the arms moving backwards, go again.',
      'The bench matters now. {defender} has made a mountain of tackles and the next carry knows it.',
    ],
    johns: [
      'The middle’s where it’s being won — {defender} can’t get a quick play-the-ball and it’s killing the line speed.',
      'They’ve identified {defender} as the soft shoulder through the middle and they are not going to stop. Smart footy.',
      'No line speed because {defender} can’t get off the deck — that’s how you control the middle.',
      'Field position’s built right here. Dominate {defender} through the guts and the kick comes off the back of it.',
      'Every carry at {defender} buys the halves another metre of time. That’s what the grind is FOR.',
      'It’s not glamorous but it’s Origin — win the collision on {defender} and everything downstream gets easy.',
    ],
  },

  // Discipline — sin bin / send-off / failed HIA.
  discipline: {
    johns: [
      'That’s a body blow — {defender} gone, and now the spine has to reorganise the whole defensive structure on the fly.',
      'Structurally it’s a nightmare — lose {defender} and someone’s covering two jobs in the line.',
      'That’s where games slip — short a man, the edges get exposed and the other side will hunt it.',
      'Watch the markers now — a man short, they can’t commit two, and the dummy-half will feast on it.',
      'Smart sides go straight at the spot {defender} vacated. The next set tells you if they’ve done their homework.',
      'The kicking game changes completely now — a man down, you kick to survive, not to attack.',
      'Watch them try to hide the twelve — shorten the line, protect the edge {defender} left. The attack will find it anyway.',
    ],
    smith: [
      'Discipline is a skill you train, same as a pass. {defender} just dropped it when it mattered most.',
      'Twelve men changes every job on the field. Someone’s now defending two channels, and good sides find him.',
      'No complaints with the call — {defender} knows better. Now his forwards have to carry the cost.',
      'The next ten minutes are about being boring. Complete your sets, kick long, and survive it.',
      'You can’t coach the sin bin away — but you can coach the response. Watch who talks loudest out there now.',
      'That’s the moment the bench matters. A man down, the middles double their workload, and fatigue does the rest.',
      'Quiet word for {defender} at half-time, I’d think. Origin punishes the careless before it punishes the slow.',
    ],
  },

  // Momentum swing — e.g. a 40/20. Joey leads (kicking game is his wheelhouse).
  swing: {
    johns: [
      'THAT is the kicking game — {attacker} turned defence into attack with one boot. That’s a 40/20, and it’s a weapon.',
      'You don’t see those by accident — {attacker} has practised that 40/20 a thousand times. Field position swings, the whole set flips. {score}.',
      'That’s halves craft right there. {attacker} reads the winger up, rakes it low, and the territory’s gone the other way. Brilliant.',
      'That’s a 40/20 in your back pocket for exactly this moment — {attacker} flips the field and the set with it.',
      'Pressure-release valve, that. {attacker} kicks them out of trouble and into attack in one motion. {score}.',
      'Inches from the sideline — {attacker} took the risk on and the reward is a full set on their line.',
      'That’s hours on the training paddock cashing in — {attacker} saw the winger creep and punished it.',
    ],
    smith: [
      'Field position is the quiet currency of Origin — and {attacker} just emptied one pocket into the other.',
      'That’s a set of six earned by a boot. No fuss, maximum value — the forwards get to attack instead of defend.',
      'Watch the next five minutes — that one kick from {attacker} decides where this game gets played. Territory wins these.',
      'The smart play, not the flashy one. {attacker} took what the defence gave him and flipped the field. {score}.',
      'That’s momentum you can measure — sixty metres of it. The tired legs just got a rest and a target.',
      'Games turn on plays nobody puts in the highlights reel. That kick from {attacker} is one of them.',
    ],
  },

  // Late tension — last ten, on the line (e.g. a field goal).
  late: {
    johns: [
      'That’s what the great halves do — see the clock, take the point, ask the question. {attacker} nails it. {score}.',
      'The one-pointer! {attacker} wanted that moment — you can’t teach that appetite. {score}.',
      'Every kid practises that kick after training — {attacker} just landed it with a stadium screaming at him.',
      'Perfect execution — drop, plant, strike. {attacker} never looked like missing. {score}.',
      'The set-up was textbook: middle carry, square the ruck, back to {attacker} in the pocket. Drawn on the whiteboard, delivered on the night.',
      'Nerve, that. The whole ground knew it was coming and {attacker} still delivered. That’s big-match temperament.',
      'One point sounds small until the clock says it isn’t. {attacker} just made the last ten minutes someone else’s problem. {score}.',
    ],
    smith: [
      'Take the point. Every time. {attacker} played the percentages and the scoreboard thanks him. {score}.',
      'That’s game management — no hero play, just the right one. {attacker} banks it and now they defend a lead.',
      'The easy mistake is chasing a try that isn’t there. {attacker} took the sure thing — that’s experience talking. {score}.',
      'Now the game gets simple: complete high, kick long, tackle. The point does the rest.',
      'You could see them set it up three tackles out — everyone in the ground knew, and it still worked. That’s composure.',
      'Quietly, that might be the game. {score}, and every decision from here belongs to the side in front.',
      'No celebration from {attacker} — straight back for the restart. He knows the job isn’t done. Love that.',
    ],
  },
}

/** Substitute the small color token set and strip any stray token so nothing unrendered leaks. */
function renderColorLine(template: string, vars: ColorVars): string {
  return template
    .replace(/\{attacker\}/g, vars.attacker ?? 'the runner')
    .replace(/\{defender\}/g, vars.defender ?? 'the defender')
    .replace(/\{score\}/g, scorePhrase(vars.score))
    .replace(/\{[a-zA-Z]+\}/g, '')
    .trim()
}

export interface ColorPick {
  personaId: PersonaId
  persona: string
  personaRole: string
  line: string
}

/**
 * Deterministically choose a persona (from `candidates`, narrowed to those with lines for `moment`)
 * and one of their lines, drawing ONLY from the passed-in salted `colorRng`. Exactly TWO colorRng()
 * draws (persona, then line); both are spent on a real selection so density stays predictable. If no
 * candidate has lines for the moment, returns null (caller skips — no event appended).
 */
export function pickColor(
  colorRng: Rng,
  moment: ColorMoment,
  candidates: PersonaId[],
  vars: ColorVars,
): ColorPick | null {
  const pool = COLOR_LINES[moment]
  const eligible = candidates.filter((id) => pool[id] && pool[id]!.length > 0)
  if (eligible.length === 0) return null

  const personaId = eligible[Math.floor(colorRng() * eligible.length)]
  const lines = pool[personaId]!
  const line = renderColorLine(lines[Math.floor(colorRng() * lines.length)], vars)
  const p = PERSONAS[personaId]
  return { personaId, persona: p.name, personaRole: p.role, line }
}

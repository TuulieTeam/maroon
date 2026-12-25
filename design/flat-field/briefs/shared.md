# The shared brief

You are building one design concept, a playable one, for **Maroon**: a single-player, browser-based State of Origin (rugby league) coaching game. You pick Queensland's side, set a game plan, then coach the match live from the box: play ticks along on the field and in the commentary, and stops for the big calls. Unapologetically Queensland.

**What the owner said, word for word:** "i dont want to turn this game into having on field 3d - i liked the old skool of watching it all on the field like we did but at the same time open to a deisng system that wasnt 8 bit for it - i want you to have elite award UI design and UX here"

So: the match is watched **on one flat field, seen from above, all of it, all night**. No 3D, no perspective stadium, no 8-bit or pixel art. The bar is an Apple Design Award or a D&AD pencil: something a designer screenshots and a league fan won't close.

**Mode:** Experience, with an Operate core. Someone plays this for 10 minutes a match, 50 nights running.

## The Joy Principle (applies to everything)
- Would a league fan grin? One detail only a fan would think of beats three features. Name yours.
- Does it feel good in use and at rest? The try, and the crowd humming between plays.
- Does it still feel good the fiftieth time? A moment is big because most moments aren't. Most plays must be quiet.
- Is the drama honest? Never fake a close finish or hide the odds.
- Can everyone play? Keyboard, screen reader, small phone, reduced motion.

## What only this game has (the inventory)
1. Thirteen men a side in jersey numbers 1 to 13, each with a job and a channel (left edge, middle, right edge).
2. Six tackles to a set. The last one is a kick and a decision. The tackle count is the game's heartbeat.
3. The ten-metre gap: the defensive line walks back ten and comes up together.
4. The clue: every call comes with something you could see from the box ("Their fullback has crept up into the line"). Read it right and one option is on.
5. The Maroon crowd at Suncorp Stadium (the old Lang Park), four seats in five. Suncorp never celebrates the Blues.
6. QUEENSLANDER!: one cry, once a match, that lifts them when their backs are to the wall.
7. The shield, a best-of-three series, 1-1 tonight: the decider.
8. The kick at goal you strike yourself, by timing.
9. Momentum, from all Blue to all Maroon.
10. Real men with names, tired legs and an interchange bench.
11. Wet nights, mud, and safe hands.
12. Commentary that names the players you picked and says why.

## The rut (build neither)
- **The rut:** the dark sports dashboard: near-black panels, neon accent, glass cards, stat tiles round a small pitch. Football Manager 26's reviews praised its matches and called its menus tangled, cluttered and disorienting; its 2D view was the part people defended.
- **Its opposite:** the ironic retro game: pixels, scanlines, chunky bevels.

## KEEP: every one must hold, on desktop and phone
1. The whole field, both in-goals included, is on screen the entire match, flat, from above, and it is the biggest thing on the screen. No camera moves, no cropping to follow the ball. On a wide screen Queensland attack left to right. On a tall phone you may turn the field so Queensland attack up the screen, if it makes the men bigger.
2. All 26 men are separate, moving, and easy to tell apart by side without relying on colour alone. The man with the ball is obvious and named. A kick reads as height, not distance (a shadow or scale).
3. You can always see: score, minute, who has the ball, tackle count, momentum, and the current line of commentary (up to 165 characters, whole). Earlier lines are reachable.
4. **Calls** stop play. Show title, situation, the clue (`read`), and 2 to 4 options with label and detail, plus `odds` when there is one. Number keys 1 to 4 answer. The field stays visible, because half the clue is on it (in an `away` call, show the runner and the last man and name both). Never hint at the right answer.
5. After a call, `verdict` shows briefly (right or not, and the tally).
6. **Shots at goal:** the aim swings across the posts; Space or the button strikes it; "Leave it to <kicker>" also works. Show the kicker, distance and his odds. Show good or missed when the ball gets there (about 950ms), then `land()`.
7. **QUEENSLANDER!** one button, once a match, key Q. It changes when `rally.wall` is true.
8. **The box:** the game plan (Attack, With the ball, Without it; labels and details are in `planWords`), how hard the Blues are covering each edge (`bench.bluesCover`: 3+ "loaded up", 1.2+ "watching", -1 or less "open", else "even"), the bench with energy and subs (pick who comes off, then who goes on), interchanges left, and who runs the bench (you or the assistant). It can open over part of the field's surround but the field stays visible.
9. **Controls:** pause/play, 1x 2x 4x, next big moment, full time.
10. **Half time:** the desk's lines (`halfTime`) and one way back out. **Full time:** the result, the shield if Queensland won the decider, player of the match, the desk, and Play again (`restart`).
11. A try is a proper moment, a Queensland one most of all. A Blues try is honest and brief.
12. Nothing scrolls sideways. The page itself doesn't scroll during the match. Works at 1440x900, 390x844, 320x568 and 844x390.
13. No official logos, no real club or league marks, no invented numbers, quotes or claims. Every fact on screen comes from the kit.

## The kit: the real match
`<script src="kit/match.js"></script>` gives you `Maroon`. It's the game's own engine; don't edit it. Read `kit/kit.ts` for every field. In short:

```js
const match = Maroon.fromUrl()            // honours ?seed= ?wet=1 ?at= ?paused=1
match.subscribe(render)                   // called on every change of state; read the getters below
match.begin()                             // call once, last
function loop(t){ draw(match.frame(t)); requestAnimationFrame(loop) }
```
- `match.frame(t)` gives `men` (26: side, slot, number, surname, x, z, speed, heading, pose, hasBall, stride), `ball` (x, z, height, inFlight), `duel`, `event`, `age`. Metres: x -50 to 50 between the try lines, in-goal out to ±58; z -34 (top) to 34 (bottom). Movement is already smooth. You draw it. Call it once a frame.
- Poses: run, down, tackle, joy, gutted, kick, dive, stand. Use them.
- State: `info, event, shown, score, minute, live{field,possession,tackle,momentum}, done, paused, speed, asking, kick, plan, planWords, bench, assistantBench, tally, rally, verdict, halfTime, wrap`.
- Actions: `play, pause, setSpeed, answer(id), kick.at(t), kick.strike(x|null), kick.land(), setPlan, sub(offId,onId), setAssistantBench, cry, backOut, jump, toEnd, restart, go(moment)`.
- `?at=` takes start, play, break, try, bluestry, call, away, kick, half, full.
- `match.live.tackle` counts tackles made in this set. Event types and fields are in `src/engine/types.ts`.
- Tonight is seed 7: the real result the engine gives. `match.wrap` is null until full time.
- Sound isn't in the kit. Don't add a dead sound button; the game already has sound and it will be joined up later.

## Build
- One HTML file with inline CSS and JS, plus the kit script and web fonts (open licence only: SIL OFL or Apache, at most two families, named in your comment with the licence). No other requests, no libraries, no images you didn't draw in code.
- Draw the field with canvas or SVG, crisp at any pixel density, 60 frames a second with 26 men. It has to be **beautiful drawn**: the men, their running, the tackle, the ball, the turf, the crowd. This is where the award is won. Spend most of your effort here, then on the call and the try.
- Few words. Let the field do the talking. Text that carries information is never under 13px on desktop or 14px on a phone, and commentary is comfortably bigger.
- Motion explains: a call arriving, a set turning over, a score changing. Interruptible, under 300ms except the big moments, and nothing that delays the player's next input.
- `prefers-reduced-motion`: the kit already snaps the men; you drop everything else that moves, except the goal-kick aim, which needs to move.
- Real buttons, visible focus, one h1, a polite live region for commentary (not every tackle), the canvas labelled.

## Decide first
Before drawing, write four decisions in a comment at the top of the file, one each: `Idea:`, `Voice:` (its speaker, a label, a success and a failure in its words, what it refuses), `Style:` (its name and principles, and how a control presses, how waiting looks, how an error breaks), `Type:` (faces, weights, licences). Every effect must come from your named style's principles. Plain Australian English, no exclamation marks except QUEENSLANDER!, no hype.

## Check, and look at every picture
- Screenshots (a browser and a server are already running; don't start or stop any):
  `node C:/Users/Ash/AppData/Local/Temp/claude/s/769783679647/scratchpad/look-shot.mjs <name> C:/Users/Ash/AppData/Local/Temp/claude/s/769783679647/scratchpad/<name> play,try,call,away,kick,half,full desk,phone`
  Sizes: desk phone small tablet land big. Add `reduced` last for reduced motion. It prints page errors, overflow and small tap targets. Read the PNGs and be a hard judge: compare them with your named practitioners' work, and redo what looks like a template. Expect at least three rounds.
- Then play it: use `cdp.mjs` in that same folder (see `look-shot.mjs` for how) to answer a call, make a sub, change the plan, strike a goal and reach full time, and confirm no page errors.
- Load `mcp__plugin_hivecore_hive__contrast_check` and `mcp__plugin_hivecore_hive__design_detect` with ToolSearch and run both on your file. Fix what fails, or say why it stands.
- Keep each command under about a minute; run independent ones side by side.

## Limits
Write only your own HTML file and your own scratch folder. Don't open your siblings' files, don't touch the kit, the game's source or git, don't start other agents, and don't publish or send anything anywhere.

## Hand back (short)
1. Label and style. 2. "Because this game is about [...], the screen will express [...] through [...], helping [...] to [...]." 3. The four decisions. 4. How it's organised, and how that differs from each sibling. 5. The signature move and the fan-only detail. 6. Two or three safe choices. 7. At least two risks: what each gains and costs. 8. Each KEEP item that is weak or not met, honestly. 9. The last line of each check. 10. What you'd fix next.

# Maroon

Single-player, browser-based State of Origin coaching game. You pick Queensland's 19-man team sheet (+ 2 reserves), set a game plan, then **coach the match live from the box**: play ticks along on a pixel pitch and in the commentary, and stops for the big calls. Unapologetically Maroon. Runs locally; pushing to `main` publishes it to GitHub Pages.

## Stack

Vite + React 19 + TypeScript, **pnpm**, Vitest. Plain CSS with CSS custom properties for theming (`src/styles/theme.css`).

**No Next.js, no backend, no Supabase, no auth, no database** — this is a pure client-side app. Any persistence uses `localStorage`. **Do NOT pull in the DTT-standard stack** (Sentry / Resend / Whop / Upstash / Vercel) — this is a standalone personal game, not a DTT repo.

## The Joy Principle

> Make Maroon a match night you love being in the box for, and love simply having on.

Adapted from HiveCore's. It applies to every change, however routine. Ask these before calling anything done:

- **Would a league fan grin?** One detail only a fan would think of beats three features anyone would. Name yours in the summary, or say why this change is better kept quiet.
- **Does it feel good in use and at rest?** The moment you act (the boot, the flags, the roar) and the moment you don't (the crowd humming, a cane toad crossing the title screen).
- **Does it still feel good the fiftieth time?** Nothing that slows the match down or repeats a joke until it's noise. A moment is big because most moments aren't.
- **Is the drama honest?** Results come from the side you picked and the calls you made. Never fake a close finish, hide the odds, or nudge a kick.
- **Do they come back because they want to?** No guilt, no timers, no nagging, nothing lost by having a night off.
- **Can everyone play?** Keyboard, screen reader, small phone, reduced motion. Anything that depends on timing can be left to the kicker or switched off.

## Architecture invariant (load-bearing — do not break)

`src/engine/**` is **pure framework-agnostic TypeScript with zero React/DOM imports**. `simulateMatch(setup, seed)` computes the *entire* match synchronously as a seeded, deterministic stream of timestamped `MatchEvent`s. `src/ui/**` only **paces and renders** those events (the "live ticking" feel lives in `useMatchPlayback`, not the engine). The engine never imports from `ui`. This separation is enforced by the Node-environment Vitest tests and is what keeps the surface swappable (terminal / 8-bit later) without touching match logic.

The causal spine: selection → player attributes → channel matchups (LEFT/MIDDLE/RIGHT) → weighted event probabilities → commentary that **names the players you picked**. A weak link in a channel gets attacked more *and* loses contests more — so the result feels caused by selection, not random. `causalChain.test.ts` proves this statistically.

## The coach's box

- Calls are **data**: `setup.coaching = { plan, calls }`, each call stamped with `atSeq`. To make a call mid-match the UI re-simulates the whole match with that call added. **Everything before `atSeq` must come out identical**, so never let a call change how many random numbers earlier play draws.
- An event's `seq` is its index in `events`. Playback, calls and Sliding Doors all rely on it.
- A match coached with no calls is the same match the assistant would have coached.
- `Decision.read` is the clue shown to the player and `Decision.on` is the right answer to it. Clues use their own dice (`eyes` in `simulate.ts`), so they never disturb the match. Option descriptions must not give the answer away.
- Tuning lives in `COACHING` in `src/engine/coaching.ts`. Reading every moment right is worth about 16 points of win rate over leaving it to the assistant; always reading them wrong costs about 8 (400 matches each, give or take 3).
- **Shots at goal** are a `DECISION` of kind `STRIKE`, answered `KICKER`, `IN`, `POST` or `WIDE`. That only changes the odds against the one dice roll the kick always had. The swing and the size of the window live in `src/match/kicking.ts`: ordinary timing should land about as often as the kicker would.
- **One man to beat** is a `DECISION` of kind `AWAY`, at either end, about three times a match (`COACHING.away`). The break's one dice roll is already made; the call only moves the odds it's read against. Left alone it's `PLAY_ON` and the odds don't move. Its clues use their own dice (`glance`), because the `eyes` ones settle last-tackle kicks even with nobody coaching. `PitchView` places the last man to match the clue.
- **QUEENSLANDER!** is a `RALLY` call, once a match (`COACHING.rally`). With their backs to the wall it's worth about 1.4 points over the next quarter-hour. Called while on top it's worth next to nothing. Keep that gap: when to call it is the whole decision.
- "Straight to kick-off" names a side and skips the build-up. First-time tips (`src/ui/tips.ts`) are said once per kind of call and never again.
- `src/match/**` sits between the engine and the UI: fixtures, reads, scouting, and the replays behind Sliding Doors (run in a Web Worker).
- **Duels** (`src/daily/duel.ts`) are best of three by link. The seed, names, score and tally all ride in the URL, written from the sender's side. Treat every value in it as untrusted.
- One-off matches (Daily, challenge links, scenarios) set `series.oneOff` so the commentary never mentions a series.

Any change to match results can break the pinned scenarios in `src/scenarios`. Their tests will say which; find new pins rather than loosening the check.

## Conventions

- `pnpm dev` (runs on **port 3001**), `pnpm test`, `pnpm typecheck`, `pnpm lint`.
- Balance/tuning constants live in `TUNING` objects in `src/engine/ratings.ts` (and `simulate.ts`) — one place to twist the knobs.
- Real contemporary names are intentional. Nothing is licensed: no official logos, and the quotes are invented. That needs sorting before the game is promoted or sold.
- Squads, grounds and laws are set as the 2026 series kicks off.

## Scope

**Built:** the series, live coaching, the pitch and sound, seasons with ageing and retirement, the Daily, kicking for goal, highlights, best-of-three duels by link, scenarios, trophies.

**Not built:** playing as New South Wales, anything online beyond sharing a link. See `ROADMAP.md`.

# Maroon

Single-player, browser-based State of Origin coaching game. You pick Queensland's 19-man team sheet (+ 2 reserves), set a game plan, then **coach the match live from the box**: play ticks along on a pixel pitch and in the commentary, and stops for the big calls. Unapologetically Maroon. Runs locally; pushing to `main` publishes it to GitHub Pages.

## Stack

Vite + React 19 + TypeScript, **pnpm**, Vitest. Plain CSS with CSS custom properties for theming (`src/styles/theme.css`).

**No Next.js, no backend, no Supabase, no auth, no database** — this is a pure client-side app. Any persistence uses `localStorage`. **Do NOT pull in the DTT-standard stack** (Sentry / Resend / Whop / Upstash / Vercel) — this is a standalone personal game, not a DTT repo.

## Architecture invariant (load-bearing — do not break)

`src/engine/**` is **pure framework-agnostic TypeScript with zero React/DOM imports**. `simulateMatch(setup, seed)` computes the *entire* match synchronously as a seeded, deterministic stream of timestamped `MatchEvent`s. `src/ui/**` only **paces and renders** those events (the "live ticking" feel lives in `useMatchPlayback`, not the engine). The engine never imports from `ui`. This separation is enforced by the Node-environment Vitest tests and is what keeps the surface swappable (terminal / 8-bit later) without touching match logic.

The causal spine: selection → player attributes → channel matchups (LEFT/MIDDLE/RIGHT) → weighted event probabilities → commentary that **names the players you picked**. A weak link in a channel gets attacked more *and* loses contests more — so the result feels caused by selection, not random. `causalChain.test.ts` proves this statistically.

## The coach's box

- Calls are **data**: `setup.coaching = { plan, calls }`, each call stamped with `atSeq`. To make a call mid-match the UI re-simulates the whole match with that call added. **Everything before `atSeq` must come out identical**, so never let a call change how many random numbers earlier play draws.
- An event's `seq` is its index in `events`. Playback, calls and Sliding Doors all rely on it.
- A match coached with no calls is the same match the assistant would have coached.
- `Decision.read` is the clue shown to the player and `Decision.on` is the right answer to it. Clues use their own dice (`eyes` in `simulate.ts`), so they never disturb the match. Option descriptions must not give the answer away.
- Tuning lives in `COACHING` in `src/engine/coaching.ts`. Reading every moment right is worth about 7 points of win rate over leaving it to the assistant; always reading them wrong costs about 4.
- `src/match/**` sits between the engine and the UI: fixtures, reads, scouting, and the replays behind Sliding Doors (run in a Web Worker).
- One-off matches (Daily, challenge links, scenarios) set `series.oneOff` so the commentary never mentions a series.

Any change to match results can break the pinned scenarios in `src/scenarios`. Their tests will say which; find new pins rather than loosening the check.

## Conventions

- `pnpm dev` (runs on **port 3001**), `pnpm test`, `pnpm typecheck`, `pnpm lint`.
- Balance/tuning constants live in `TUNING` objects in `src/engine/ratings.ts` (and `simulate.ts`) — one place to twist the knobs.
- Real contemporary names are intentional. Nothing is licensed: no official logos, and the quotes are invented. That needs sorting before the game is promoted or sold.
- Squads, grounds and laws are set as the 2026 series kicks off.

## Scope

**Built:** the series, live coaching, the pitch and sound, seasons with ageing and retirement, the Daily, challenge links, scenarios, trophies.

**Not built:** playing as New South Wales, anything online beyond sharing a link. See `ROADMAP.md`.

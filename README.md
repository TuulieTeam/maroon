# Maroon

A State of Origin coaching game for the browser. You pick Queensland's 19 and two reserves, set a game plan, then coach the match from the box: last-tackle calls, penalties, the captain's challenge, substitutions and the half-time talk. Win the series, then keep the shield as your squad ages.

It runs entirely in the browser. There is no server and no account; progress is saved on the device.

## Play it locally

You need Node 22 or later and [pnpm](https://pnpm.io).

```
pnpm install
pnpm dev
```

Then open http://localhost:3001.

## What's in it

- **The series.** Three games, three grounds, one of three Blues sides, with form and injuries carried between games.
- **The coach's box.** Play stops for the big calls. Most give you something to read first ("Edwards is on the wrong side of the field and hasn't noticed"). Spot it and the odds move your way.
- **Kick the goals.** The aim swings across the posts from behind the tee. A better kicker gives you longer. Or leave it to him.
- **One man to beat.** Someone's through and play freezes. Back him, draw and pass, or kick ahead; at the other end, send your fullback at him, show him the outside, or stand off. The gold line and the pitch tell you which.
- **QUEENSLANDER!** Once a match, call it from the box. They lift, then they pay for it. When is up to you.
- **Highlights.** The tries again at full time, with the call.
- **Sliding doors.** After full time, the game replays your match with one call changed, then plays that moment 100 times each way so you can see whether the call was any good.
- **Seasons.** Players age, retire and get replaced. The record to beat is eight shields in a row.
- **Your Maroons.** Every man you pick builds a record in your colours, from his first jersey to his last game. The great ones end up in bronze outside Suncorp, on the title screen for good.
- **Wet nights.** Check the forecast before you pick. The ball's a cake of soap, the kicks are harder, and throwing it around will cost you.
- **Daily Origin.** One match a day, the same for everyone, with a link to challenge a mate.
- **Challenge a mate.** Best of three by text message. You both play the same match; whoever finishes further in front takes the leg.
- **This Day in Origin.** Ten set matches with a condition to meet, replayable until you crack them.

## Working on it

| Command | What it does |
| --- | --- |
| `pnpm test` | Runs every test |
| `pnpm typecheck` | Checks types |
| `pnpm lint` | Checks code style |
| `pnpm build` | Builds the site into `dist` |

Pushing to `main` runs the tests and publishes the site to GitHub Pages.

`CLAUDE.md` explains how the code is laid out and the rules it depends on. `ROADMAP.md` has the history and what's next.

## Names

The players, coaches, commentators, clubs and grounds are real. The game is not licensed or endorsed by the NRL, the state leagues, the players' association or anyone named in it, and every quote is made up. It uses no official logos. Get that sorted before promoting or selling it.

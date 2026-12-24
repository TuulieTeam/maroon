import { useMemo, useRef, useState } from 'react'
import type { ManRecord } from '../../legends'
import { useClear, useGround, useStage } from '../ground/useGround'
import { useIbis } from '../hooks/useIbis'
import { paintArch, paintStatue, poseOf } from '../pixel/statue'
import { H, man, paintStadium } from '../pixel/stadium'
import { paintToad } from '../pixel/toad'
import { usePixelScene } from '../pixel/usePixelScene'
import './TitleScreen.css'

export interface TitleItem {
  label: string
  detail: string
  onClick: () => void
}

const NOWHERE = { current: null }

interface TitleScreenProps {
  /** The one thing to do next. */
  main: TitleItem
  items: TitleItem[]
  /** Your greats, oldest first. They stand over the ground for good. */
  bronze: ManRecord[]
}

/**
 * The front gate: a full house, the lights on, two sides lined up either side of the ball. The crowd
 * holds up the name of the game, one card each.
 */
export function TitleScreen({ main, items, bronze }: TitleScreenProps) {
  const ibis = useIbis(bronze.length)
  const ground = useGround()
  const body = useRef<HTMLElement>(null)
  useStage(undefined, false, { mode: 'gate', bronze: bronze.length, ibis })
  useClear(NOWHERE, NOWHERE, body, 'title')
  const [help, setHelp] = useState(false)

  return (
    <main className={`title-screen ${ground ? '' : 'flat'}`}>
      {!ground && <FlatGate bronze={bronze} ibis={ibis} />}
      <div className="title-body">
        <h1 className={ground ? 'sr-only' : 'title-name'}>MAROON</h1>
        <p className="title-line">Pick the side. Make the calls. Win Queensland the shield.</p>
        <nav ref={body} className="title-menu" aria-label="Main menu">
          <button type="button" className="title-main" onClick={main.onClick}>
            <span>{main.label}</span>
            <small>{main.detail}</small>
          </button>
          {items.map((item) => (
            <button key={item.label} type="button" className="title-item" onClick={item.onClick}>
              <span>{item.label}</span>
              <small>{item.detail}</small>
            </button>
          ))}
          <button type="button" className="title-item" aria-expanded={help} onClick={() => setHelp((h) => !h)}>
            <span>How to play</span>
            <small>Seven things to know</small>
          </button>
        </nav>
        {help && (
          <ol className="title-help">
            <li>
              <strong>Pick 19 and two reserves.</strong> Play men where they play. In a hurry? “Straight to kick-off” names the side for you.
            </li>
            <li>
              <strong>Read the scouting line.</strong> It says where the Blues are soft and how they defend. Set your plan to suit.
            </li>
            <li>
              <strong>Coach it live.</strong> The match stops for the big calls: last tackle, penalties, a man in the clear, the captain’s challenge, half time. Change the plan or the bench whenever you like.
            </li>
            <li>
              <strong>Read the gold line.</strong> Most calls come with something you’ve spotted. Work out what it means and the odds swing your way.
            </li>
            <li>
              <strong>Kick the goals.</strong> The aim swings across the posts. Strike it when it’s between them. A better kicker gives you longer.
            </li>
            <li>
              <strong>Call it once.</strong> “Queenslander!” lifts the whole side for eight minutes, then their legs go. It bites hardest with their backs to the wall.
            </li>
            <li>
              <strong>See what it cost you.</strong> After full time, Sliding Doors replays the game with your biggest calls changed.
            </li>
          </ol>
        )}
      </div>
    </main>
  )
}

/** The same gate, painted flat, for browsers that can't draw the ground. */
function FlatGate({ bronze, ibis }: { bronze: ManRecord[]; ibis: number }) {
  const scene = useMemo(() => {
    const poses = bronze.map((_, i) => poseOf(i))
    return (ctx: CanvasRenderingContext2D, W: number, now: number) => paint(ctx, W, now, poses, ibis)
  }, [bronze, ibis])
  return <canvas ref={usePixelScene(scene)} height={H} className="title-canvas" aria-hidden="true" />
}

function paint(ctx: CanvasRenderingContext2D, W: number, now: number, poses: number[], ibis: number): void {
  paintStadium(ctx, W, now)
  const mid = Math.round(W / 2)
  // From the middle out, either side, as many as the screen has room for.
  poses.forEach((pose, i) => {
    const out = 30 + Math.floor(i / 2) * 34
    if (out + 14 >= W / 2) return
    const x = mid + (i % 2 ? out : -out)
    paintArch(ctx, x, 133)
    paintStatue(ctx, x, 133, pose, i === ibis)
  })

  // The two sides, front on, arms linked for the anthem.
  for (let i = 0; i < 13; i++) {
    man(ctx, mid - 24 - i * 13, 137, '#8d1839', '#f4c430', '#5a0d25', i)
    man(ctx, mid + 15 + i * 13, 137, '#6fb4ea', '#ffffff', '#123a6b', i + 3)
  }
  // The ball on halfway.
  ctx.fillStyle = 'rgba(0,0,0,0.35)'
  ctx.fillRect(mid - 5, 169, 10, 2)
  ctx.fillStyle = '#fff6dc'
  ctx.fillRect(mid - 4, 161, 8, 8)
  ctx.fillRect(mid - 2, 159, 4, 12)
  ctx.fillStyle = '#a63a26'
  ctx.fillRect(mid - 4, 164, 8, 2)

  if (now > 0) paintToad(ctx, W, now)
}

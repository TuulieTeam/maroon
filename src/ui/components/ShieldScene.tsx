import { H, man, paintStadium } from '../pixel/stadium'
import { usePixelScene } from '../pixel/usePixelScene'
import { useGround } from '../ground/useGround'
import './ShieldScene.css'

const said = (winner: 'QLD' | 'NSW') =>
  winner === 'QLD'
    ? 'The Maroons on the grass, the captain lifting the shield, streamers coming down'
    : 'The Blues lift the shield while the Maroons look on'

/**
 * The end of a series. Queensland out in the middle with the shield, or watching the Blues do it. It
 * happens in the ground behind the page, so all this does is get the page out of the way.
 */
export function ShieldScene({ winner }: { winner: 'QLD' | 'NSW' }) {
  const ground = useGround()
  return ground ? <div className="shield-room" role="img" aria-label={said(winner)} /> : <FlatShield winner={winner} />
}

function FlatShield({ winner }: { winner: 'QLD' | 'NSW' }) {
  const canvasRef = usePixelScene(winner === 'QLD' ? paintWin : paintLoss)
  return <canvas ref={canvasRef} height={H} className="shield-scene" role="img" aria-label={said(winner)} />
}

const MAROON = ['#8d1839', '#f4c430', '#5a0d25'] as const
const BLUE = ['#6fb4ea', '#ffffff', '#123a6b'] as const

function paintWin(ctx: CanvasRenderingContext2D, W: number, now: number): void {
  paintStadium(ctx, W, now, 0.05)
  const mid = Math.round(W / 2)
  stage(ctx, mid)
  for (let i = 0; i < 6; i++) {
    man(ctx, mid - 22 - i * 13, 118 - hop(now, i), ...MAROON, i)
    man(ctx, mid + 12 + i * 13, 118 - hop(now, i + 7), ...MAROON, i + 7)
  }
  lift(ctx, mid, now, MAROON)
  streamers(ctx, W, now, ['#f4c430', '#8d1839', '#ffe9a3', '#c2274f'])
}

function paintLoss(ctx: CanvasRenderingContext2D, W: number, now: number): void {
  paintStadium(ctx, W, now, 0.6)
  const mid = Math.round(W / 2) + 40
  stage(ctx, mid)
  for (let i = 0; i < 4; i++) {
    man(ctx, mid - 22 - i * 13, 118 - hop(now, i), ...BLUE, i)
    man(ctx, mid + 12 + i * 13, 118 - hop(now, i + 7), ...BLUE, i + 7)
  }
  lift(ctx, mid, now, BLUE)
  // The Maroons, spread out on the grass and not going anywhere.
  for (let i = 0; i < 6; i++) man(ctx, mid - 100 - i * 17, 146 + (i % 3) * 4, ...MAROON, i + 2)
  streamers(ctx, W, now, ['#6fb4ea', '#ffffff', '#3f7fc0'])
}

const hop = (now: number, i: number) => (now === 0 ? 0 : Math.max(0, Math.round(Math.sin(now / 150 + i * 1.9) * 4)))

function stage(ctx: CanvasRenderingContext2D, mid: number): void {
  ctx.fillStyle = 'rgba(0,0,0,0.35)'
  ctx.fillRect(mid - 100, 158, 200, 4)
  ctx.fillStyle = '#2a0a16'
  ctx.fillRect(mid - 98, 143, 196, 16)
  ctx.fillStyle = '#f4c430'
  ctx.fillRect(mid - 98, 142, 196, 2)
}

/** The captain, arms up, and the shield going with them. */
function lift(ctx: CanvasRenderingContext2D, mid: number, now: number, [shirt, trim, shorts]: readonly [string, string, string]): void {
  const up = now === 0 ? 3 : Math.round((Math.sin(now / 380) + 1) * 2)
  const y = 110
  man(ctx, mid - 5, y, shirt, trim, shorts, 4)
  ctx.fillStyle = '#c68a5c'
  ctx.fillRect(mid - 9, y - 8 - up, 3, 16 + up)
  ctx.fillRect(mid + 6, y - 8 - up, 3, 16 + up)
  const top = y - 34 - up
  // A timber shield, silver boss, little plaques round the edge.
  const rows = [22, 24, 24, 24, 24, 24, 24, 22, 20, 18, 14, 10, 6]
  rows.forEach((w, r) => {
    ctx.fillStyle = '#5b3216'
    ctx.fillRect(mid - w / 2, top + r * 2, w, 2)
    if (w > 8) {
      ctx.fillStyle = '#8a5226'
      ctx.fillRect(mid - w / 2 + 2, top + r * 2, w - 4, 2)
    }
  })
  ctx.fillStyle = '#e8edf2'
  ctx.fillRect(mid - 5, top + 6, 10, 10)
  ctx.fillStyle = '#aab4be'
  ctx.fillRect(mid - 3, top + 8, 6, 6)
  ctx.fillStyle = '#f4c430'
  for (const [dx, dy] of [[-9, 3], [-3, 2], [3, 2], [7, 3], [-9, 10], [7, 10], [-6, 18], [4, 18]]) ctx.fillRect(mid + dx, top + dy, 2, 2)
  // Glint.
  if (now > 0 && Math.floor(now / 200) % 9 === 0) {
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(mid - 6, top + 4, 2, 6)
    ctx.fillRect(mid - 8, top + 6, 6, 2)
  }
}

function streamers(ctx: CanvasRenderingContext2D, W: number, now: number, colours: string[]): void {
  for (let i = 0; i < W / 3; i++) {
    const fall = 14 + (i % 5) * 5
    const y = ((i * 47) % (H + 20)) + (now / 1000) * fall
    const x = (i * 89) % W
    ctx.fillStyle = colours[i % colours.length]
    const flat = now > 0 && Math.floor(now / 180 + i) % 2 === 0
    ctx.fillRect(Math.round(x + Math.sin(now / 500 + i) * 3), Math.round(y % (H + 20)) - 10, flat ? 3 : 2, flat ? 1 : 3)
  }
}

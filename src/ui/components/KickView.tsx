import { useCallback, useEffect, useRef, useState } from 'react'
import type { Decision, Strike } from '../../engine'
import { aimAt, aimFor, strikeAt } from '../../match/kicking'
import { useGround } from '../ground/useGround'
import { paintRain } from '../pixel/rain'
import './KickView.css'

const W = 320
const H = 156
const HORIZON = 74
const TEE = { x: W / 2, y: 137 }
/** Boot to posts, in ms. */
const FLIGHT = 950
/** A tap left over from the last button must not take the kick. */
const SETTLE = 450

interface Flight {
  strike: Strike
  made: boolean
  /** Where it was pointed, in pixels right of straight ahead. */
  aim: number
  at: number
}

interface KickViewProps {
  decision: Decision
  blueCrowd: number
  wet?: boolean
  /** Decides the outcome of a strike. Called once, the moment boot meets ball. */
  onStrike: (strike: Strike) => boolean
  /** The ball has got there: let the match know. */
  onLanded: () => void
}

/**
 * The view from behind the tee. The ground draws it when there is one, out on the same grass; without
 * one it's painted flat. Either way the aim is judged on the frame you saw.
 */
export function KickView({ decision, blueCrowd, wet, onStrike, onLanded }: KickViewProps) {
  const shot = decision.shot!
  const ground = useGround()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const strikeRef = useRef<HTMLButtonElement>(null)
  const [aim] = useState(() => aimFor(shot))
  // A different swing every time, so it's read and not memorised.
  const [start] = useState(() => Math.random() * Math.PI * 2)
  const [bornAt] = useState(() => performance.now())
  const pointed = useRef(0)
  const flight = useRef<Flight | null>(null)
  const [struck, setStruck] = useState<Flight | null>(null)
  const landed = useRef(onLanded)
  useEffect(() => {
    landed.current = onLanded
  }, [onLanded])

  const launch = useCallback(
    (own: boolean) => {
      if (flight.current || performance.now() - bornAt < SETTLE) return
      // Judged on what was on the screen, not on where the maths had got to since.
      const strike: Strike = own ? strikeAt(aim, pointed.current) : 'KICKER'
      const made = onStrike(strike)
      const his = aim.posts + (made ? 0.35 : 1.8) * aim.half * (start > Math.PI ? 1 : -1)
      flight.current = { strike, made, aim: own ? pointed.current : his, at: performance.now() }
      setStruck(flight.current)
    },
    [aim, bornAt, onStrike, start],
  )

  useEffect(() => {
    if (!struck) return
    const t = window.setTimeout(() => landed.current(), FLIGHT)
    return () => window.clearTimeout(t)
  }, [struck])

  useEffect(() => {
    strikeRef.current?.focus({ preventScroll: true })
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
      const elsewhere = e.target instanceof HTMLElement && e.target !== strikeRef.current && e.target.closest('button, input')
      if (e.key !== ' ' || elsewhere) return
      e.preventDefault()
      launch(true)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [launch])

  useEffect(() => {
    if (!ground) return
    ground.lineUp({
      metresOut: shot.metresOut,
      from: shot.from,
      posts: aim.posts,
      half: aim.half,
      read: (now) => {
        const f = flight.current
        if (!f) pointed.current = aimAt(aim, now - bornAt, start)
        return { aim: pointed.current, flight: f && { aim: f.aim, strike: f.strike, made: f.made, t: Math.min(1, Math.max(0, (now - f.at) / FLIGHT)) } }
      },
    })
    return () => ground.lineUp(null)
  }, [ground, shot, aim, bornAt, start])

  useEffect(() => {
    const ctx = canvasRef.current?.getContext('2d')
    if (!ctx) return
    ctx.imageSmoothingEnabled = false
    const scene = paintScene(aim.posts, aim.half, blueCrowd)
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let raf = 0
    const frame = (now: number) => {
      ctx.drawImage(scene, 0, 0)
      const f = flight.current
      const t = f ? Math.min(1, (now - f.at) / FLIGHT) : 0
      if (!f) pointed.current = aimAt(aim, now - bornAt, start)
      if (f && t === 1) {
        paintFlags(ctx, aim.posts, aim.half, f.made)
        if (f.made && !still) paintJoy(ctx, now, blueCrowd)
      }
      // Behind the aim and the ball, never over them.
      if (wet) paintRain(ctx, W, H, still ? 0 : now)
      paintKicker(ctx, f ? Math.min(1, (now - f.at) / 160) : 0)
      if (!f) paintAim(ctx, pointed.current, aim.posts, aim.half)
      paintBall(ctx, f, t, aim.posts, aim.half)
      if (f && t === 1) paintVerdict(ctx, f)
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [aim, blueCrowd, bornAt, start, wet])

  // The verdict goes up when the ball gets there, not when it leaves the boot.
  const [there, setThere] = useState(false)
  useEffect(() => {
    if (!struck) return
    const t = window.setTimeout(() => setThere(true), FLIGHT)
    return () => window.clearTimeout(t)
  }, [struck])

  const surname = shot.kicker.split(/\s+/).at(-1)
  return (
    <>
      {ground ? (
        <div className="kick-tap" onPointerDown={() => launch(true)} aria-hidden="true" />
      ) : (
        <canvas ref={canvasRef} width={W} height={H} className="kick-canvas" aria-hidden="true" onPointerDown={() => launch(true)} />
      )}
      {ground && struck && there && (
        <p className={`kick-verdict ${struck.made ? 'good' : ''}`} role="status">{verdict(struck)}</p>
      )}
      <div className="decision kick-card" role="group" aria-label={`${decision.title}. ${decision.situation}`}>
        <h2 className="decision-title">{decision.title}</h2>
        <p className="decision-situation">{decision.situation}</p>
        <div className="kick-buttons">
          <button
            ref={strikeRef}
            type="button"
            className="btn-primary"
            disabled={!!struck}
            onPointerDown={() => launch(true)}
            onClick={() => launch(true)}
          >
            Strike it
          </button>
          <button type="button" className="decision-option" disabled={!!struck} onClick={() => launch(false)}>
            <span className="decision-label">
              Leave it to {surname}
              <span className="decision-odds">{Math.round(shot.odds * 100)}%</span>
            </span>
          </button>
        </div>
      </div>
    </>
  )
}

function verdict(f: Flight): string {
  if (f.strike === 'POST') return f.made ? 'OFF THE POST AND IN!' : 'OFF THE POST!'
  return f.made ? "IT'S GOOD!" : 'WIDE!'
}

const POST_TOP = 4
const barY = (half: number) => HORIZON - Math.round(half * 1.05)

function paintScene(posts: number, half: number, blueCrowd: number): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const g = c.getContext('2d')!
  g.fillStyle = '#10041a'
  g.fillRect(0, 0, W, H)
  for (let row = 0; row < 14; row++) {
    for (let col = 0; col < W / 4; col++) {
      const id = (row * 97 + col * 57) % 11
      const blue = ((col * 31 + row * 17) % 20) / 20 < blueCrowd
      // Dim: they're in the dark up there, and the posts have to stand out.
      g.fillStyle = blue ? (id % 2 ? '#1f4166' : '#355f85') : id % 4 === 0 ? '#7a6424' : id % 3 === 0 ? '#5f5348' : '#4c1022'
      g.fillRect(col * 4 + (row % 2) * 2, 12 + row * 4, 3, 3)
    }
  }
  // Turf, mown in bands that widen as they come at you.
  let y = HORIZON
  for (let band = 0; y < H; band++) {
    const depth = 5 + band * 5
    g.fillStyle = band === 0 ? '#1d5a9c' : band % 2 ? '#2f7a3a' : '#2a6e35'
    g.fillRect(0, y, W, depth)
    y += depth
  }
  g.fillStyle = 'rgba(255,255,255,0.8)'
  g.fillRect(0, HORIZON + 5, W, 1)
  g.fillStyle = 'rgba(255,255,255,0.35)'
  g.fillRect(0, HORIZON + 30, W, 1)

  const mid = W / 2 + posts
  g.fillStyle = '#fdf9ee'
  for (const x of [mid - half - 2, mid + half]) g.fillRect(Math.round(x), POST_TOP, 2, HORIZON + 3 - POST_TOP)
  g.fillRect(Math.round(mid - half), barY(half), half * 2, 2)
  g.fillStyle = '#8d1839'
  for (const x of [mid - half - 4, mid + half - 2]) g.fillRect(Math.round(x), HORIZON - 9, 6, 12)
  return c
}

function paintAim(ctx: CanvasRenderingContext2D, aim: number, posts: number, half: number): void {
  const x = W / 2 + aim
  const y = barY(half) - 12
  ctx.fillStyle = 'rgba(255,246,220,0.55)'
  for (let i = 1; i < 9; i++) ctx.fillRect(Math.round(TEE.x + ((x - TEE.x) * i) / 9), Math.round(TEE.y - 8 + ((y - TEE.y + 8) * i) / 9), 2, 2)
  const on = Math.abs(aim - posts) <= half
  ctx.fillStyle = '#120308'
  ctx.fillRect(Math.round(x) - 5, y - 5, 11, 11)
  ctx.fillStyle = on ? '#f4c430' : '#ffffff'
  ctx.fillRect(Math.round(x) - 4, y, 9, 1)
  ctx.fillRect(Math.round(x), y - 4, 1, 9)
  if (on) ctx.fillRect(Math.round(x) - 2, y - 2, 5, 5)
}

/** The kicker from behind, planted beside the ball. `swing` runs 0 to 1 as the boot comes through. */
function paintKicker(ctx: CanvasRenderingContext2D, swing: number): void {
  const x = TEE.x - 30 + Math.round(swing * 9)
  const y = TEE.y - 48
  const px = (c: string, dx: number, dy: number, w: number, h: number) => {
    ctx.fillStyle = c
    ctx.fillRect(x + dx, y + dy, w, h)
  }
  px('rgba(0,0,0,0.3)', -2, 51, 24, 3)
  px('#3b2417', 6, 0, 8, 7)
  px('#c68a5c', 7, 7, 6, 3)
  px('#8d1839', 0, 10, 20, 18)
  px('#f4c430', 0, 15, 20, 3)
  px('#c68a5c', -2, 20, 4, 9)
  px('#c68a5c', 18, 20, 4, 9)
  px('#5a0d25', 3, 28, 14, 8)
  px('#c68a5c', 4, 36, 4, 6)
  px('#8d1839', 4, 42, 4, 8)
  const kick = Math.round(swing * 8)
  px('#c68a5c', 12 + kick / 2, 36 - kick / 4, 4, 6)
  px('#8d1839', 12 + kick, 42 - kick / 2, 4, 8)
}

function paintBall(ctx: CanvasRenderingContext2D, f: Flight | null, t: number, posts: number, half: number): void {
  let x = TEE.x
  let y = TEE.y - 10
  let size = 1
  if (!f) {
    ctx.fillStyle = '#e4a534'
    ctx.fillRect(TEE.x - 4, TEE.y + 1, 8, 2)
  } else {
    const target = W / 2 + f.aim
    const side = f.aim < posts ? -1 : 1
    const goalY = barY(half) - 12
    const hit = f.strike === 'POST'
    // Off the paint: it reaches the upright, then goes in or stays out.
    const reach = hit ? Math.min(1, t / 0.75) : t
    const gate = hit ? W / 2 + posts + side * half : target
    x += (gate - x) * reach
    // Up off the boot quickly, then hanging there while everyone holds their breath.
    y += (goalY - y) * (1 - (1 - reach) ** 2.4) - Math.sin(Math.PI * reach) * 10
    if (hit && t > 0.75) {
      const after = (t - 0.75) / 0.25
      x += (f.made ? -side : side) * after * half * 0.9
      y += after * (f.made ? -4 : 22)
    }
    size = 1 - reach * 0.66
  }
  const w = Math.max(3, Math.round(9 * size))
  const h = Math.max(4, Math.round(13 * size))
  ctx.fillStyle = '#fff6dc'
  ctx.fillRect(Math.round(x - w / 2), Math.round(y - h / 2), w, h)
  ctx.fillStyle = '#a63a26'
  ctx.fillRect(Math.round(x - w / 2), Math.round(y - 1), w, Math.max(1, Math.round(2 * size)))
}

/** Two touch judges behind the posts. Flags up means it's good, and everyone at the ground knows it. */
function paintFlags(ctx: CanvasRenderingContext2D, posts: number, half: number, made: boolean): void {
  for (const side of [-1, 1]) {
    const x = Math.round(W / 2 + posts + side * (half + 9)) - 2
    ctx.fillStyle = '#e0ac82'
    ctx.fillRect(x + 1, HORIZON - 12, 3, 3)
    ctx.fillStyle = '#f2e23a'
    ctx.fillRect(x, HORIZON - 9, 5, 6)
    ctx.fillStyle = '#16181d'
    ctx.fillRect(x, HORIZON - 3, 5, 5)
    ctx.fillStyle = '#ffffff'
    if (made) {
      ctx.fillRect(x + (side < 0 ? 5 : -1), HORIZON - 22, 1, 14)
      ctx.fillStyle = '#e2533f'
      ctx.fillRect(x + (side < 0 ? 6 : -7), HORIZON - 22, 6, 5)
    } else {
      ctx.fillRect(x + (side < 0 ? 5 : -1), HORIZON - 7, 1, 9)
    }
  }
}

function paintJoy(ctx: CanvasRenderingContext2D, now: number, blueCrowd: number): void {
  for (let col = 0; col < W / 4; col++) {
    if (((col * 31) % 20) / 20 < blueCrowd) continue
    const hop = Math.round(Math.abs(Math.sin(now / 95 + col)) * 3)
    ctx.fillStyle = col % 3 ? '#8d1839' : '#f4c430'
    ctx.fillRect(col * 4, HORIZON - 5 - hop, 3, 3)
  }
}

function paintVerdict(ctx: CanvasRenderingContext2D, f: Flight): void {
  const text = verdict(f)
  ctx.fillStyle = f.made ? 'rgba(106,15,43,0.92)' : 'rgba(18,3,8,0.88)'
  ctx.fillRect(0, 88, W, 32)
  ctx.fillStyle = f.made ? '#f4c430' : '#c79aa9'
  ctx.fillRect(0, 88, W, 2)
  ctx.fillRect(0, 118, W, 2)
  ctx.textAlign = 'center'
  ctx.font = '30px VT323, monospace'
  ctx.fillText(text, W / 2, 113)
}

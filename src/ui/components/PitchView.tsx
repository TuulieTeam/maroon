import { useEffect, useRef } from 'react'
import type { AwayChoice, MatchEvent, Side } from '../../engine'
import { paintRain } from '../pixel/rain'
import './PitchView.css'

/**
 * The match itself, in chunky pixels. Purely a read-out of the event stream: every sprite chases a
 * target worked out from the current event, so it can't disagree with the commentary. QLD always run
 * left to right, so "which way are we going" never needs asking.
 */
const W = 320
const H = 156
const TOP = 26
const BOTTOM = 152
const IN_GOAL = 20
const PER_METRE = (W - IN_GOAL * 2) / 100

const COLORS = {
  QLD: { shirt: '#8d1839', trim: '#f4c430', shorts: '#5a0d25' },
  NSW: { shirt: '#6fb4ea', trim: '#ffffff', shorts: '#123a6b' },
} as const
const SKIN = ['#e0ac82', '#c68a5c', '#8a5a3a', '#6b4329']

/** Attackers: metres behind the ball, and place across the field from THEIR left (0) to right (1). */
const ATTACK: Array<[number, number]> = [
  [0, -1], [1.6, -1], [4, 0.42], [5, 0.58], [6, 0.34], [7, 0.66], [8, 0.25],
  [8, 0.75], [10, 0.16], [10, 0.84], [12, 0.06], [12, 0.94], [20, 0.5],
]

interface Sprite {
  side: Side
  i: number
  x: number
  y: number
  tx: number
  ty: number
  skin: string
}

const fieldX = (metres: number) => IN_GOAL + metres * PER_METRE
const acrossY = (t: number) => TOP + 6 + t * (BOTTOM - TOP - 12)

/** The attacking side's lane, turned into a height on screen (each side's left is the other's right). */
function laneY(e: MatchEvent, attacking: Side): number {
  const wobble = (((e.seq * 2654435761) >>> 0) / 4294967296 - 0.5) * 0.16
  const charged = e.type === 'PENALTY' // its channel is the DEFENDING side's
  const facing = charged ? e.side : attacking
  const channel = e.decision?.away?.channel ?? e.channel
  const base = channel === 'LEFT' ? 0.2 : channel === 'RIGHT' ? 0.8 : 0.5
  return acrossY((facing === 'QLD' ? base : 1 - base) + wobble)
}

/**
 * One man to beat, frozen while the box decides: where the last man is, in metres ahead of the runner
 * and pixels toward the middle of the field. It shows what the gold line says, so either will do.
 */
const LAST_MAN: Record<AwayChoice, [ahead: number, inside: number]> = {
  BACK: [15, 16],
  PASS: [7, 0],
  CHIP: [5, 3],
  RUSH: [11, 4],
  SIDELINE: [9, 20],
  STALL: [13, 6],
}

const BANNERS: Partial<Record<MatchEvent['type'], string>> = {
  TRY: 'TRY!',
  FIELD_GOAL: 'FIELD GOAL!',
  PENALTY_GOAL: 'TWO POINTS',
  FORTY_TWENTY: '40/20!',
  SIN_BIN: 'SIN BIN',
  SEND_OFF: 'SENT OFF',
  HALF_TIME: 'HALF TIME',
  FULL_TIME: 'FULL TIME',
  GOLDEN_POINT: 'GOLDEN POINT',
  CHALLENGE_WON: 'OVERTURNED!',
  CHALLENGE_LOST: 'CALL STANDS',
  DROP_OUT: 'REPEAT SET',
  RALLY: 'QUEENSLANDER!',
}

/** Plays where the man with the ball is worth naming. */
const CARRIES = new Set<MatchEvent['type']>(['HIT_UP', 'TACKLE', 'MISSED_TACKLE', 'HALF_BREAK', 'LINE_BREAK', 'OFFLOAD'])

interface PitchViewProps {
  event: MatchEvent
  /** Playback speed, so sprites keep up at 4x. */
  speed: number
  venueName: string
  /** How much of the crowd is in blue, 0 to 1. */
  blueCrowd: number
  wet?: boolean
}

export function PitchView({ event, speed, venueName, blueCrowd, wet = false }: PitchViewProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const latest = useRef({ event, speed, changedAt: 0, fromX: W / 2, fromY: 90 })
  const kick = useRef<{ toX: number; toY: number; height: number } | null>(null)
  const ball = useRef({ x: W / 2, y: 90, tx: W / 2, ty: 90 })
  const sprites = useRef<Sprite[]>([])
  const drawNow = useRef<(() => void) | null>(null)

  useEffect(() => {
    latest.current.speed = speed
  }, [speed])

  // New event: work out where the ball and all twenty-six men should be heading.
  useEffect(() => {
    if (sprites.current.length === 0) {
      for (const side of ['QLD', 'NSW'] as Side[]) {
        for (let i = 0; i < 13; i++) {
          const x = side === 'QLD' ? W * 0.3 : W * 0.7
          const y = acrossY((i + 0.5) / 13)
          sprites.current.push({ side, i, x, y, tx: x, ty: y, skin: SKIN[(i * 7 + (side === 'QLD' ? 1 : 0)) % 4] })
        }
      }
    }
    const live = event.live
    latest.current = { ...latest.current, event, changedAt: performance.now(), fromX: ball.current.x, fromY: ball.current.y }
    kick.current = null
    if (live) {
      const restart = event.type === 'KICKOFF' || event.type === 'HALF_TIME' || event.type === 'FULL_TIME' || event.type === 'GOLDEN_POINT'
      const attacking = event.type === 'TRY' ? event.side : live.possession
      const dir = attacking === 'QLD' ? 1 : -1
      const spoken = event.type === 'COLOR' || event.type === 'DECISION' || event.type === 'TACTICS' || event.type === 'RALLY' || event.type === 'INTERCHANGE'
      let bx = restart ? W / 2 : fieldX(live.field)
      const away = event.decision?.away
      let by = restart ? acrossY(0.5) : away ? laneY(event, attacking) : spoken || !event.channel ? ball.current.ty : laneY(event, attacking)
      if (away) bx = fieldX(Math.min(97, Math.max(3, live.field + dir * 6)))
      if (event.type === 'TRY') bx = attacking === 'QLD' ? W - 11 : 11
      const posts = { x: attacking === 'QLD' ? W - IN_GOAL : IN_GOAL, y: acrossY(0.5) }
      if (event.type === 'CONVERSION') bx = posts.x - dir * 22 * PER_METRE
      if (event.type === 'CONVERSION' || event.type === 'PENALTY_GOAL' || event.type === 'PENALTY_GOAL_MISS' || event.type === 'FIELD_GOAL') {
        const good = event.type === 'PENALTY_GOAL' || event.type === 'FIELD_GOAL' || event.reason === 'made'
        kick.current = { toX: posts.x + dir * 12, toY: posts.y + (good ? 0 : 24), height: 34 }
        latest.current.fromX = bx
        latest.current.fromY = by
      } else if (event.type === 'KICK') {
        const reach = Math.min(1, Math.max(0, (live.field + dir * (event.metres ?? 25)) / 100))
        const low = event.kickType === 'GRUBBER'
        kick.current = {
          toX: fieldX(reach * 100),
          toY: event.kickType === 'CROSS_FIELD' ? acrossY(by > acrossY(0.5) ? 0.08 : 0.92) : Math.min(BOTTOM - 8, Math.max(TOP + 8, by + 16)),
          height: low ? 3 : event.kickType === 'BOMB' ? 52 : 28,
        }
        latest.current.fromX = bx
        latest.current.fromY = by
      }
      by = Math.min(BOTTOM - 6, Math.max(TOP + 6, by))
      ball.current.tx = bx
      ball.current.ty = by

      const celebrating = event.type === 'TRY'
      const defenders: Sprite[] = []
      for (const s of sprites.current) {
        if (restart) {
          s.tx = W / 2 + (s.side === 'QLD' ? -1 : 1) * (18 + ((s.i * 13) % 60))
          s.ty = acrossY((s.i + 0.5) / 13)
        } else if (s.side === attacking) {
          const [back, across] = ATTACK[s.i]
          if (celebrating && s.i < 9) {
            const angle = (s.i / 9) * Math.PI * 2
            s.tx = bx + Math.cos(angle) * 8
            s.ty = by + Math.sin(angle) * 8
          } else {
            s.tx = bx - dir * back * PER_METRE
            s.ty = across < 0 ? by + (s.i === 1 ? 3 : 0) : acrossY(attacking === 'QLD' ? across : 1 - across)
          }
        } else {
          defenders.push(s)
          if (s.i === 12) {
            s.tx = bx + dir * 26 * PER_METRE
            s.ty = acrossY(0.5) * 0.6 + by * 0.4
          } else {
            s.tx = bx + dir * (celebrating ? -4 : 6) * PER_METRE
            s.ty = acrossY((s.i + 0.5) / 12)
          }
        }
        s.tx = Math.min(W - 5, Math.max(5, s.tx))
      }
      // The nearest two defenders make the tackle (nearest three on a one-out hit-up).
      if (!celebrating && !restart && !kick.current) {
        defenders.sort((p, q) => Math.abs(p.ty - by) - Math.abs(q.ty - by))
        const tacklers = event.type === 'LINE_BREAK' ? 0 : event.type === 'HIT_UP' ? 3 : 2
        for (let k = 0; k < tacklers; k++) {
          defenders[k].tx = bx + dir * 4
          defenders[k].ty = by + (k - 1) * 4
        }
        if (event.type === 'LINE_BREAK') for (const d of defenders) if (d.i !== 12) d.tx = bx - dir * 14
      }
      if (away) {
        const on = event.decision!.on as AwayChoice
        const inside = by > acrossY(0.5) ? -1 : 1
        const [ahead, across] = LAST_MAN[on]
        defenders.sort((p, q) => Math.abs(p.ty - by) - Math.abs(q.ty - by))
        for (const [k, d] of defenders.entries()) {
          if (d.i === 12) {
            d.tx = Math.min(W - 5, Math.max(5, bx + dir * ahead * PER_METRE))
            d.ty = by + inside * across
          } else {
            // Beaten, and turning. The nearest couple are hot on his heels when the cover is the clue.
            d.tx = bx - dir * (on === 'STALL' && k < 3 ? 8 : 18 + (d.i % 3) * 5)
          }
        }
        for (const s of sprites.current) {
          if (s.side !== attacking || s.i === 0) continue
          const mate = on === 'PASS' && s.i <= 2
          s.tx = bx - dir * (mate ? 3 * s.i : 16 + s.i * 3)
          if (mate) s.ty = by + inside * 13 * s.i
          s.tx = Math.min(W - 5, Math.max(5, s.tx))
        }
      }
    }
    drawNow.current?.()
  }, [event])

  // The render loop.
  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    ctx.imageSmoothingEnabled = false
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const pitch = paintGround(wet)
    let raf = 0
    let last = performance.now()

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      const { event: e, speed: sp, changedAt, fromX, fromY } = latest.current
      const age = (now - changedAt) / 1000
      const chase = still ? 1 : 1 - Math.exp(-dt * (5 + sp * 3))

      ctx.drawImage(pitch, 0, 0)
      const roar = e.type === 'TRY' || e.type === 'FULL_TIME' || e.type === 'FIELD_GOAL' || e.type === 'RALLY' ? 1 : e.type === 'LINE_BREAK' ? 0.5 : 0
      paintCrowd(ctx, now, still ? 0 : roar, e.side, blueCrowd)

      const b = ball.current
      b.x += (b.tx - b.x) * chase
      b.y += (b.ty - b.y) * chase
      let lift = 0
      if (kick.current) {
        const t = still ? 1 : Math.min(1, (age * sp) / 0.95)
        b.x = fromX + (kick.current.toX - fromX) * t
        b.y = fromY + (kick.current.toY - fromY) * t
        lift = Math.sin(Math.PI * t) * kick.current.height
        if (t < 1) {
          b.tx = kick.current.toX
          b.ty = kick.current.toY
        }
      }

      const men = [...sprites.current].sort((p, q) => p.y - q.y)
      for (const s of men) {
        const dx = s.tx - s.x
        const dy = s.ty - s.y
        s.x += dx * chase
        s.y += dy * chase
        const running = !still && Math.abs(dx) + Math.abs(dy) > 1.5
        const jump = e.type === 'TRY' && s.side === e.side && !still ? Math.abs(Math.sin(now / 110 + s.i)) * 4 : 0
        paintMan(ctx, s, running ? Math.floor(now / 90 + s.i) % 2 : -1, jump, wet ? e.minute / 80 : 0)
      }

      if (!still) paintDust(ctx, e, age * sp, b.x, b.y, wet)

      // Ball, with a shadow so a bomb reads as height, not distance.
      ctx.fillStyle = 'rgba(0,0,0,0.35)'
      ctx.fillRect(Math.round(b.x) - 1, Math.round(b.y) + 3, 4, 1)
      ctx.fillStyle = '#fff6dc'
      ctx.fillRect(Math.round(b.x) - 1, Math.round(b.y - lift), 4, 3)
      ctx.fillStyle = '#a63a26'
      ctx.fillRect(Math.round(b.x) + 1, Math.round(b.y - lift), 1, 3)

      if (wet) paintRain(ctx, W, H, still ? 0 : now)

      const banner = e.type === 'FIELD_GOAL' && e.reason === 'two' ? 'TWO-POINTER!' : BANNERS[e.type]
      const away = e.decision?.away
      const lastMan = away && sprites.current.find((s) => s.i === 12 && s.side !== away.side)
      if (away && lastMan) {
        paintRing(ctx, b.x, b.y, still ? 0 : now)
        paintName(ctx, away.runner, away.side, b.x, b.y, 'above')
        paintName(ctx, away.last, lastMan.side, lastMan.x, lastMan.y, 'below')
      }
      if (banner) paintBanner(ctx, banner, e, still ? 1 : Math.min(1, age * 6))
      else if (CARRIES.has(e.type) && e.attacker) paintName(ctx, e.attacker.name, e.side, b.x, b.y)
      if (e.type === 'TRY' && e.side === 'QLD' && !still) paintStreamers(ctx, age)
      if (!still) raf = requestAnimationFrame(frame)
    }
    drawNow.current = still ? () => frame(performance.now()) : null
    raf = requestAnimationFrame(frame)
    return () => {
      cancelAnimationFrame(raf)
      drawNow.current = null
    }
  }, [blueCrowd, wet])

  return (
    <div className="pitch">
      <canvas ref={canvasRef} width={W} height={H} className="pitch-canvas" role="img" aria-label="Pitch view of the match. The commentary carries every play in words." />
      <div className="pitch-ends" aria-hidden="true">
        <span className="pitch-qld">QLD ▶</span>
        <span className="pitch-venue">{venueName}</span>
        <span className="pitch-nsw">◀ NSW</span>
      </div>
    </div>
  )
}

function paintGround(wet: boolean): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const g = c.getContext('2d')!
  g.fillStyle = '#14060c'
  g.fillRect(0, 0, W, H)
  for (let m = 0; m < 10; m++) {
    g.fillStyle = wet ? (m % 2 ? '#276433' : '#225a2e') : m % 2 ? '#2f7a3a' : '#2a6e35'
    g.fillRect(fieldX(m * 10), TOP, 10 * PER_METRE, BOTTOM - TOP)
  }
  if (wet) {
    // Up the middle has been a bog since the under-19s.
    for (let i = 0; i < 90; i++) {
      const y = acrossY(0.5) + (((i * 53) % 41) - 20) * (0.6 + (i % 3) * 0.4)
      g.fillStyle = i % 4 ? 'rgba(92,70,40,0.4)' : 'rgba(170,196,214,0.28)'
      g.fillRect(Math.round(fieldX(((i * 37) % 96) + 2)), Math.round(y), 3 + (i % 5), 1 + (i % 2))
    }
  }
  g.fillStyle = '#7a1734'
  g.fillRect(0, TOP, IN_GOAL, BOTTOM - TOP)
  g.fillStyle = '#1d5a9c'
  g.fillRect(W - IN_GOAL, TOP, IN_GOAL, BOTTOM - TOP)
  g.fillStyle = 'rgba(255,255,255,0.32)'
  for (let m = 10; m < 100; m += 10) g.fillRect(Math.round(fieldX(m)), TOP, 1, BOTTOM - TOP)
  g.fillStyle = 'rgba(255,255,255,0.85)'
  for (const m of [0, 50, 100]) g.fillRect(Math.round(fieldX(m)), TOP, 1, BOTTOM - TOP)
  g.fillRect(0, TOP, W, 1)
  g.fillRect(0, BOTTOM, W, 1)
  g.fillStyle = 'rgba(255,255,255,0.55)'
  g.font = '10px VT323, monospace'
  g.textAlign = 'center'
  for (let m = 10; m < 100; m += 10) g.fillText(String(m <= 50 ? m : 100 - m), fieldX(m), BOTTOM - 3)
  // Posts at both ends.
  g.fillStyle = '#f7f3e8'
  for (const x of [IN_GOAL, W - IN_GOAL]) {
    const y = Math.round(acrossY(0.5))
    g.fillRect(x - 1, y - 9, 2, 3)
    g.fillRect(x - 1, y + 7, 2, 3)
    g.fillRect(x, y - 9, 1, 18)
  }
  return c
}

function paintCrowd(ctx: CanvasRenderingContext2D, now: number, roar: number, side: Side, blueCrowd: number): void {
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 80; col++) {
      const id = (row * 97 + col * 57) % 11
      const blue = ((col * 31 + row * 17) % 20) / 20 < blueCrowd
      const mine = blue ? side === 'NSW' : side === 'QLD'
      const hop = roar > 0 && mine ? Math.round(Math.abs(Math.sin(now / 95 + id)) * 2 * roar) : 0
      ctx.fillStyle = blue ? (id % 2 ? '#3f7fc0' : '#8ec3ee') : id % 4 === 0 ? '#f4c430' : id % 3 === 0 ? '#e9d8c4' : '#8d1839'
      ctx.fillRect(col * 4 + (row % 2), 3 + row * 4 - hop, 3, 3)
    }
  }
}

/** `mud` runs 0 to 1. The forwards wear it first; the wingers might get home clean. */
function paintMan(ctx: CanvasRenderingContext2D, s: Sprite, step: number, jump: number, mud: number): void {
  const c = COLORS[s.side]
  const x = Math.round(s.x) - 2
  const y = Math.round(s.y - jump) - 5
  ctx.fillStyle = 'rgba(0,0,0,0.3)'
  ctx.fillRect(x, Math.round(s.y) + 4, 5, 1)
  ctx.fillStyle = s.skin
  ctx.fillRect(x + 1, y, 3, 2)
  ctx.fillStyle = c.shirt
  ctx.fillRect(x, y + 2, 5, 3)
  ctx.fillStyle = c.trim
  ctx.fillRect(x, y + 3, 5, 1)
  ctx.fillStyle = c.shorts
  ctx.fillRect(x + 1, y + 5, 3, 2)
  ctx.fillStyle = '#6b5130'
  if (mud > 0.15 + (s.i % 5) * 0.1) ctx.fillRect(x + 1, y + 6, 3, 1)
  if (mud > 0.4 + (s.i % 4) * 0.12) ctx.fillRect(x + (s.i % 2) * 2, y + 4, 3, 1)
  if (mud > 0.7 + (s.i % 3) * 0.1) ctx.fillRect(x + 1 + (s.i % 3), y + 2, 1, 2)
  ctx.fillStyle = s.skin
  if (step !== 0) ctx.fillRect(x + 1, y + 7, 1, 2)
  if (step !== 1) ctx.fillRect(x + 3, y + 7, 1, 2)
}

/** The man everyone in the ground is looking at. */
function paintRing(ctx: CanvasRenderingContext2D, bx: number, by: number, now: number): void {
  const r = 9 + Math.round(Math.sin(now / 160) * 1.5)
  ctx.fillStyle = '#f4c430'
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2
    ctx.fillRect(Math.round(bx + Math.cos(a) * r), Math.round(by + 2 + Math.sin(a) * r * 0.6), 2, 1)
  }
}

/** Who's got it. Two men close together get one name above and one below, so both can be read. */
function paintName(ctx: CanvasRenderingContext2D, name: string, side: Side, bx: number, by: number, place?: 'above' | 'below'): void {
  const text = name.split(/\s+/).at(-1) ?? name
  ctx.font = '12px VT323, monospace'
  ctx.textAlign = 'center'
  const half = ctx.measureText(text).width / 2 + 2
  const x = Math.round(Math.min(W - half, Math.max(half, bx)))
  const below = place ? place === 'below' : Math.round(by) < TOP + 22
  const y = below ? Math.min(BOTTOM - 2, Math.round(by) + 20) : Math.round(by) - 9
  ctx.fillStyle = 'rgba(18,3,8,0.72)'
  ctx.fillRect(Math.round(x - half), y - 9, Math.round(half * 2), 11)
  ctx.fillStyle = side === 'QLD' ? '#f4c430' : '#bfe0fb'
  ctx.fillText(text, x, y)
}

/** Turf coming up as the tackle goes in, or a sheet of water. Gone in a blink. */
function paintDust(ctx: CanvasRenderingContext2D, e: MatchEvent, age: number, bx: number, by: number, wet: boolean): void {
  if ((e.type !== 'HIT_UP' && e.type !== 'TACKLE') || age < 0.18 || age > 0.5) return
  const t = (age - 0.18) / 0.32
  ctx.fillStyle = `rgba(${wet ? '200,222,238' : '233,216,196'},${0.7 * (1 - t)})`
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + e.seq
    ctx.fillRect(Math.round(bx + Math.cos(a) * (3 + t * 8)), Math.round(by + 3 + Math.sin(a) * (2 + t * 4)), 2, 2)
  }
}

/** Maroon and gold off the top deck when Queensland score. */
function paintStreamers(ctx: CanvasRenderingContext2D, age: number): void {
  for (let i = 0; i < 46; i++) {
    const y = -10 - ((i * 37) % 60) + age * (52 + ((i * 13) % 40))
    if (y < 0 || y > H) continue
    ctx.fillStyle = i % 3 === 0 ? '#ffffff' : i % 2 ? '#f4c430' : '#c22a56'
    ctx.fillRect(Math.round(((i * 61) % W) + Math.sin(age * 5 + i) * 4), Math.round(y), 2, 3)
  }
}

function paintBanner(ctx: CanvasRenderingContext2D, text: string, e: MatchEvent, t: number): void {
  const neutral = e.type === 'HALF_TIME' || e.type === 'FULL_TIME' || e.type === 'GOLDEN_POINT'
  const h = Math.round(34 * t)
  const y = 88
  ctx.fillStyle = neutral ? 'rgba(18,3,8,0.86)' : e.side === 'QLD' ? 'rgba(106,15,43,0.9)' : 'rgba(15,58,107,0.9)'
  ctx.fillRect(0, y - h / 2, W, h)
  ctx.fillStyle = neutral || e.side === 'QLD' ? '#f4c430' : '#bfe0fb'
  ctx.fillRect(0, y - h / 2, W, 2)
  ctx.fillRect(0, y + h / 2 - 2, W, 2)
  if (t < 0.6) return
  ctx.textAlign = 'center'
  ctx.font = '30px VT323, monospace'
  ctx.fillText(text, W / 2, y + (e.type === 'TRY' && e.attacker ? 3 : 9))
  if (e.type === 'TRY' && e.attacker) {
    ctx.font = '13px VT323, monospace'
    ctx.fillStyle = '#ffffff'
    ctx.fillText(e.attacker.name, W / 2, y + 13)
  }
}

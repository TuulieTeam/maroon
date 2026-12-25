import type { Ctx } from './cut'
import { TAU, lerp, poly, rnd, still } from './cut'
import { GRASS, INK, PRINT } from './ink'
import { onPage, patch } from './layout'
import type { Layout } from './layout'
import { ballShape } from './men'

/** The grass itself: mown ten metres at a time, each strip its own piece of paper. Painted once, then reused. */
export function paintTurf(c: Ctx, l: Layout, wet: boolean): void {
  const grass = wet ? GRASS.wet : GRASS.dry
  const at = (x: number, z: number) => onPage(l, x, z)
  c.fillStyle = grass.turf
  c.fillRect(l.fx, l.fy, l.fw, l.fh)
  c.fillStyle = grass.strip
  for (let i = 0; i < 10; i += 2) {
    const slip = (rnd(i) - 0.5) * 0.7
    poly(c, ...at(-50 + i * 10, -34), ...at(-40 + i * 10, -34), ...at(-40 + i * 10 + slip, 34), ...at(-50 + i * 10 + slip, 34))
    c.fill()
  }
  // In-goals: a row of cut blades, Maroon at one end and Blue at the other.
  for (const s of [-1, 1]) {
    c.fillStyle = grass.goal
    c.fillRect(...patch(l, s * 50, -34, s * 58, 34))
    c.fillStyle = s < 0 ? 'rgba(125,26,51,.42)' : 'rgba(150,205,228,.26)'
    for (let z = -34; z < 34; z += 4) {
      poly(c, ...at(s * 58, z), ...at(s * 58, z + 4), ...at(s * 51.4, z + 2 + (rnd(z) - 0.5) * 1.6))
      c.fill()
    }
  }
  if (!wet) return
  c.fillStyle = 'rgba(28,62,85,.34)'
  for (let i = 0; i < 16; i++) {
    const [x, y] = at((rnd(i) - 0.5) * 96, (rnd(i + 40) - 0.5) * 60)
    c.beginPath()
    c.ellipse(x, y, l.s * (2 + rnd(i + 80) * 4), l.s * (0.8 + rnd(i + 90) * 1.2), 0, 0, TAU)
    c.fill()
  }
}

/** Paint on the grass: a line every ten, dashes across, and a heavy one to score over. */
export function paintLines(c: Ctx, l: Layout): void {
  const lw = Math.max(1.2, l.s * 0.17)
  const across = (x: number, q: number) => {
    const [a, b] = onPage(l, x, -34)
    const [d, e] = onPage(l, x, 34)
    if (l.up) c.fillRect(a, b - q / 2, d - a, q)
    else c.fillRect(a - q / 2, b, q, e - b)
  }
  c.fillStyle = INK.paper
  for (let x = -40; x <= 40; x += 10) {
    c.globalAlpha = x === 0 ? 0.95 : 0.62
    across(x, x === 0 ? lw * 1.7 : lw)
  }
  c.globalAlpha = 0.62
  for (const z of [-24, -14, 14, 24]) {
    for (let x = -40; x < 50; x += 10) {
      const [a, b] = onPage(l, x - 1, z)
      const [d, e] = onPage(l, x + 1, z)
      if (l.up) c.fillRect(a - lw / 2, e, lw, b - e)
      else c.fillRect(a, b - lw / 2, d - a, lw)
    }
  }
  c.globalAlpha = 1
  for (const x of [-50, 50]) across(x, lw * 2.3)
  c.strokeStyle = INK.paper
  c.lineWidth = lw * 2
  c.strokeRect(l.fx + lw, l.fy + lw, l.fw - lw * 2, l.fh - lw * 2)
}

export function paintCorners(c: Ctx, l: Layout): void {
  for (const x of [-50, 50]) {
    for (const z of [-34, 34]) {
      const [a, b] = onPage(l, x, z)
      const h = l.s * 1.9
      c.fillStyle = INK.paper
      c.fillRect(a - 1, b - h, 2, h)
      c.fillStyle = INK.sun
      poly(c, a + 1, b - h, a + h * 0.62, b - h * 0.78, a + 1, b - h * 0.52)
      c.fill()
    }
  }
}

interface Posts {
  /** Half the gap, the width of an upright, how high the bar is and how long the uprights are, in pixels. */
  half?: number
  thick?: number
  bar?: number
  long?: number
}

/** Goalposts, laid flat so you can see what's between them. `dir` is 1 for the end Queensland run at. */
export function paintPosts(c: Ctx, l: Layout, dir: number, o: Posts = {}): void {
  const [bx, by] = onPage(l, dir * 50, 0)
  const out = l.up ? [0, -dir] : [dir, 0]
  const along = l.up ? [1, 0] : [0, 1]
  const half = o.half ?? 2.75 * l.s
  const thick = o.thick ?? Math.max(2, 0.5 * l.s)
  const bar = o.bar ?? 3 * l.s
  const long = o.long ?? 9.4 * l.s
  const at = (a: number, b: number): [number, number] => [bx + along[0] * a + out[0] * b, by + along[1] * a + out[1] * b]
  const slab = (a0: number, b0: number, a1: number, b1: number) => {
    poly(c, ...at(a0, b0), ...at(a1, b0), ...at(a1, b1), ...at(a0, b1))
    c.fill()
  }
  c.fillStyle = INK.paper
  slab(-half - thick, 0, -half, long)
  slab(half, 0, half + thick, long * 0.985)
  slab(-half, bar, half, bar + thick * (o.half ? 0.5 : 1))
  c.fillStyle = dir > 0 ? INK.navy : INK.maroon
  // For a kick the pads are exactly the paint: strike one of them and it's the bounce of the ball.
  const pad = o.half ? 0 : thick * 0.5
  slab(-half - thick - pad, 0, -half + pad, bar * 0.62)
  slab(half - pad, 0, half + thick + pad, bar * 0.62)
}

/** The touch judges: two flags up, or nothing doing. */
export function paintFlags(c: Ctx, l: Layout, dir: number, apart: number, good: boolean, t: number): void {
  const up = Math.min(1, Math.max(0, t * 5))
  const h = l.man * 0.9
  for (const s of [-1, 1]) {
    const [x, y] = onPage(l, dir * 55.5, s * apart)
    c.save()
    c.translate(x, y)
    c.fillStyle = INK.paper
    c.beginPath()
    c.arc(0, -h * 0.62, h * 0.11, 0, TAU)
    c.fill()
    poly(c, -h * 0.16, -h * 0.5, h * 0.16, -h * 0.5, h * 0.1, 0, -h * 0.1, 0)
    c.fill()
    c.translate(0, -h * 0.45)
    c.rotate(good ? lerp(2.4 * s, 0.12 * s, up) : 2.5 * s)
    c.fillRect(-1.2, -h * 0.95, 2.4, h * 0.95)
    c.fillStyle = INK.sun
    poly(c, 0, -h * 0.95, s * h * 0.5, -h * 0.78, 0, -h * 0.58)
    c.fill()
    c.restore()
  }
}

/** The clock: a paper moon with the minute on it. */
export function paintMoon(c: Ctx, x: number, y: number, r: number, minute: number): void {
  const disc = (dx: number, dy: number, q: number) => {
    c.beginPath()
    c.arc(x + dx * r, y + dy * r, q, 0, TAU)
    c.fill()
  }
  c.fillStyle = INK.deep
  disc(0, 0, r + 4)
  c.fillStyle = INK.paper
  disc(0, 0, r)
  c.fillStyle = '#E3D0A4'
  for (const [a, b, q] of [[-0.52, -0.5, 0.2], [0.55, 0.5, 0.24], [0.5, -0.62, 0.12], [-0.35, 0.68, 0.13]]) disc(a, b, q * r)
  c.fillStyle = INK.ink
  c.font = `900 ${r * 1.02}px ${PRINT}`
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillText(String(minute), x, y + r * 0.06)
}

/** The shield. One you haven't won yet is a hole in the paper the same shape. */
export function paintShield(c: Ctx, x: number, y: number, k: number, won = true): void {
  const shape = (q: number) => {
    c.beginPath()
    c.moveTo(-74 * q, -92 * q)
    c.lineTo(-20 * q, -80 * q)
    c.lineTo(0, -96 * q)
    c.lineTo(20 * q, -80 * q)
    c.lineTo(76 * q, -92 * q)
    c.quadraticCurveTo(84 * q, 30 * q, 0, 104 * q)
    c.quadraticCurveTo(-84 * q, 30 * q, -74 * q, -92 * q)
    c.closePath()
  }
  c.save()
  c.translate(x, y)
  c.scale(k, k)
  if (!won) {
    c.fillStyle = INK.hole
    shape(1)
    c.fill()
    c.restore()
    return
  }
  c.fillStyle = INK.ink
  shape(1.1)
  c.fill()
  c.fillStyle = INK.paper
  shape(1)
  c.fill()
  c.save()
  shape(0.86)
  c.clip()
  c.fillStyle = INK.maroon
  c.fillRect(-90, -110, 90, 230)
  c.fillStyle = INK.blue
  c.fillRect(0, -110, 90, 230)
  c.fillStyle = INK.sun
  poly(c, -90, -28, 90, -40, 90, 16, -90, 20)
  c.fill()
  c.restore()
  c.fillStyle = INK.ink
  for (const i of [0, 1, 2]) c.fillRect(-26 + i * 21, -30, 11, 42)
  c.restore()
}

export function paintRain(c: Ctx, w: number, h: number, t: number): void {
  c.strokeStyle = 'rgba(207,230,238,.42)'
  c.lineWidth = 1.6
  c.beginPath()
  const drops = Math.round((w * h) / 9000)
  for (let i = 0; i < drops; i++) {
    const x = rnd(i) * (w + 80)
    const y = ((rnd(i + 300) * h + t * (620 + rnd(i + 9) * 200)) % (h + 40)) - 20
    const long = 9 + rnd(i + 70) * 10
    c.moveTo(x - y * 0.16, y)
    c.lineTo(x - y * 0.16 - long * 0.16, y + long)
  }
  c.stroke()
}

/** Words on a slip of paper. */
export function paintSlip(c: Ctx, text: string, x: number, y: number, { fill = INK.paper, ink = INK.ink, size = 15 } = {}): void {
  c.font = `800 ${size}px ${PRINT}`
  const w = c.measureText(text).width + size * 0.95
  const h = size * 1.5
  c.fillStyle = fill
  poly(c, x - w / 2, y - h / 2 + 1.5, x + w / 2 - 1, y - h / 2 - 1, x + w / 2 + 1, y + h / 2 - 1, x - w / 2 + 2, y + h / 2 + 1)
  c.fill()
  c.fillStyle = ink
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillText(text, x, y + size * 0.04)
}

/** One word, as big as the space allows. */
export function fitText(c: Ctx, s: string, x: number, y: number, w: number, h: number): void {
  c.font = `900 100px ${PRINT}`
  const k = Math.min(h / 74, w / c.measureText(s).width)
  c.font = `900 ${100 * k}px ${PRINT}`
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillText(s, x, y)
}

/** Whatever's living on the in-goal nobody is using. Suncorp and Sydney have a bin chicken. The MCG has seagulls. */
export class Visitor {
  private z = 12
  private to = 12
  private home = -1
  private up = 0
  private way = 1
  private readonly gulls: boolean

  constructor(gulls: boolean) {
    this.gulls = gulls
  }

  draw(c: Ctx, l: Layout, ballX: number, dt: number, t: number, shoo: boolean): void {
    const near = shoo || ballX * this.home > 12
    if (near) this.up = Math.min(1, this.up + dt * 0.9)
    if (this.up >= 1) {
      if (shoo || Math.abs(ballX) < 14) return
      this.home = ballX > 0 ? -1 : 1
      this.up = 0
      this.z = this.to = -26 + 52 * rnd(Math.floor(t))
    }
    if (!near && this.up === 0) {
      if (Math.abs(this.to - this.z) < 0.3) {
        if (rnd(Math.floor(t * 0.5)) > 0.8) this.to = Math.min(29, Math.max(-29, this.z + (rnd(Math.floor(t)) - 0.5) * 22))
      } else {
        this.way = Math.sign(this.to - this.z)
        this.z += this.way * dt * 1.5
      }
    }
    const going = Math.abs(this.to - this.z) >= 0.3
    const birds = this.gulls ? 5 : 1
    for (let i = 0; i < birds; i++) {
      const [x, y] = onPage(l, this.home * (birds > 1 ? 53.4 + rnd(i) * 3.4 : 55), this.z + (birds > 1 ? (i - 2) * 2.6 + rnd(i + 5) : 0))
      const k = l.man / 46
      c.save()
      c.translate(x + this.up * (60 + i * 14) * this.way, y - this.up * l.fh * (0.5 + i * 0.05))
      c.scale((l.up ? this.way : 1) * k, k)
      c.globalAlpha = 1 - Math.max(0, this.up - 0.8) * 5
      if (this.gulls) this.gull(c, t + i * 1.7, going)
      else this.ibis(c, t, going)
      c.restore()
    }
  }

  private legs(c: Ctx, step: number, high: number): void {
    c.fillStyle = 'rgba(43,20,32,.24)'
    c.beginPath()
    c.ellipse(0, 0, high, 3, 0, 0, TAU)
    c.fill()
    c.strokeStyle = this.gulls ? INK.rose : INK.ink
    c.lineWidth = 1.7
    c.beginPath()
    c.moveTo(-2, -high)
    c.lineTo(-2 + step, 0)
    c.moveTo(2, -high)
    c.lineTo(2 - step, 0)
    c.stroke()
  }

  /** On its own, wherever the page has put it. */
  ibis(c: Ctx, t: number, going: boolean): void {
    const fly = this.up
    const peck = !going && !fly && Math.sin(t * 1.3) > 0.86 ? 0.7 : 0
    if (!fly) this.legs(c, going ? Math.sin(t * 9) * 4 : 0, 11)
    c.fillStyle = INK.ink
    poly(c, -9, -15, -20, -12, -17, -19)
    c.fill()
    c.fillStyle = INK.paper
    c.beginPath()
    c.moveTo(-14, -17)
    c.quadraticCurveTo(0, -29, 12, -20)
    c.quadraticCurveTo(6, -6, -14, -17)
    c.fill()
    if (fly) {
      poly(c, -7, -19, 6, -20, -5, -26 - Math.sin(t * 22) * 15)
      c.fill()
    }
    c.translate(9, -20)
    c.rotate(peck)
    c.strokeStyle = INK.ink
    c.lineWidth = 3
    c.beginPath()
    c.moveTo(0, 1)
    c.quadraticCurveTo(5, -4, 5, -11)
    c.stroke()
    c.fillStyle = INK.ink
    c.beginPath()
    c.arc(6, -12, 3.3, 0, TAU)
    c.fill()
    c.lineWidth = 1.9
    c.beginPath()
    c.moveTo(7, -12)
    c.quadraticCurveTo(17, -12, 18, -2)
    c.stroke()
  }

  private gull(c: Ctx, t: number, going: boolean): void {
    const fly = this.up
    if (!fly) this.legs(c, going ? Math.sin(t * 12) * 2.5 : 0, 5)
    c.fillStyle = INK.paper
    c.beginPath()
    c.moveTo(-10, -8)
    c.quadraticCurveTo(0, -16, 9, -10)
    c.quadraticCurveTo(4, -2, -10, -8)
    c.fill()
    c.beginPath()
    c.arc(9, -13, 3.6, 0, TAU)
    c.fill()
    c.fillStyle = INK.blue2
    if (fly) poly(c, -4, -11, 4, -12, -3, -17 - Math.sin(t * 24) * 11)
    else poly(c, -11, -9, 4, -12, 2, -6)
    c.fill()
    c.fillStyle = INK.rose
    poly(c, 12, -14, 17, -12.4, 12, -11.4)
    c.fill()
  }
}

/** A ball in the air throws a shadow where it really is. The gap between the two is the height. */
export function paintBall(c: Ctx, x: number, y: number, lift: number, r: number, rot: number): void {
  c.fillStyle = 'rgba(43,20,32,.45)'
  c.beginPath()
  c.ellipse(x, y, r * 1.1, r * 0.5, 0, 0, TAU)
  c.fill()
  ballShape(c, x, y - lift, r, still() ? -0.4 : rot)
}

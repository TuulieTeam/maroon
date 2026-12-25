/** The scissors: small shapes and sums everything else on the poster is cut with. */
export type Ctx = CanvasRenderingContext2D

export const TAU = Math.PI * 2
export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t

/** The same wobble every time for the same number, so nothing shimmers between frames. */
export function rnd(n: number): number {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return v - Math.floor(v)
}

const calm = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null
/** Has this player asked for less movement? */
export const still = () => calm?.matches ?? false

/** Trace a cut shape: x, y, x, y. Fill or stroke it yourself. */
export function poly(c: Ctx, ...p: number[]): void {
  c.beginPath()
  for (let i = 0; i < p.length; i += 2) {
    if (i) c.lineTo(p[i], p[i + 1])
    else c.moveTo(p[i], p[i + 1])
  }
  c.closePath()
}

/** An arm, a leg, a body: a strip from here to there, `w0` half wide at one end and `w1` at the other. */
export function limb(c: Ctx, x0: number, y0: number, x1: number, y1: number, w0: number, w1: number): void {
  const a = Math.atan2(y1 - y0, x1 - x0) + Math.PI / 2
  const u = Math.cos(a)
  const v = Math.sin(a)
  poly(c, x0 + u * w0, y0 + v * w0, x1 + u * w1, y1 + v * w1, x1 - u * w1, y1 - v * w1, x0 - u * w0, y0 - v * w0)
  c.fill()
}

export const canvas2d = (c: HTMLCanvasElement): Ctx => {
  const g = c.getContext('2d')
  if (!g) throw new Error('no 2d canvas')
  return g
}
export const spare = () => canvas2d(document.createElement('canvas'))

/** The tooth of the paper: a tile of flecks, light and dark. */
export function makeGrain(): HTMLCanvasElement {
  const g = spare()
  g.canvas.width = g.canvas.height = 256
  for (let i = 0; i < 1500; i++) {
    g.fillStyle = rnd(i) > 0.5 ? 'rgba(255,240,205,.10)' : 'rgba(40,14,28,.10)'
    const r = rnd(i + 9e3) * 1.5 + 0.4
    g.fillRect(rnd(i + 1e3) * 256, rnd(i + 5e3) * 256, r, r)
  }
  return g.canvas
}

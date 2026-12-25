import type { Ctx } from './cut'
import { TAU, rnd, still } from './cut'
import { FACES, INK } from './ink'

const SHIRTS = [INK.maroon, '#A22C47', INK.rose, '#8E2039', INK.maroon, '#E3A05A', '#A22C47', INK.paper]
const BLUES = [INK.blue, INK.blue2, INK.navy, '#CFE6EE']
const HAIR = ['#2B1420', '#5A2A1C', '#2B1420', '#B5703A', '#D9C7A6', '#2B1420', '#8A4526']

/** Somebody across the ground: a shirt, a face, maybe a hat. */
export interface Fan {
  x: number
  y: number
  r: number
  blue: boolean
  shirt: string
  face: string
  hat: number
  ph: number
  /** How little it takes to get them up. */
  keen: number
}

/** Somebody right in front of you, seen from behind. */
export interface Head {
  x: number
  y: number
  r: number
  kind: number
  blue: boolean
  ph: number
  skin: string
  hair: string
}

/** Ticket number `n`, and always the same person. */
export const aFan = (n: number, x: number, y: number, r: number, blue: boolean): Fan => ({
  x, y, r, blue,
  shirt: blue ? BLUES[(n * 7) % 4] : SHIRTS[Math.floor(rnd(n + 77) * SHIRTS.length)],
  face: FACES[Math.floor(rnd(n + 31) * 5)], hat: rnd(n + 13), ph: rnd(n + 5) * TAU, keen: rnd(n + 21),
})
export const aHead = (i: number, x: number, floor: number, r: number, blue: boolean): Head => ({
  x, y: floor - r * (0.62 + rnd(i + 50) * 0.42), r: r * (0.86 + rnd(i + 8) * 0.26), kind: i % 7, blue,
  ph: rnd(i + 4) * TAU, skin: FACES[(i * 3 + 1) % 5], hair: HAIR[(i * 5 + 2) % 7],
})

export function fan(c: Ctx, p: Fan, lift: number, t: number): void {
  const up = lift > p.keen * 0.92 + 0.04,
    bob = still() ? (up ? 3 : 0) : up ? Math.abs(Math.sin(t * (5 + p.keen * 2.4) + p.ph)) * p.r * 0.8 : Math.sin(t * 0.8 + p.ph) * 0.5
  const y = p.y - bob,
    r = p.r
  c.fillStyle = p.shirt
  if (up) {
    c.beginPath()
    c.moveTo(p.x - r * 0.8, y + r * 0.7)
    c.lineTo(p.x - r * 1.05, y - r * 0.9)
    c.lineTo(p.x - r * 0.7, y - r * 0.95)
    c.lineTo(p.x - r * 0.25, y + r * 0.3)
    c.lineTo(p.x + r * 0.25, y + r * 0.3)
    c.lineTo(p.x + r * 0.7, y - r * 0.95)
    c.lineTo(p.x + r * 1.05, y - r * 0.9)
    c.lineTo(p.x + r * 0.8, y + r * 0.7)
    c.fill()
  }
  c.beginPath()
  c.arc(p.x, y + r * 1.15, r, Math.PI, 0)
  c.lineTo(p.x + r, y + r * 1.7)
  c.lineTo(p.x - r, y + r * 1.7)
  c.fill()
  c.fillStyle = p.face
  c.beginPath()
  c.arc(p.x, y - r * 0.1, r * 0.5, 0, TAU)
  c.fill()
  if (p.hat > 0.62) {
    c.fillStyle = p.blue ? INK.navy : p.hat > 0.85 ? INK.sun : INK.hole
    c.beginPath()
    c.arc(p.x, y - r * 0.16, r * 0.54, Math.PI, 0)
    c.fill()
  }
}
export function head(c: Ctx, h: Head, floor: number, t: number, lift: number, blueLift: number): void {
  const mood = h.blue ? blueLift : lift,
    hop = still() ? 0 : mood > 0.5 ? Math.abs(Math.sin(t * 6 + h.ph)) * h.r * 0.8 : Math.sin(t * 0.7 + h.ph) * 0.8,
    sag = mood < 0.03 ? h.r * 0.35 : 0
  const x = h.x,
    y = h.y - hop + sag,
    r = h.r,
    col = h.blue ? INK.blue : h.kind % 2 ? '#6B1329' : INK.maroon
  if (mood > 0.5) {
    c.strokeStyle = col
    c.lineWidth = r * 0.52
    c.lineCap = 'butt'
    c.beginPath()
    c.moveTo(x - r * 0.9, y + r * 1.3)
    c.lineTo(x - r * 1.25, y - r * 1.5)
    c.moveTo(x + r * 0.9, y + r * 1.3)
    c.lineTo(x + r * 1.2, y - r * 1.4)
    c.stroke()
    c.fillStyle = h.skin
    c.beginPath()
    c.arc(x - r * 1.27, y - r * 1.65, r * 0.3, 0, TAU)
    c.arc(x + r * 1.22, y - r * 1.55, r * 0.3, 0, TAU)
    c.fill()
  }
  c.fillStyle = col
  c.beginPath()
  c.moveTo(x - r * 1.5, floor + 8)
  c.lineTo(x - r * 1.25, y + r * 1.02)
  c.lineTo(x - r * 0.4, y + r * 0.62)
  c.lineTo(x + r * 0.4, y + r * 0.62)
  c.lineTo(x + r * 1.25, y + r * 1.02)
  c.lineTo(x + r * 1.5, floor + 8)
  c.fill()
  c.fillStyle = h.skin
  c.fillRect(x - r * 0.3, y + r * 0.3, r * 0.6, r * 0.5)
  c.beginPath()
  c.arc(x, y - r * 0.1, r * 0.72, 0, TAU)
  c.fill()
  c.fillStyle = h.hair
  if (h.kind === 0) {
    c.fillStyle = h.blue ? INK.navy : INK.sun
    c.beginPath()
    c.arc(x, y - r * 0.12, r * 0.78, Math.PI * 0.96, 0.04 * Math.PI)
    c.fill()
    c.fillStyle = h.blue ? INK.paper : INK.maroon
    c.fillRect(x - r * 0.78, y - r * 0.34, r * 1.56, r * 0.2)
    c.beginPath()
    c.arc(x, y - r * 0.98, r * 0.24, 0, TAU)
    c.fill()
  } else if (h.kind === 2) {
    c.fillStyle = '#C99A5B'
    c.beginPath()
    c.ellipse(x, y - r * 0.22, r * 1.24, r * 0.24, -0.04, 0, TAU)
    c.fill()
    c.beginPath()
    c.moveTo(x - r * 0.66, y - r * 0.2)
    c.lineTo(x - r * 0.5, y - r * 0.98)
    c.lineTo(x, y - r * 0.84)
    c.lineTo(x + r * 0.5, y - r * 1.02)
    c.lineTo(x + r * 0.66, y - r * 0.2)
    c.fill()
    c.fillStyle = INK.ink
    c.fillRect(x - r * 0.66, y - r * 0.42, r * 1.3, r * 0.16)
  } else if (h.kind === 4) {
    c.beginPath()
    c.arc(x, y - r * 0.14, r * 0.78, 0, TAU)
    c.fill()
    c.beginPath()
    c.moveTo(x - r * 0.2, y)
    c.lineTo(x + r * 0.2, y)
    c.lineTo(x + r * 0.34, y + r * 1.15)
    c.lineTo(x - r * 0.1, y + r * 1.3)
    c.fill()
    c.fillStyle = h.blue ? INK.navy : INK.sun
    c.fillRect(x - r * 0.24, y + r * 0.16, r * 0.5, r * 0.15)
  } else if (h.kind === 5) {
    c.beginPath()
    c.arc(x, y + r * 0.1, r * 0.74, 0.05, Math.PI - 0.05)
    c.fill()
  } else {
    c.beginPath()
    c.arc(x, y - r * 0.14, r * 0.78, Math.PI * 0.86, Math.PI * 0.14)
    c.fill()
  }
}

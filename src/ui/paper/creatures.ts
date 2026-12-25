import type { Ctx } from './cut'
import { TAU } from './cut'
import { INK } from './ink'

/** Six cane toads count our tackles and six cockroaches count theirs. Unlit, they're a hole in the paper. */
export function toad(c: Ctx, x: number, y: number, k: number, on: boolean, last: boolean): void {
  c.save()
  c.translate(x, y)
  c.scale(k, k)
  const body = () => {
    c.beginPath()
    c.moveTo(-38, 32)
    c.quadraticCurveTo(-46, 2, -27, -18)
    c.lineTo(27, -18)
    c.quadraticCurveTo(46, 2, 38, 32)
    c.closePath()
  }
  const legs = () => {
    c.beginPath()
    c.ellipse(-37, 17, 17, 21, 0.3, 0, TAU)
    c.ellipse(37, 17, 17, 21, -0.3, 0, TAU)
    c.fill()
  }
  const feet = () => {
    for (const s of [-1, 1]) {
      c.beginPath()
      c.moveTo(s * 14, 24)
      c.lineTo(s * 3, 42)
      c.lineTo(s * 11, 38)
      c.lineTo(s * 16, 44)
      c.lineTo(s * 21, 38)
      c.lineTo(s * 30, 41)
      c.closePath()
      c.fill()
    }
  }
  if (!on) {
    c.fillStyle = INK.hole
    legs()
    body()
    c.fill()
    feet()
    c.beginPath()
    c.arc(-20, -23, 14, 0, TAU)
    c.arc(20, -23, 14, 0, TAU)
    c.fill()
    c.restore()
    return
  }
  c.fillStyle = last ? INK.amber : '#97283F'
  legs()
  c.fillStyle = last ? INK.sun : INK.rose
  body()
  c.fill()
  c.beginPath()
  c.arc(-20, -23, 14, 0, TAU)
  c.arc(20, -23, 14, 0, TAU)
  c.fill()
  c.fillStyle = INK.paper
  c.beginPath()
  c.moveTo(-26, 32)
  c.quadraticCurveTo(-25, 4, 0, 4)
  c.quadraticCurveTo(25, 4, 26, 32)
  c.fill()
  c.strokeStyle = last ? INK.amber : INK.rose
  c.lineWidth = 2.6
  for (const q of [7, 14, 21]) {
    c.beginPath()
    c.moveTo(-26 + q, 32)
    c.quadraticCurveTo(-25 + q, 4 + q, 0, 4 + q)
    c.quadraticCurveTo(25 - q, 4 + q, 26 - q, 32)
    c.stroke()
  }
  c.fillStyle = last ? INK.rose : INK.sun
  c.beginPath()
  c.arc(-20, -24, 9.4, 0, TAU)
  c.arc(20, -24, 9.4, 0, TAU)
  c.fill()
  c.fillStyle = INK.ink
  c.fillRect(-27, -26, 14, 4)
  c.fillRect(13, -26, 14, 4)
  c.strokeStyle = INK.ink
  c.lineWidth = 2.6
  c.beginPath()
  c.moveTo(-30, -5)
  c.quadraticCurveTo(0, 5, 30, -5)
  c.stroke()
  c.fillStyle = last ? INK.amber : '#7D1A33'
  for (const [a, b, r] of [
    [-34, 4, 2.6],
    [-31, 13, 2],
    [34, 5, 2.4],
    [30, 14, 2.4],
    [-3, -13, 2],
    [6, -11, 1.6],
  ]) {
    c.beginPath()
    c.arc(a, b, r, 0, TAU)
    c.fill()
  }
  c.fillStyle = last ? INK.amber : '#97283F'
  feet()
  c.restore()
}
export function roach(c: Ctx, x: number, y: number, k: number, on: boolean, last: boolean): void {
  c.save()
  c.translate(x, y)
  c.scale(k, k)
  const a = on ? (last ? INK.sun : INK.blue) : INK.hole,
    b = on ? INK.navy : INK.hole
  c.strokeStyle = on ? (last ? INK.amber : INK.blue2) : INK.hole
  c.lineWidth = 4.4
  c.lineCap = 'butt'
  for (const s of [-1, 1])
    for (const [y0, x1, y1, x2, y2] of [
      [-14, 30, -24, 38, -14],
      [2, 34, 0, 44, 10],
      [14, 30, 24, 38, 42],
    ]) {
      c.beginPath()
      c.moveTo(s * 10, y0)
      c.lineTo(s * x1, y1)
      c.lineTo(s * x2, y2)
      c.stroke()
    }
  c.lineWidth = 2.6
  for (const s of [-1, 1]) {
    c.beginPath()
    c.moveTo(s * 4, -32)
    c.quadraticCurveTo(s * 10, -52, s * 36, -44)
    c.stroke()
  }
  c.fillStyle = b
  c.beginPath()
  c.ellipse(0, -30, 9, 8, 0, 0, TAU)
  c.fill()
  c.fillStyle = a
  c.beginPath()
  c.moveTo(-19, -12)
  c.quadraticCurveTo(-27, 22, 0, 46)
  c.quadraticCurveTo(27, 22, 19, -12)
  c.closePath()
  c.fill()
  c.fillStyle = b
  c.beginPath()
  c.moveTo(-20, -11)
  c.quadraticCurveTo(-18, -29, 0, -29)
  c.quadraticCurveTo(18, -29, 20, -11)
  c.closePath()
  c.fill()
  if (on) {
    c.strokeStyle = INK.navy
    c.lineWidth = 2.4
    c.beginPath()
    c.moveTo(0, -11)
    c.lineTo(0, 45)
    c.stroke()
    c.lineWidth = 1.6
    for (const s of [-1, 1])
      for (const q of [5, 10, 15]) {
        c.beginPath()
        c.moveTo(s * q, -10)
        c.quadraticCurveTo(s * (q + 4), 16, s * 2, 40 - q * 0.8)
        c.stroke()
      }
    c.fillStyle = INK.paper
    c.beginPath()
    c.arc(-7, -19, 3.2, 0, TAU)
    c.arc(7, -19, 3.2, 0, TAU)
    c.fill()
  }
  c.restore()
}

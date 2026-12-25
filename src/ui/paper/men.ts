import type { Ctx } from './cut'
import { TAU, clamp, lerp, limb, poly, still } from './cut'
import { INK, PRINT } from './ink'
import type { Man } from './walk'

/** A man on his way to the page: where he landed once everybody had elbow room. */
export interface Drawn extends Man {
  sx: number
  sy: number
  /** Not much left in the legs, so he's got his hands on his knees. */
  tired: boolean
  /** One of the men hanging off the ball carrier, so he's drawn with him. */
  held?: boolean
}

/** Metres to page. On a phone the field is stood up, and Queensland run up the screen. */
export const turn = (up: boolean, dx: number, dz: number): [number, number] => (up ? [dz, -dx] : [dx, dz])

// Shoulders, trunk and legs by jumper: a prop is a slab, a winger is a wedge on stilts, a halfback comes up to his armpit.
const BUILD: Array<[shoulders: number, trunk: number, legs: number]> = [
  [0.46, 0.45, 0.35],
  [0.42, 0.44, 0.41],
  [0.5, 0.46, 0.36],
  [0.5, 0.46, 0.36],
  [0.42, 0.44, 0.41],
  [0.44, 0.42, 0.32],
  [0.4, 0.39, 0.31],
  [0.66, 0.54, 0.29],
  [0.47, 0.41, 0.28],
  [0.66, 0.54, 0.29],
  [0.58, 0.5, 0.33],
  [0.58, 0.5, 0.33],
  [0.56, 0.52, 0.3],
]
const KIT = {
  QLD: { body: INK.maroon, shade: INK.dark, num: INK.paper, shorts: INK.paper, sock: INK.maroon, edge: INK.paper, skin: INK.skin, hair: INK.ink },
  NSW: { body: INK.blue, shade: INK.blue2, num: INK.ink, shorts: INK.navy, sock: INK.navy, edge: INK.ink, skin: INK.skin, hair: INK.ink },
}
/** Cast, not cut: the greats, once they've hung them up. */
const BRONZE = { body: INK.amber, shade: '#8A5E12', num: '#6B470C', shorts: '#A8741A', sock: '#8A5E12', edge: '#6B470C', skin: '#C98E2C', hair: '#6B470C' }
export function ballShape(c: Ctx, x: number, y: number, r: number, rot = -0.4): void {
  c.save()
  c.translate(x, y)
  c.rotate(rot)
  c.fillStyle = INK.paper
  c.strokeStyle = INK.ink
  c.lineWidth = Math.max(1.2, r * 0.17)
  c.beginPath()
  c.moveTo(-r * 1.45, 0)
  c.quadraticCurveTo(0, -r * 1.55, r * 1.45, 0)
  c.quadraticCurveTo(0, r * 1.55, -r * 1.45, 0)
  c.closePath()
  c.fill()
  c.stroke()
  c.lineWidth *= 0.8
  c.beginPath()
  c.moveTo(-r * 0.5, -r * 0.1)
  c.lineTo(r * 0.5, -r * 0.1)
  c.stroke()
  c.restore()
}
export function man(c: Ctx, m: Drawn, x: number, y: number, h: number, t: number, { up, defending, bronze = false }: { up: boolean; defending: boolean; bronze?: boolean }): void {
  const k = bronze ? BRONZE : KIT[m.side],
    [bw, bt, bl] = BUILD[m.slot],
    w = bw * h,
    th = bt * h,
    lh = bl * h
  const [dx, dy] = turn(up, Math.cos(m.heading), Math.sin(m.heading))
  const pose = m.pose,
    face = Math.abs(dx) < 0.25 ? (m.slot % 2 ? 0.25 : -0.25) : dx,
    sg = Math.sign(face) || 1
  const ph = m.stride * 1.55,
    pace = pose === 'run' ? clamp(m.speed / 4.5, 0.25, 1) : 0
  const lean = pose === 'run' ? dx * 0.15 * h * pace : 0
  c.save()
  c.translate(x, y)
  if (pose === 'joy' && !bronze && !still()) c.translate(0, -Math.abs(Math.sin(t * 7 + m.slot * 1.3)) * h * 0.2)
  if (pose === 'dive' || pose === 'down' || pose === 'tackle') {
    let ax = dx,
      ay = dy
    if (pose === 'down') {
      ax = sg
      ay = -0.16
    } else if (pose === 'tackle') {
      ax = dx * 0.9 + sg * 0.1
      ay = dy * 0.4 - 0.62
    } else if (Math.abs(ax) < 0.4 && ay > 0) {
      ay = 0.5
      ax = sg * 0.8
    }
    c.translate(0, -h * 0.16)
    c.rotate(Math.atan2(ax, -ay))
    c.translate(0, lh + th * 0.46)
  }
  const hy = -lh,
    shy = hy - th
  const arm = (s: number, ex: number, ey: number, hx: number, hy2: number) => {
    c.fillStyle = k.skin
    const x0 = s * w * 0.43 + lean,
      y0 = shy + th * 0.16
    limb(c, x0, y0, x0 + ex * h, y0 + ey * h, h * 0.046, h * 0.036)
    limb(c, x0 + ex * h, y0 + ey * h, x0 + hx * h, y0 + hy2 * h, h * 0.036, h * 0.027)
  }
  const bent = m.tired && pose === 'stand'
  // legs
  const leg = (s: number, sw: number, lift: number) => {
    const x0 = s * w * 0.16,
      x1 = x0 + sw * h * 0.2,
      y1 = -Math.max(0, lift) * h * 0.13,
      mx = (x0 + x1) / 2 + Math.max(0, lift) * sg * h * 0.05,
      my = (hy + y1) / 2
    c.fillStyle = k.skin
    limb(c, x0, hy + 1, mx, my, h * 0.06, h * 0.044)
    c.fillStyle = k.sock
    limb(c, mx, my - h * 0.015, x1, y1, h * 0.047, h * 0.032)
    c.fillStyle = k.hair
    poly(c, x1 - h * 0.04, y1 - h * 0.035, x1 + sg * h * 0.085, y1 - h * 0.008, x1 + sg * h * 0.085, y1 + h * 0.018, x1 - h * 0.04 * sg, y1 + h * 0.018)
    c.fill()
  }
  const adx = Math.max(0.3, Math.abs(dx))
  // far arm
  if (pose === 'run') {
    const a = Math.sin(ph + Math.PI)
    if (!(m.hasBall && sg < 0)) arm(-1, -0.05 - 0.04 * a * sg, 0.15, -0.03 + a * 0.19 * sg * adx, 0.2 - Math.max(0, a) * 0.16)
  }
  // trunk, printed so it multiplies over any man it crosses
  c.globalCompositeOperation = 'multiply'
  c.fillStyle = k.body
  const sh = bent ? 0.17 * h * sg : 0,
    drop = bent ? th * 0.2 : 0
  poly(
    c,
    -w / 2 + lean + sh,
    shy + th * 0.07 + drop,
    -w * 0.2 + lean + sh,
    shy + drop,
    w * 0.2 + lean + sh,
    shy + drop,
    w / 2 + lean + sh,
    shy + th * 0.07 + drop,
    w * 0.27,
    hy + 1,
    -w * 0.27,
    hy + 1,
  )
  c.fill()
  c.globalCompositeOperation = 'source-over'
  c.strokeStyle = k.edge
  c.globalAlpha = 0.8
  c.lineWidth = Math.max(0.9, h * 0.022)
  c.lineJoin = 'miter'
  c.stroke()
  c.globalAlpha = 1
  c.fillStyle = k.shade
  poly(c, (-sg * w) / 2 + lean + sh, shy + th * 0.08 + drop, -sg * w * 0.27 + lean + sh, shy + th * 0.03 + drop, -sg * w * 0.12, hy, -sg * w * 0.27, hy)
  c.fill()
  if (m.side === 'NSW') {
    c.fillStyle = INK.navy
    const q = 0.64,
      a = lerp(w / 2, w * 0.27, q),
      b = lerp(w / 2, w * 0.27, q + 0.17),
      ll = lean * (1 - q)
    poly(c, -a + ll, shy + th * q + drop, a + ll, shy + th * q + drop, b + ll, shy + th * (q + 0.15) + drop * 0.5, -b + ll, shy + th * (q + 0.15) + drop * 0.5)
    c.fill()
  } else {
    c.fillStyle = bronze ? k.edge : INK.sun
    poly(c, -w * 0.14 + lean + sh, shy + drop, w * 0.14 + lean + sh, shy + drop, lean + sh, shy + th * 0.15 + drop)
    c.fill()
  }
  // legs and shorts
  if (pose === 'run') {
    leg(-1, Math.sin(ph) * adx * dxs(dx), Math.cos(ph))
    leg(1, -Math.sin(ph) * adx * dxs(dx), -Math.cos(ph))
  } else if (pose === 'kick') {
    leg(-1, -0.3 * sg, 0)
    leg(1, 1.5 * sg, 2.1)
  } else if (pose === 'dive') {
    leg(-1, -0.35, 0.2)
    leg(1, 0.4, 0)
  } else if (pose === 'tackle') {
    leg(-1, -0.8 * sg, 0)
    leg(1, 0.3 * sg, 0.3)
  } else {
    leg(-1, -0.22, 0)
    leg(1, 0.22, 0)
  }
  c.fillStyle = k.shorts
  poly(
    c,
    -w * 0.285,
    hy - h * 0.02,
    w * 0.285,
    hy - h * 0.02,
    w * 0.3,
    hy + lh * 0.33,
    w * 0.03,
    hy + lh * 0.33,
    0,
    hy + lh * 0.2,
    -w * 0.03,
    hy + lh * 0.33,
    -w * 0.3,
    hy + lh * 0.33,
  )
  c.fill()
  // near arm
  if (pose === 'run') {
    const a = Math.sin(ph)
    if (!(m.hasBall && sg > 0)) arm(1, 0.05 + 0.04 * a * sg, 0.15, 0.03 + a * 0.19 * sg * adx, 0.2 - Math.max(0, a) * 0.16)
    if (m.hasBall) {
      ballShape(c, lean + sg * w * 0.42, shy + th * 0.52, h * 0.1, -0.5 * sg)
      c.fillStyle = k.skin
      const x0 = sg * w * 0.43 + lean
      limb(c, x0, shy + th * 0.16, x0 + sg * h * 0.06, shy + th * 0.52, h * 0.05, h * 0.042)
      limb(c, x0 + sg * h * 0.06, shy + th * 0.52, sg * w * 0.26 + lean, shy + th * 0.66, h * 0.042, h * 0.034)
    }
  } else if (pose === 'joy') {
    arm(-1, -0.08, -0.16, -0.13, -0.36)
    arm(1, 0.08, -0.16, 0.13, -0.36)
  } else if (pose === 'gutted') {
    arm(-1, -0.13, 0.16, 0.02, 0.3)
    arm(1, 0.13, 0.16, -0.02, 0.3)
  } else if (pose === 'tackle') {
    arm(-1, 0.02, -0.12, 0.1, -0.24)
    arm(1, 0.02, -0.12, -0.06, -0.25)
  } else if (pose === 'dive') {
    arm(-1, 0.04, -0.17, 0.1, -0.3)
    arm(1, -0.04, -0.17, -0.1, -0.3)
    if (m.hasBall) ballShape(c, 0, shy - h * 0.24, h * 0.1, 0.1)
  } else if (pose === 'down') {
    arm(-1, 0.02, 0.16, 0.12, 0.24)
    arm(1, 0.0, 0.14, -0.12, 0.22)
    if (m.hasBall) ballShape(c, 0, shy + th * 0.62, h * 0.1, 0.2)
  } else if (bent) {
    arm(-1, 0.08 * sg, 0.2, -0.02, 0.36)
    arm(1, 0.06 * sg, 0.2, 0.02, 0.36)
  } else if (defending) {
    arm(-1, -0.12, 0.09, -0.17, -0.02)
    arm(1, 0.12, 0.09, 0.17, -0.02)
  } else {
    arm(-1, -0.06, 0.15, -0.05, 0.29)
    arm(1, 0.06, 0.15, 0.05, 0.29)
  }
  // head: a dot and a haircut
  const hx = lean * 1.32 + sh * 1.5 + (pose === 'gutted' ? sg * h * 0.03 : 0),
    hyy = shy - h * 0.065 + drop * 1.2 + (pose === 'gutted' ? h * 0.035 : 0),
    r = h * 0.1
  c.fillStyle = k.skin
  c.beginPath()
  c.arc(hx, hyy, r, 0, TAU)
  c.fill()
  c.fillStyle = k.hair
  c.beginPath()
  c.arc(hx - sg * r * 0.14, hyy - r * 0.16, r * 1.04, Math.PI * (sg > 0 ? 0.86 : 1.1), Math.PI * (sg > 0 ? 1.9 : 0.14))
  c.closePath()
  c.fill()
  // number
  if (h >= 28) {
    const px = Math.max(13, h * 0.3),
      s = String(m.number)
    c.fillStyle = k.num
    c.font = `900 ${px}px ${PRINT}`
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.save()
    c.translate(lean * 0.62 + sh * 0.7, shy + th * (m.side === 'NSW' ? 0.38 : 0.5) + drop * 0.7)
    if (s.length > 1) c.scale(Math.min(1, (w * 0.74) / c.measureText(s).width), 1)
    c.fillText(s, 0, 0)
    c.restore()
  }
  c.restore()
}
/**
 * A tackle, cut as one piece: the men hanging off him are a single mound, and the man with the ball stands out of the top of it.
 * One goes in at the ankles, one has him round the middle, one comes over the shoulder.
 */
export function knot(c: Ctx, m: Drawn, them: Drawn[], x: number, y: number, h: number, up: boolean): void {
  const a = KIT[them[0].side],
    b = KIT[m.side],
    n = them.length
  const [dx] = turn(up, Math.cos(m.heading), Math.sin(m.heading)),
    sg = Math.abs(dx) < 0.25 ? (m.slot % 2 ? 1 : -1) : Math.sign(dx)
  c.save()
  c.translate(x, y)
  c.scale(sg * h, h)
  c.lineJoin = 'round'
  const px = 1 / h,
    line = (col: string, w: number) => {
      c.strokeStyle = col
      c.lineWidth = w
      c.stroke()
    }
  c.fillStyle = 'rgba(43,20,32,.28)'
  c.beginPath()
  c.ellipse(0, 0, n > 1 ? 0.92 : 0.66, 0.12, 0, 0, TAU)
  c.fill()
  const tackler = (x0: number, y0: number, x1: number, y1: number, w0: number, w1: number, legs: number[][]) => {
    // hip, shoulder, half widths there
    c.fillStyle = INK.skin
    for (const [fx, fy] of legs) limb(c, x0, y0, fx, fy, 0.06, 0.04)
    c.fillStyle = a.sock
    for (const [fx, fy] of legs) limb(c, lerp(x0, fx, 0.6), lerp(y0, fy, 0.6), fx, fy, 0.05, 0.036)
    c.fillStyle = INK.ink
    for (const [fx, fy] of legs) {
      c.beginPath()
      c.ellipse(fx, fy, 0.06, 0.036, 0, 0, TAU)
      c.fill()
    }
    c.fillStyle = a.shorts
    limb(c, x0 + (x0 - x1) * 0.3, y0 + (y0 - y1) * 0.3, lerp(x0, x1, 0.15), lerp(y0, y1, 0.15), w0 * 0.95, w0)
    c.fillStyle = a.body
    limb(c, x0, y0, x1, y1, w0, w1)
    line(a.edge, Math.max(px, 0.024))
    c.fillStyle = them[0].side === 'NSW' ? INK.navy : INK.sun
    limb(c, lerp(x0, x1, 0.4), lerp(y0, y1, 0.4), lerp(x0, x1, 0.58), lerp(y0, y1, 0.58), lerp(w0, w1, 0.4), lerp(w0, w1, 0.58))
  }
  const face = (hx: number, hy: number, way: number) => {
    c.fillStyle = INK.skin
    c.beginPath()
    c.arc(hx, hy, 0.1, 0, TAU)
    c.fill()
    c.fillStyle = INK.ink
    c.beginPath()
    c.arc(hx - way * 0.016, hy - 0.018, 0.105, Math.PI * (way > 0 ? 0.86 : 1.1), Math.PI * (way > 0 ? 1.9 : 0.14))
    c.closePath()
    c.fill()
  }
  // behind him: over the shoulder, then round the middle
  if (n > 2) {
    tackler(-0.3, -0.36, -0.27, -0.84, 0.13, 0.19, [
      [-0.42, -0.02],
      [-0.2, -0.02],
    ])
    face(-0.31, -0.95, 1)
  }
  tackler(-0.64, -0.27, -0.2, -0.5, 0.13, 0.18, [
    [-1.0, -0.03],
    [-0.82, -0.02],
  ])
  // him
  c.fillStyle = INK.skin
  limb(c, -0.04, -0.3, -0.16, -0.03, 0.075, 0.05)
  limb(c, 0.1, -0.3, 0.3, -0.2, 0.075, 0.055)
  limb(c, 0.3, -0.2, 0.3, -0.02, 0.055, 0.04)
  c.fillStyle = b.sock
  limb(c, 0.3, -0.15, 0.3, -0.03, 0.054, 0.04)
  c.fillStyle = b.shorts
  poly(c, -0.17, -0.42, 0.2, -0.42, 0.24, -0.24, -0.16, -0.22)
  c.fill()
  c.fillStyle = b.body
  poly(c, -0.2, -0.9, 0.02, -0.96, 0.3, -0.86, 0.23, -0.38, -0.17, -0.38)
  c.fill()
  line(b.edge, Math.max(1.4 * px, 0.034))
  if (m.side === 'NSW') {
    c.fillStyle = INK.navy
    poly(c, -0.176, -0.52, 0.243, -0.52, 0.235, -0.43, -0.17, -0.43)
    c.fill()
  } else {
    c.fillStyle = INK.sun
    poly(c, -0.06, -0.94, 0.15, -0.91, 0.06, -0.83)
    c.fill()
  }
  // arms round him, and his own round the ball
  c.fillStyle = INK.skin
  limb(c, -0.24, -0.47, 0.12, -0.4, 0.052, 0.036)
  if (n > 2) limb(c, -0.24, -0.86, -0.03, -0.76, 0.05, 0.036)
  if (n > 1) {
    tackler(0.66, -0.12, 0.24, -0.2, 0.11, 0.14, [
      [1.0, -0.06],
      [0.98, 0.02],
    ])
    face(0.13, -0.17, -1)
  }
  face(0.1, -1.05, 1)
  c.save()
  c.scale(sg / h, 1 / h)
  ballShape(c, sg * 0.36 * h, -0.62 * h, 0.13 * h, -0.5 * sg)
  c.restore()
  c.fillStyle = INK.skin
  limb(c, 0.28, -0.8, 0.42, -0.58, 0.055, 0.045)
  limb(c, 0.42, -0.58, 0.27, -0.5, 0.045, 0.036)
  // the number is never mirrored
  c.save()
  c.scale(sg / h, 1 / h)
  const q = Math.max(13, h * 0.34),
    t = String(m.number)
  c.fillStyle = b.num
  c.font = `900 ${q}px ${PRINT}`
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  if (h >= 28) {
    c.translate(sg * 0.04 * h, -0.68 * h)
    if (t.length > 1) c.scale(Math.min(1, (0.4 * h) / c.measureText(t).width), 1)
    c.fillText(t, 0, 0)
  }
  c.restore()
  c.restore()
}
const dxs = (dx: number) => (dx < 0 ? -1 : 1)

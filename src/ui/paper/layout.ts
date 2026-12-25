import { clamp } from './cut'

/** `wide` is a desk, `tall` a phone held up (the field is stood on end), `short` a phone on its side. */
export type Mode = 'wide' | 'tall' | 'short'
/** What's reprinted the poster: on a phone, a call and a kick each get a field of their own. */
export type Stage = '' | 'call' | 'kick'

export interface Box {
  x: number
  y: number
  w: number
  h: number
}

/** Where everything on the poster goes, in CSS pixels. */
export interface Layout {
  mode: Mode
  small: boolean
  big: boolean
  stage: Stage
  /** Queensland run up the screen. */
  up: boolean
  /** Pixels to the metre. */
  s: number
  /** The field, in-goals and all. */
  fx: number
  fy: number
  fw: number
  fh: number
  fence: number
  apron: number
  /** Height of the stand above the field. */
  top: number
  /** Room beside the field, where the creatures live. */
  side: number
  /** The words and the buttons. */
  band: Box
  /** A strip for the creatures between the field and the words, on an ordinary phone. */
  row: number
  headY: number
  headR: number
  /** How tall a man is drawn. */
  man: number
  /** The right-hand edge of the picture: past it is paper with words on. */
  edgeR: number
  /** Is there room for the near stand under a field that's been shrunk? */
  stand: boolean
  /** Where the creatures sit during a call, or 0 for nowhere. */
  toads: number
}

/** Narrower than this, a desk hasn't the width for the words and the buttons side by side. `paper.css` stacks them at the same width. */
export const STACK = 1280

export const LONG = 116
export const ACROSS = 68

export function modeOf(w: number, h: number): Pick<Layout, 'mode' | 'small' | 'big'> {
  const mode = w < h * 0.95 ? 'tall' : h < 520 ? 'short' : 'wide'
  return { mode, small: mode === 'tall' && (w < 360 || (w < 600 && h < 700)), big: mode === 'tall' && w >= 600 }
}

export const manSize = (l: Pick<Layout, 's' | 'up' | 'stage'>) => clamp(l.s * (l.up ? 6.9 : 4.9), l.stage ? 21 : 24, 74)

/** The poster on an ordinary play. `line` is the height of one line of commentary. */
export function layPoster(W: number, H: number, line: number): Layout {
  const size = modeOf(W, H)
  const { mode, small, big } = size
  const l: Layout = {
    ...size, stage: '', up: mode === 'tall', s: 1, fx: 0, fy: 0, fw: 0, fh: 0, fence: 6, apron: 3, top: 0, side: 0,
    band: { x: 0, y: 0, w: W, h: 0 }, row: 0, headY: 0, headR: 9, man: 24, edgeR: W, stand: false, toads: 0,
  }
  if (mode === 'wide') {
    l.fence = 9
    l.apron = 5
    const edge = l.fence + l.apron
    const heads = 34
    const room = clamp(W * 0.1, 104, 190)
    let top = 62
    let band = W < STACK ? 142 : 108
    l.s = Math.min((H - top - band - heads - edge * 2) / ACROSS, (W - room * 2) / LONG)
    const spare = H - top - band - heads - edge * 2 - l.s * ACROSS
    top += spare * 0.55
    band += spare * 0.45
    l.top = top
    l.fw = l.s * LONG
    l.fh = l.s * ACROSS
    l.fx = (W - l.fw) / 2
    l.fy = top + edge
    l.band = { x: 0, y: H - band, w: W, h: band }
    l.headY = H - band
    l.headR = clamp(l.s * 2.35, 16, 30)
    l.side = l.fx - edge
  } else if (mode === 'tall') {
    if (big) {
      l.fence = 9
      l.apron = 5
    }
    const edge = l.fence + l.apron
    const heads = big ? 30 : 17
    const top = big ? 74 : small ? 38 : 48
    const words = line * (small ? 5 : big ? 2 : 4)
    l.row = small || big ? 0 : 50
    const band = words + 46 + (small ? 92 : big ? 110 : 70)
    l.s = Math.min((H - top - band - l.row - heads - edge * 2) / LONG, (W - edge * 2 - 6) / ACROSS)
    if (small || big) l.s = Math.min(l.s, (W - edge * 2 - (big ? 170 : 78)) / ACROSS)
    l.fw = l.s * ACROSS
    l.fh = l.s * LONG
    l.fx = (W - l.fw) / 2
    l.top = top + (H - top - band - l.row - heads - edge * 2 - l.fh) * 0.5
    l.fy = l.top + edge
    l.band = { x: 0, y: H - band, w: W, h: band }
    l.headR = big ? 17 : 10
    l.headY = Math.min(l.fy + l.fh + edge + heads * 0.72, l.band.y - l.row)
    l.side = l.fx - edge
  } else {
    const edge = l.fence + l.apron
    const words = clamp(W * 0.25, 190, 270)
    l.s = Math.min((H - edge * 2 - 4) / ACROSS, (W - words - edge * 2 - 10) / LONG)
    l.fw = l.s * LONG
    l.fh = l.s * ACROSS
    l.fx = edge + Math.max(2, (W - words - l.fw - edge * 2) / 2 - 3)
    l.fy = (H - l.fh) / 2
    l.band = { x: W - words, y: 0, w: words, h: H }
    l.edgeR = l.band.x
  }
  l.man = manSize(l)
  return l
}

/** Metres to pixels. */
export const onPage = (l: Layout, x: number, z: number): [number, number] =>
  l.up ? [l.fx + (z + 34) * l.s, l.fy + (58 - x) * l.s] : [l.fx + (x + 58) * l.s, l.fy + (z + 34) * l.s]

/** A rectangle of grass, given corner to corner in metres. */
export function patch(l: Layout, x0: number, z0: number, x1: number, z1: number): [number, number, number, number] {
  const a = onPage(l, x0, z0)
  const b = onPage(l, x1, z1)
  return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])]
}

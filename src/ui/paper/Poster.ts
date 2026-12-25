import type { GamePlan, MatchEvent, Side, Strike } from '../../engine'
import type { Channel } from '../../data/types'
import { isGood } from '../ground/play'
import type { OnField } from '../ground/play'
import { coverWord } from '../planWords'
import { roach, toad } from './creatures'
import type { Ctx } from './cut'
import { TAU, canvas2d, clamp, lerp, makeGrain, poly, rnd, spare, still } from './cut'
import { GRASS, INK, PRINT } from './ink'
import { STACK, LONG, ACROSS, layPoster, manSize, onPage, patch } from './layout'
import type { Layout, Stage } from './layout'
import { lay } from './letters'
import { ballShape, knot, man } from './men'
import type { Drawn } from './men'
import { Visitor, fitText, paintBall, paintCorners, paintFlags, paintLines, paintMoon, paintPosts, paintRain, paintShield, paintSlip, paintTurf } from './props'
import { aFan, aHead, fan, head } from './stand'
import type { Fan, Head } from './stand'
import { Walk } from './walk'

/** Tonight: who's in, what it's doing outside, and which birds. */
export interface Night {
  blueCrowd: number
  wet: boolean
  gulls: boolean
}

/** What the coach has on his clipboard. The poster only shows it. */
export interface Clipboard {
  plan: GamePlan
  cover: Record<Channel, number>
  /** The plan's open in front of him, so chalk it on the grass. */
  planning: boolean
  /** Left in the legs, one to thirteen. */
  energy: number[]
  /** Win this and the shield comes out. */
  shield: boolean
}

export interface Tee {
  kicker: string
  metresOut: number
  from: Channel
  conversion: boolean
  posts: number
  half: number
  /** Share of half the gap that's paint. */
  paint: number
  read: (now: number) => { aim: number; flight: { aim: number; strike: Strike; made: boolean; t: number } | null }
}

export type SheetKind = 'call' | 'kick' | 'half' | 'box'

const SHOTS = new Set<MatchEvent['type']>(['CONVERSION', 'PENALTY_GOAL', 'PENALTY_GOAL_MISS', 'FIELD_GOAL'])
const HITS = new Set<MatchEvent['type']>(['HIT_UP', 'TACKLE', 'OFFLOAD'])
/** When the ball gets to the uprights, in seconds, on a kick nobody's taking themselves. */
const THERE = 0.95
/** The Blues who beat the traffic: from here, if it's gone. */
const TRAFFIC = { minute: 70, margin: 13 }


export const verdictOf = (strike: Strike, made: boolean): string =>
  strike === 'POST' ? (made ? 'Off the post and in' : 'Off the post') : made ? 'Good' : 'No good'

/**
 * The match, printed. Two canvases (the ground, and everyone on it) and the layout of the words over
 * them, because on a poster those are one job. It only reads: `Walk` says where the men are and the
 * event says the rest.
 *
 * Limited animation, the way the studios did it: the men move on every frame, the ground only when
 * something on it changes, and the crowd a few times a second.
 */
export class Poster {
  private readonly root: HTMLElement
  private readonly back: Ctx
  private readonly front: Ctx
  private readonly night: Night
  private readonly walk = new Walk(still())
  private readonly visitor: Visitor
  private readonly turf = spare()
  private readonly far = spare()
  private readonly near = spare()
  private readonly grain: CanvasPattern | null

  private W = 0
  private H = 0
  private D = 1
  private L: Layout
  private on: OnField | null = null
  private called: (id: string, name: string) => string = (_, name) => name
  private clip: Clipboard | null = null
  private tee: (Tee & { slot: number }) | null = null
  /** The last shot lined up, so they walk away from it and don't blink. */
  private lined: Poster['tee'] = null
  private sheet: { kind: SheetKind; el: HTMLElement } | null = null
  private fans: Fan[] = []
  private heads: Head[] = []

  private readonly ease = { mom: 0, lift: 0.1, blue: 0.1, flood: 0, kick: 0, plan: 0, gone: 0 }
  private floodFrom: [number, number] = [0, 0]
  private readonly score: Record<Side, { was: number | null; at: number }> = { QLD: { was: null, at: -1e9 }, NSW: { was: null, at: -1e9 } }
  private readonly set: { side: Side | null; n: number; at: number } = { side: null, n: 0, at: 0 }
  private moonAt: number | null = null
  private moon = { x: 0, r: 0 }
  private trail: Array<[number, number]> = []

  private raf = 0
  private last = 0
  private stamp = { back: -1e9, far: -1e9, near: -1e9, front: -1e9 }
  private redo = true
  private dead = false

  constructor(root: HTMLElement, back: HTMLCanvasElement, front: HTMLCanvasElement, night: Night) {
    this.root = root
    this.back = canvas2d(back)
    this.front = canvas2d(front)
    this.night = night
    this.visitor = new Visitor(night.gulls)
    const g = makeGrain()
    root.style.setProperty('--grain', `url(${g.toDataURL()})`)
    this.grain = this.back.createPattern(g, 'repeat')
    this.L = this.lay()
    window.addEventListener('resize', this.resize)
    // Measured in the fallback, the words sit wrong once the real type arrives.
    void document.fonts?.load(`900 20px ${PRINT}`).then(this.resize, () => {})
    void document.fonts?.ready.then(this.resize)
    this.raf = requestAnimationFrame(this.frame)
  }

  destroy(): void {
    this.dead = true
    cancelAnimationFrame(this.raf)
    window.removeEventListener('resize', this.resize)
  }

  // ---- What the screen tells it ----

  play(event: MatchEvent, on: OnField, called: (id: string, name: string) => string, rush: number): void {
    this.on = on
    this.called = called
    this.walk.play(event, on, called, rush)
  }

  tell(clip: Clipboard): void {
    this.clip = clip
  }

  lineUp(tee: Tee | null): void {
    if (!tee) {
      this.tee = null
      return
    }
    const slot = this.on?.QLD.findIndex((m) => m.name === tee.kicker) ?? -1
    this.tee = this.lined = { ...tee, slot: slot < 0 ? 6 : slot }
  }

  /** Lay a sheet of paper on the poster, or take it off. Call it after every render: the words may have changed size. */
  cover(kind: SheetKind | null, el: HTMLElement | null): void {
    const was = this.sheet
    this.sheet = kind && el ? { kind, el } : null
    const staged = this.stageFor(this.sheet)
    if (staged !== this.L.stage || (staged && was?.el !== el)) this.restage()
    else if (this.sheet) this.place()
  }

  // ---- Laying it out ----

  private part(name: string): HTMLElement {
    return this.root.querySelector<HTMLElement>(`.${name}`)!
  }

  private readonly resize = () => {
    if (this.dead) return
    this.L = this.lay()
    if (this.sheet) this.place()
  }

  private stageFor(sheet: { kind: SheetKind } | null): Stage {
    if (!sheet || this.root.dataset.mode === 'wide') return ''
    return sheet.kind === 'call' || sheet.kind === 'kick' ? sheet.kind : ''
  }

  private lay(): Layout {
    const { root } = this
    const W = (this.W = window.innerWidth)
    const H = (this.H = window.innerHeight)
    const D = (this.D = Math.min(3, window.devicePixelRatio || 1))
    const say = this.part('say')
    const l = layPoster(W, H, parseFloat(getComputedStyle(say).lineHeight) || 24)
    const switched = root.dataset.mode !== l.mode || root.hasAttribute('data-small') !== l.small || root.hasAttribute('data-big') !== l.big
    root.dataset.mode = l.mode
    root.toggleAttribute('data-small', l.small)
    root.toggleAttribute('data-big', l.big)
    // The size of the type hangs off those, and the layout hangs off the size of the type.
    if (switched) return this.lay()

    const stage = this.stageFor(this.sheet)
    root.removeAttribute('data-tuck')
    if (stage) root.dataset.stage = stage
    else delete root.dataset.stage
    const band = this.part('band').style
    band.cssText = ''
    if (stage) this.setStage(l, stage)
    else if (l.mode === 'short') band.width = `${l.band.w}px`
    else Object.assign(band, { top: `${l.band.y}px`, height: `${l.band.h}px` })
    root.style.setProperty('--edge', `${Math.max(96, l.side - 18)}px`)
    root.style.setProperty('--side', `${Math.max(264, l.side + 60)}px`)

    const cry = this.part('cry').style
    cry.cssText = ''
    if (l.mode === 'wide') Object.assign(cry, this.W < STACK ? { right: '20px', top: `${l.headY + (this.W < 860 ? 87 : 75)}px` } : { right: '26px', top: `${l.headY - 27}px` })
    else if (l.mode === 'tall') Object.assign(cry, { right: '14px', top: `${l.band.y + (l.small || l.big ? 7 : -47)}px` })
    else Object.assign(cry, { left: `${l.band.x + 14}px`, right: '12px', bottom: '63px' })
    const verdict = this.part('slip').style
    verdict.cssText = ''
    if (l.mode === 'wide') Object.assign(verdict, { left: `${l.side + 14}px`, top: `${l.headY - 40}px` })
    else if (l.mode === 'tall') Object.assign(verdict, { left: '14px', bottom: `${H - l.band.y + l.row + 3}px` })
    else Object.assign(verdict, { left: '14px', bottom: '14px' })

    const w = Math.round(W * D)
    const h = Math.round(H * D)
    for (const c of [this.back.canvas, this.front.canvas, this.near.canvas]) {
      c.width = w
      c.height = h
    }
    this.far.canvas.width = w
    this.far.canvas.height = Math.max(1, Math.ceil((l.top + 4) * D))
    this.turf.canvas.width = Math.max(1, Math.round(l.fw * D))
    this.turf.canvas.height = Math.max(1, Math.round(l.fh * D))
    this.turf.setTransform(D, 0, 0, D, -l.fx * D, -l.fy * D)
    paintTurf(this.turf, l, this.night.wet)
    this.fill(l)
    this.redo = true
    return l
  }

  /**
   * The poster is set again for a call on a phone. The whole field, in-goals and all, gets a window of
   * its own and the words take what's left. Measured, not guessed: the field is as big as the words on
   * this call allow.
   */
  private setStage(l: Layout, stage: Exclude<Stage, ''>): void {
    const { W, H, root } = this
    const { el } = this.sheet!
    const { small, big } = l
    const band = this.part('band')
    const inner = el.querySelector<HTMLElement>('.in')!
    const st = el.style
    st.cssText = ''
    l.stage = stage
    l.row = 0
    l.side = 0
    l.fence = big ? 9 : 5
    l.apron = big ? 5 : 2
    const edge = l.fence + l.apron
    if (l.mode === 'tall') {
      l.top = big ? 74 : small ? 34 : 44
      band.style.width = `${W}px`
      let bandH = band.offsetHeight
      let floor: number
      let room: number
      Object.assign(st, { left: '0', width: `${W}px` })
      if (stage === 'call') {
        const words = el.querySelector<HTMLElement>('.words')!
        const options = el.querySelector<HTMLElement>('.opts')!.offsetHeight
        const title = words.querySelector<HTMLElement>('h2')!
        title.style.removeProperty('font-size')
        const full = parseFloat(getComputedStyle(title).fontSize)
        const say = this.part('say')
        const inside = [...words.querySelectorAll<HTMLElement>('h2,p'), say]
        // The commentary goes under the options, or (on a phone) tucked under the clue. Whichever leaves more field.
        const fit = (tuck: boolean): number => {
          root.toggleAttribute('data-tuck', tuck)
          floor = H - (tuck ? 0 : bandH) - options
          room = floor - l.top - edge * 2 - 5
          words.style.height = 'auto'
          for (let s = room / LONG; ; s -= 0.05) {
            const x = Math.ceil(s * ACROSS + edge * 2 + 5)
            const w = `${W - x}px`
            words.style.width = w
            if (tuck) band.style.width = w
            // A long surname costs the title some size before it costs the field any.
            for (let z = full; z >= 16; z--) {
              title.style.setProperty('font-size', `${z}px`, 'important')
              if (title.scrollWidth <= title.clientWidth) break
            }
            const wide = W - x >= (big ? 240 : 126) && inside.every((e) => e.scrollWidth <= e.clientWidth)
            if ((wide && words.offsetHeight + (tuck ? band.offsetHeight : 0) <= floor) || s < 0.9) {
              l.edgeR = x
              return (l.s = s)
            }
          }
        }
        const under = fit(false)
        if (!big && fit(true) > under * 1.04) {
          Object.assign(band.style, { top: `${floor! - band.offsetHeight}px`, left: `${l.edgeR}px`, width: `${W - l.edgeR}px` })
          words.style.height = `${floor! - band.offsetHeight}px`
          bandH = 0
        } else {
          band.style.width = `${W}px`
          fit(false)
          words.style.height = `${floor!}px`
        }
        Object.assign(st, { top: '0', height: `${H - bandH}px` })
        const x = l.edgeR
        st.setProperty('--shape', `polygon(${x + 1}px 0,100% 0,100% 100%,0 99.4%,0 ${floor! + 1}px,${x - 1}px ${floor! - 1}px,${x + 2}px ${floor! * 0.5}px)`)
        l.fx = edge + 1
        el.dataset.from = 'right'
      } else {
        const h = inner.scrollHeight
        floor = H - bandH - h
        room = floor - l.top - edge * 2 - 4
        l.s = Math.min(room / LONG, (W - edge * 2 - 6) / ACROSS)
        l.edgeR = W
        l.fx = (W - l.s * ACROSS) / 2
        Object.assign(st, { top: `${floor}px`, height: `${h}px` })
        st.setProperty('--shape', 'polygon(0 3px,60% 0,100% 4px,100% 100%,0 99.4%)')
        el.dataset.from = 'bottom'
      }
      l.fw = l.s * ACROSS
      l.fh = l.s * LONG
      const slack = Math.max(0, room! - l.fh)
      l.stand = slack > 15
      l.fy = l.top + edge + (l.stand ? 0 : slack / 2)
      l.band = { x: 0, y: H - bandH, w: W, h: bandH }
      if (!band.style.top) band.style.top = `${l.band.y}px`
      l.headY = l.stand ? floor! - Math.max(0, slack - (big ? 40 : 24)) : l.band.y - 6
      l.headR = big ? 17 : 10
      const under = floor! - l.headY
      l.toads = stage === 'call' ? (l.stand && under >= 30 ? l.headY + under / 2 : 0) : small ? 1 : 0
      l.side = stage === 'kick' ? l.fx - edge : 0
    } else {
      let w = stage === 'kick' ? 270 : 372
      const fits = () => {
        Object.assign(st, { width: `${w}px`, top: '0', right: '0', height: `${H}px` })
        return inner.scrollHeight <= H
      }
      while (!fits() && w < W * 0.56) w += 8
      l.edgeR = W - w
      band.style.width = `${l.edgeR}px`
      const bandH = Math.max(52, band.offsetHeight)
      const room = H - bandH - edge * 2 - 4
      l.top = 0
      l.s = Math.min(room / ACROSS, (l.edgeR - edge * 2 - 6) / LONG)
      l.fw = l.s * LONG
      l.fh = l.s * ACROSS
      l.fx = (l.edgeR - l.fw) / 2
      l.fy = edge + 2
      const y = l.fy + l.fh + edge
      l.band = { x: 0, y: y + Math.max(0, H - y - bandH) / 2, w: l.edgeR, h: bandH }
      band.style.top = `${l.band.y}px`
      l.headY = y
      st.setProperty('--shape', 'polygon(0 0,100% 0,100% 100%,3px 100%,1px 52%)')
      el.dataset.from = 'right'
    }
    l.man = manSize(l)
  }

  /** Into the window and back out again: the field slides there, quickly, and never leaves the page. */
  private restage(): void {
    const was = this.L
    const l = (this.L = this.lay())
    if (this.sheet && !l.stage) this.place()
    if (still() || was.mode !== l.mode) return
    const k = was.s / l.s
    const frames = [
      { transformOrigin: '0 0', transform: `translate(${was.fx - l.fx * k}px,${was.fy - l.fy * k}px) scale(${k})` },
      { transformOrigin: '0 0', transform: 'none' },
    ]
    for (const { canvas } of [this.back, this.front]) {
      canvas.getAnimations().forEach((a) => a.cancel())
      canvas.animate(frames, { duration: 200, easing: 'cubic-bezier(.2,.8,.25,1)' })
    }
  }

  /** Lay the paper on whichever half the play isn't in. */
  private place(): void {
    const { L: l, W, H, sheet } = this
    if (l.stage || !sheet) return
    const { kind, el } = sheet
    const e = this.walk.event
    const live = e?.live
    const ball = live ? live.field - 50 : 0
    const away = kind === 'call' ? e?.decision?.away : undefined
    const right = away ? away.side === 'QLD' : live?.possession !== 'NSW'
    const behind = kind !== 'call' ? true : right ? ball > -18 : ball > 18
    const x = away && live ? clamp(live.field + (right ? 6 : -6), 3, 97) - 50 : ball
    const st = el.style
    const inner = el.querySelector<HTMLElement>('.in')!
    const scrolled = inner.scrollTop
    st.cssText = ''
    if (l.mode === 'wide') {
      const cap = kind === 'call' ? 610 : kind === 'kick' ? 480 : 520
      // Everyone with a part in it stays in view: the attack is up to seventeen metres behind the ball, the line and its fullback up to twenty-seven ahead.
      const edge = behind ? onPage(l, x - (right ? 17 : 27), 0)[0] : W - onPage(l, x + (right ? 27 : 17), 0)[0]
      st.width = `${kind === 'call' ? clamp(edge, 440, cap) : cap}px`
      st[behind ? 'left' : 'right'] = '0'
      el.dataset.from = behind ? 'left' : 'right'
      const want = inner.scrollHeight + 16
      if (kind === 'call' || kind === 'kick') {
        // In a short window it comes down over the words too, so every option shows without scrolling.
        const over = this.W < STACK && want > l.headY - 20
        const h = Math.min(want, (over ? H : l.headY) - 20)
        st.height = `${h}px`
        st.top = `${over ? (H - h) / 2 : Math.max(10, l.fy + (l.fh - h) / 2)}px`
      } else {
        const h = Math.min(want, H - 24)
        st.height = `${h}px`
        st.top = `${kind === 'half' ? Math.max(12, (H - h) / 2) : 12}px`
      }
    } else if (l.mode === 'tall') {
      const inset = l.big ? '6%' : '0'
      Object.assign(st, { left: inset, right: inset, bottom: '0' })
      st.height = `${Math.min(inner.scrollHeight + 14, H * (kind === 'half' ? 0.7 : 0.64))}px`
      el.dataset.from = 'bottom'
    } else {
      st.width = `${Math.min(400, W * 0.5)}px`
      st.left = '0'
      const want = inner.scrollHeight + 14
      st.height = `${Math.min(want, H)}px`
      st.top = `${Math.max(0, (H - want) / 2)}px`
      el.dataset.from = 'left'
    }
    inner.scrollTop = scrolled
  }

  /** Sell the tickets. The far stand is split the way the ground is; the near one is whoever's sitting near you. */
  private fill(l: Layout): void {
    const { W } = this
    const { blueCrowd } = this.night
    this.fans = []
    this.heads = []
    if (l.top > 12) {
      const r = l.mode === 'wide' ? 8.2 : l.big ? 9 : 6.4
      const x0 = l.mode === 'wide' ? l.fx - 6 : -4
      const x1 = l.mode === 'wide' ? l.fx + l.fw + 6 : W + 6
      let n = 0
      let row = 0
      for (let y = r * 1.1; y < l.top + r * 0.4; y += r * 1.55, row++) {
        for (let x = x0 + (row % 2) * r * 1.15; x < x1; x += r * 2.3, n++) {
          const blue = (x - x0) / (x1 - x0) > 1 - blueCrowd + (rnd(row + 3) - 0.5) * 0.05
          this.fans.push(aFan(n, x + (rnd(n) - 0.5) * 2, y, r, blue))
        }
      }
    }
    if (l.mode === 'short' || (l.stage && !l.stand)) return
    const r = l.headR
    const x1 = l.mode === 'wide' ? W - 236 : W
    let i = 0
    for (let x = l.mode === 'wide' ? l.side + 26 : r * 0.6; x < x1; x += r * (2.3 + rnd(i) * 0.5), i++) {
      this.heads.push(aHead(i, x, l.headY, r, rnd(i + 60) < blueCrowd))
    }
  }

  // ---- Printing it ----

  private toward(key: keyof Poster['ease'], to: number, rate: number, dt: number): void {
    const { ease } = this
    ease[key] = still() ? to : ease[key] + (to - ease[key]) * (1 - Math.exp(-dt * rate))
    if (Math.abs(ease[key] - to) < 0.002) ease[key] = to
  }

  private readonly frame = (now: number) => {
    this.raf = requestAnimationFrame(this.frame)
    const { walk, tee, L: l, ease } = this
    const e = walk.event
    if (!e) return
    // Everyone's standing about: thirty frames is plenty, and kinder to a phone.
    const busy = !!tee || walk.age < 1.6 || walk.ball.inFlight || walk.men.some((m) => m.speed > 0.05)
    if (!this.redo && now - this.stamp.front < (still() && !tee ? 120 : busy ? 0 : 30)) return
    this.stamp.front = now
    const dt = Math.min(0.12, (now - this.last) / 1000)
    this.last = now
    walk.step(dt)
    const t = still() ? 0 : now / 1000

    const { score } = e
    const mom = e.live?.momentum ?? 0
    const done = e.type === 'FULL_TIME'
    const maroonTry = e.type === 'TRY' && e.side === 'QLD'
    const cry = e.type === 'RALLY'
    const won = done && score.qld > score.nsw
    const good = isGood(e)
    const hot =
      (maroonTry && walk.age > 0.4) || cry || won ? 1
      : e.side === 'QLD' && (e.type === 'LINE_BREAK' || good) ? 0.62
      : e.type === 'TRY' || done ? 0
      : clamp(0.07 + mom / 260 + (walk.duel ? 0.2 : 0), 0.015, 0.42)
    const cold = (e.type === 'TRY' && e.side === 'NSW') || (e.side === 'NSW' && good) || (done && score.nsw > score.qld) ? 1 : clamp(0.05 - mom / 260, 0, 0.4)
    this.toward('mom', mom, 5, dt)
    this.toward('lift', hot, hot > ease.lift ? 9 : 3, dt)
    this.toward('blue', cold, 6, dt)
    this.toward('flood', (maroonTry && walk.age > 0.42) || won ? 1 : 0, won ? 3 : maroonTry ? 5.5 : 9, dt)
    this.toward('kick', tee ? 1 : 0, 9, dt)
    this.toward('plan', this.clip?.planning ? 1 : 0, 10, dt)
    // Two converted tries down with ten to go, and there's a car park to think about.
    const lost = e.minute >= TRAFFIC.minute && score.qld - score.nsw >= TRAFFIC.margin
    this.toward('gone', lost ? clamp((e.minute - TRAFFIC.minute + 2) / 12, 0, 0.92) : 0, 0.8, dt)

    for (const side of ['QLD', 'NSW'] as const) {
      const v = side === 'QLD' ? score.qld : score.nsw
      const mown = this.score[side]
      if (mown.was !== null && mown.was !== v) mown.at = now
      mown.was = v
    }

    const cheer = ease.lift > 0.5 || ease.blue > 0.5
    const mid = (v: number) => v > 0.004 && v < 0.996
    const turning =
      maroonTry || cry || mid(ease.flood) || mid(ease.kick) || mid(ease.plan) ||
      now - Math.max(this.score.QLD.at, this.score.NSW.at) < 1700 || Math.abs(ease.mom - mom) > 2
    if (this.redo || now - this.stamp.back > (turning ? 0 : cheer ? 60 : 110)) {
      this.stamp.back = now
      this.printGround(e, now, t, dt, { maroonTry, cry, won, cheer })
    }
    this.printMen(e, now, t, dt, { maroonTry, done, won, good, lined: ease.kick > 0.02 })
    if (won && this.clip?.shield) {
      const [x, y] = l.up ? onPage(l, 5.5, 4) : onPage(l, 0, -1)
      const k = l.s / (l.mode === 'wide' ? 10.4 : 8.4)
      paintShield(this.front, x, y - l.man * 1.05 - 104 * k + Math.sin(t * 3) * 3, k)
    }
    if (this.night.wet && !still()) paintRain(this.front, this.W, this.H, t)

    const party = (maroonTry && walk.age > 0.4) || won || cry
    if (this.redo || now - this.stamp.near > (party || cheer || now - this.set.at < 320 ? 33 : 90)) {
      this.stamp.near = now
      this.printStand(e, now, t, party)
    }
    this.front.drawImage(this.near.canvas, 0, 0, this.W, this.H)
    if (l.mode === 'short') this.printMoon(this.front, e, dt)
    this.redo = false
  }

  private printGround(e: MatchEvent, now: number, t: number, dt: number, is: { maroonTry: boolean; cry: boolean; won: boolean; cheer: boolean }): void {
    const { back: c, L: l, W, H, D, ease, walk } = this
    const { fx, fy, fw, fh, fence, apron } = l
    const grass = this.night.wet ? GRASS.wet : GRASS.dry
    c.setTransform(D, 0, 0, D, 0, 0)
    c.fillStyle = INK.deep
    c.fillRect(0, 0, W, H)
    if (l.top > 12) {
      if (this.redo || now - this.stamp.far > (is.cheer ? 60 : 125)) {
        this.stamp.far = now
        const q = this.far
        q.setTransform(D, 0, 0, D, 0, 0)
        q.fillStyle = INK.deep
        q.fillRect(0, 0, W, l.top + 4)
        for (const p of this.fans) if (!p.blue || p.keen >= ease.gone) fan(q, p, p.blue ? ease.blue : ease.lift, t)
      }
      c.drawImage(this.far.canvas, 0, 0, W, l.top + 4)
    }

    // The fence: Maroon pushes from Queensland's end, Blue from the other. Where they meet is the momentum.
    const ox = fx - apron - fence
    const oy = fy - apron - fence
    const ow = fw + (apron + fence) * 2
    const oh = fh + (apron + fence) * 2
    const u = (clamp(ease.mom, -100, 100) + 100) / 200
    c.fillStyle = INK.blue
    c.fillRect(ox, oy, ow, oh)
    c.fillStyle = INK.rose
    if (l.up) {
      const y = oy + oh * (1 - u)
      poly(c, ox, oy + oh, ox, y + fence, ox + fence / 2, y - fence * 1.2, ox + fence, y + fence, ox + ow - fence, y + fence, ox + ow - fence / 2, y - fence * 1.2, ox + ow, y + fence, ox + ow, oy + oh)
    } else {
      const x = ox + ow * u
      poly(c, ox, oy, x - fence, oy, x + fence * 1.2, oy + fence / 2, x - fence, oy + fence, x - fence, oy + oh - fence, x + fence * 1.2, oy + oh - fence / 2, x - fence, oy + oh, ox, oy + oh)
    }
    c.fill()
    c.fillStyle = grass.goal
    c.fillRect(fx - apron, fy - apron, fw + apron * 2, fh + apron * 2)
    c.drawImage(this.turf.canvas, fx, fy, fw, fh)

    c.save()
    c.beginPath()
    c.rect(fx, fy, fw, fh)
    c.clip()
    this.printScore(c, e, now)
    if (ease.plan > 0.01) this.printPlan(c)
    // A try, and the whole ground turns gold.
    if (is.maroonTry && walk.age < 0.5) this.floodFrom = onPage(l, 54, clamp(walk.ball.z, -31, 31))
    else if (is.won && ease.flood < 0.02) this.floodFrom = onPage(l, 0, 4)
    if (ease.flood > 0.004) {
      const far = Math.hypot(fw, fh) * 1.05 * ease.flood
      const edge: number[] = []
      for (let i = 0; i < 26; i++) {
        const a = (i / 26) * TAU
        const r = far * (0.93 + rnd(i) * 0.1)
        edge.push(this.floodFrom[0] + Math.cos(a) * r, this.floodFrom[1] + Math.sin(a) * r)
      }
      c.fillStyle = INK.sun
      poly(c, ...edge)
      c.fill()
    }
    if (is.won && ease.flood > 0.5) {
      for (const side of l.up ? (['NSW'] as const) : (['QLD', 'NSW'] as const)) {
        const s = side === 'QLD' ? -1 : 1
        const [x, y, w, h] = patch(l, s * 47, l.up ? -29 : -25, s * (l.up ? 14 : 11), l.up ? 29 : 25)
        const bw = Math.min(w, h * 1.3)
        const bh = l.up ? h : h * 0.82
        c.fillStyle = side === 'QLD' ? INK.maroon : '#D8931A'
        lay(c, String(side === 'QLD' ? e.score.qld : e.score.nsw), x + (w - bw) / 2, y + (h - bh) / 2, bw, bh, { gap: 9 })
      }
    }
    paintLines(c, l)
    if (is.maroonTry && walk.age > 0.45) this.printTry(c, e)
    if (is.cry) this.printCry(c)
    if (this.grain) {
      c.fillStyle = this.grain
      c.fillRect(fx, fy, fw, fh)
    }
    c.restore()

    // Quiet captions for the two big numbers.
    const loud = ease.flood > 0.5
    const names = l.small || l.stage || (!l.up && l.fw < 420) ? ['QLD', 'NSW'] : ['Queensland', 'New South Wales']
    const capQ = names[0] + (loud ? ` ${e.score.qld}` : '')
    const capN = names[1] + (loud ? ` ${e.score.nsw}` : '')
    c.fillStyle = loud ? INK.ink : INK.paper
    c.font = `${loud ? 850 : 750} 19px ${PRINT}`
    c.textAlign = 'left'
    c.textBaseline = 'alphabetic'
    if (l.up) {
      c.fillText(capQ, ...onPage(l, -48.4, -32))
      c.textBaseline = 'top'
      c.fillText(capN, ...onPage(l, 47, -32))
    } else {
      c.fillText(capQ, ...onPage(l, -48.6, 32.4))
      c.textAlign = 'right'
      c.fillText(capN, ...onPage(l, 48.6, 32.4))
    }
    paintCorners(c, l)
    paintPosts(c, l, -1)
    if (ease.kick < 0.5) paintPosts(c, l, 1)
    if (l.mode !== 'short') this.printMoon(c, e, dt)
  }

  /** The score, mown into the grass. A new one is cut in gold or blue, then settles. */
  private printScore(c: Ctx, e: MatchEvent, now: number): void {
    const { L: l } = this
    const mown = (this.night.wet ? GRASS.wet : GRASS.dry).mown
    for (const side of ['QLD', 'NSW'] as const) {
      const a = (now - this.score[side].at) / 1000
      const fresh = still() ? 0 : clamp(1.5 - a, 0, 1)
      const s = side === 'QLD' ? -1 : 1
      const [x, y, w, h] = patch(l, s * 47, l.up ? -29 : -25, s * 4.5, l.up ? 29 : 25)
      const digits = String(side === 'QLD' ? e.score.qld : e.score.nsw)
      const bh = l.up ? h * 0.84 : h
      const bw = Math.min(w * 0.92, (digits.length === 1 ? 0.64 : 1.24) * bh * (l.up ? 1.05 : 0.82))
      const z = still() ? 1 : 1 + clamp(0.3 - a, 0, 0.3) * 0.5
      c.save()
      c.translate(x + w / 2, y + h / 2)
      c.scale(z, z)
      c.fillStyle = mown
      lay(c, digits, -bw / 2, -bh / 2, bw, bh, { gap: 9 })
      if (fresh > 0) {
        c.globalAlpha = fresh
        c.fillStyle = side === 'QLD' ? INK.sun : INK.blue
        lay(c, digits, -bw / 2, -bh / 2, bw, bh, { gap: 9 })
      }
      c.restore()
    }
  }

  /** The plan on the grass while he's got it open: where we're going, and how the Blues are covering it. */
  private printPlan(c: Ctx): void {
    const { L: l, clip, ease } = this
    if (!clip) return
    const lanes: Array<[Channel, number, number]> = [['LEFT', -34, -11.4], ['MIDDLE', -11.4, 11.4], ['RIGHT', 11.4, 34]]
    for (const [id, z0, z1] of lanes) {
      const m = (z0 + z1) / 2
      const points = clip.cover[id]
      c.globalCompositeOperation = 'multiply'
      c.globalAlpha = ease.plan * clamp(0.18 + points * 0.1, 0.05, 0.62)
      c.fillStyle = INK.blue2
      c.fillRect(...patch(l, 6, z0 + 0.5, 50, z1 - 0.5))
      c.globalCompositeOperation = 'source-over'
      if (clip.plan.focus === id || clip.plan.focus === 'BALANCED') {
        const at = (x: number, z: number) => onPage(l, x, z)
        c.globalAlpha = ease.plan * 0.95
        c.fillStyle = INK.sun
        poly(c, ...at(-14, m - 3), ...at(4, m - 3), ...at(4, m - 7), ...at(17, m), ...at(4, m + 7), ...at(4, m + 3), ...at(-14, m + 3))
        c.fill()
      }
      c.globalAlpha = 1
    }
  }

  /** How the Blues are set on each side, over the top of everybody so it can always be read. */
  private printCover(c: Ctx): void {
    const { L: l, clip, ease } = this
    if (!clip) return
    c.globalAlpha = ease.plan
    for (const [id, z] of [['LEFT', -22.7], ['MIDDLE', 0], ['RIGHT', 22.7]] as const) {
      const [x, y] = onPage(l, l.small && id === 'MIDDLE' ? 22 : 33, z)
      this.tag(c, coverWord(clip.cover[id]), x, y, { size: l.mode === 'wide' ? 19 : 14, fill: INK.navy, ink: INK.paper })
    }
    c.globalAlpha = 1
  }

  private printTry(c: Ctx, e: MatchEvent): void {
    const { L: l } = this
    const at = this.walk.age - 0.45
    const each = (i: number) => (still() ? 1 : clamp((at - i * 0.1) / 0.16, 0, 1))
    const who = e.attacker ? this.called(e.attacker.id, e.attacker.name) : ''
    const [x0, y0] = onPage(l, -49, 0)
    c.fillStyle = INK.maroon
    if (l.up) {
      const y1 = onPage(l, 28, 0)[1]
      const h = y0 - y1
      lay(c, 'TRY', l.fx + l.fw * 0.05, y1 + h * 0.02, l.fw * 0.9, h * 0.66, { wild: 1, each })
      if (at > 0.35) fitText(c, who, l.fx + l.fw / 2, y1 + h * 0.84, l.fw * 0.86, h * 0.22)
    } else {
      const w = onPage(l, 33, 0)[0] - x0
      lay(c, 'TRY', x0, l.fy + l.fh * 0.07, w, l.fh * 0.6, { wild: 1, each })
      if (at > 0.35) fitText(c, who, x0 + w / 2, l.fy + l.fh * 0.815, w * 0.95, l.fh * 0.19)
    }
  }

  private printCry(c: Ctx): void {
    const { fx, fy, fw, fh, up } = this.L
    const { age } = this.walk
    const each = (i: number) => (still() ? 1 : clamp((age - i * 0.05) / 0.14, 0, 1))
    c.fillStyle = INK.sun
    if (up) {
      lay(c, 'QUEENS', fx + fw * 0.04, fy + fh * 0.2, fw * 0.92, fh * 0.28, { wild: 1.2, each })
      lay(c, 'LANDER!', fx + fw * 0.04, fy + fh * 0.52, fw * 0.92, fh * 0.28, { wild: 1.2, each: (i) => each(i + 6) })
    } else lay(c, 'QUEENSLANDER!', fx + fw * 0.035, fy + fh * 0.24, fw * 0.93, fh * 0.52, { wild: 1.2, each })
  }

  /** Nought to eighty, from one end of the stand to the other. */
  private printMoon(c: Ctx, e: MatchEvent, dt: number): void {
    const { L: l } = this
    const to = clamp(e.minute, 0, 80) / 80
    this.moonAt = this.moonAt === null || still() ? to : this.moonAt + (to - this.moonAt) * (1 - Math.exp(-Math.max(dt, 0.1) * 3))
    const r = l.mode === 'wide' ? 25 : l.big ? 30 : l.mode === 'short' ? 21 : l.small ? (l.stage ? 15 : 16.5) : l.stage ? 19 : 20
    const x = l.mode === 'wide' ? onPage(l, -50 + 100 * this.moonAt, 0)[0] : l.mode === 'short' ? l.band.x + (l.stage ? 32 : 36) : lerp(r + 10, l.edgeR - r - 10, this.moonAt)
    const y = l.mode === 'short' ? l.band.y + (l.stage ? 27 : 30) : l.top / 2 + (l.mode === 'wide' ? 1 : 0)
    this.moon = { x, r }
    paintMoon(c, x, y, r, e.minute)
  }

  private printMen(e: MatchEvent, now: number, t: number, dt: number, is: { maroonTry: boolean; done: boolean; won: boolean; good: boolean; lined: boolean }): void {
    const { front: c, L: l, W, H, D, walk, ease, tee } = this
    const { ball } = walk
    const h = l.man
    c.setTransform(D, 0, 0, D, 0, 0)
    c.clearRect(0, 0, W, H)

    // For a shot at goal everyone lines up for it, whatever the play was doing.
    const set = tee ?? this.lined
    const kx = set ? 50 - Math.min(set.metresOut + (set.conversion ? 2 : 0), 46) : 26
    const kz = set?.from === 'LEFT' ? -19 : set?.from === 'RIGHT' ? 19 : 0
    const swing = tee?.read(now) ?? null
    const men = walk.men.map((m): Drawn => {
      const o: Drawn = { ...m, sx: 0, sy: 0, tired: m.side === 'QLD' && (this.clip?.energy[m.slot] ?? 100) < 30 }
      if (set && ease.kick > 0.001) {
        const his = m.side === 'QLD' && m.slot === set.slot
        const x = m.side === 'NSW' ? 52.5 : his ? kx - 0.6 : kx - 9 - (m.slot % 5) * 2
        const z = m.side === 'NSW' ? (m.slot - 6) * 4.5 : his ? kz - 0.7 : m.z
        Object.assign(o, { x: lerp(m.x, x, ease.kick), z: lerp(m.z, z, ease.kick), pose: his && swing?.flight ? 'kick' : 'stand', hasBall: false, heading: m.side === 'NSW' ? Math.PI : 0 })
      }
      ;[o.sx, o.sy] = onPage(l, o.x, o.z)
      return o
    })

    // A man is wrapped up from the moment they reach him, not once everybody has stopped.
    const carrier = men.find((m) => m.hasBall)
    const gap = (m: Drawn) => Math.hypot(m.x - carrier!.x, m.z - carrier!.z)
    const caught = !!carrier && !tee && (carrier.pose === 'down' || (walk.age > 0.12 && HITS.has(e.type)))
    const holding = caught
      ? men.filter((m) => m.side !== carrier.side && gap(m) < (m.pose === 'tackle' ? 4 : 2.3)).sort((a, b) => gap(a) - gap(b)).slice(0, 3)
      : []
    for (const m of holding) m.held = true
    const free = men.filter((m) => !m.held)
    this.elbowRoom(free, h, holding.length ? carrier! : null)
    free.sort((a, b) => a.sy - b.sy)

    const astray = !!carrier && Math.hypot(ball.x - carrier.x, ball.z - carrier.z) > 4
    const inAir = ball.inFlight || astray
    if (inAir && carrier) carrier.hasBall = false
    const loose = inAir || !carrier || Math.hypot(ball.x - carrier.x, ball.z - carrier.z) > 1.5

    // A gold sun sits under whoever's got it.
    if (!tee && carrier && !inAir) {
      c.fillStyle = ease.flood > 0.3 ? INK.paper : INK.sun
      c.beginPath()
      c.ellipse(carrier.sx, carrier.sy - h * 0.03, h * 0.62, h * 0.385, 0, 0, TAU)
      c.fill()
    }
    const { duel } = walk
    const pair = duel && !tee ? [duel.runner, duel.last].map((w) => men.find((m) => m.side === w.side && m.slot === w.slot)!) : null
    if (pair) this.printDuel(c, pair, h)
    c.fillStyle = 'rgba(43,20,32,.28)'
    for (const m of free) {
      if (holding.length && m === carrier) continue
      c.beginPath()
      c.ellipse(m.sx, m.sy, h * (m.pose === 'dive' || m.pose === 'down' ? 0.5 : 0.27), h * 0.085, 0, 0, TAU)
      c.fill()
    }
    if (tee && swing && !swing.flight) this.printAim(c, tee, kx, kz, swing.aim)
    this.visitor.draw(c, l, ball.x, dt, t, ease.flood > 0.1 || !!tee || e.type === 'KICKOFF' || is.done)
    const attacking = e.live?.possession
    for (const m of free) {
      if (holding.length && m === carrier) knot(c, m, holding, m.sx, m.sy, h * 1.12, l.up)
      else man(c, m, m.sx, m.sy, h, t, { up: l.up, defending: m.side !== attacking })
    }

    if (!tee && loose) {
      const [x, y] = onPage(l, ball.x, ball.z)
      const lift = ball.height * l.s * (ball.height > 2 ? 0.34 : 0.9)
      if (ball.inFlight && !still()) {
        this.trail.push([x, y - lift])
        if (this.trail.length > 46) this.trail.shift()
        c.fillStyle = INK.paper
        this.trail.forEach(([a, b], i) => {
          if (i % 5 !== this.trail.length % 5) return
          c.globalAlpha = (0.75 * i) / this.trail.length
          c.beginPath()
          c.arc(a, b, 2.1, 0, TAU)
          c.fill()
        })
        c.globalAlpha = 1
      } else this.trail = []
      paintBall(c, x, y, lift, Math.max(4, h * 0.11) * (1 + ball.height / 13), ball.inFlight ? t * 9 : -0.4)
    }

    const size = l.mode === 'wide' ? 15 : 14
    const colours = (m: Drawn) => ({ fill: m.side === 'QLD' ? INK.maroon : INK.blue, ink: m.side === 'QLD' ? INK.paper : INK.ink })
    if (ease.plan > 0.01) this.printCover(c)
    else if (pair) {
      const higher = pair[1].sy <= pair[0].sy + 4 ? pair[1] : pair[0]
      for (const m of pair) this.tag(c, m.name, m.sx, m === higher ? m.sy - h * 1.14 : m.sy + size * 1.15, { size, ...colours(m) })
    } else if (carrier && !tee && !is.done && !is.maroonTry) {
      const theirs = e.type === 'TRY'
      const under = h * (holding.length ? 0.24 : 0.1)
      const fits = carrier.sy + under + size * (theirs ? 1.9 : 1.5) < l.fy + l.fh + (l.up ? 0 : 6)
      const y = fits ? carrier.sy + under + size * 0.95 : carrier.sy - h * (holding.length ? 1.45 : 1.12)
      this.tag(c, (theirs ? 'Try, ' : '') + carrier.name, carrier.sx, y, { size: theirs ? size * 1.35 : size, ...colours(carrier) })
    }

    if (tee && swing && is.lined) this.printShot(c, tee, swing, kx, kz)
    if (!tee && SHOTS.has(e.type) && walk.age > THERE) {
      const dir = e.side === 'QLD' ? 1 : -1
      paintFlags(c, l, dir, 6.2, is.good, still() ? 1 : walk.age - THERE)
      const [x, y] = onPage(l, dir * 50, 0)
      this.tag(c, is.good ? 'Good' : 'No good', l.up ? x : x - dir * h * 1.4, l.up ? y + dir * h * 0.9 : y, { size: size * 1.2 })
    }
  }

  /** Men in a ruck stand on top of each other in the data. On paper they're nudged until each one reads. */
  private elbowRoom(men: Drawn[], h: number, wrapped: Drawn | null): void {
    // Arms up takes more room than a ruck does.
    const party = this.walk.event?.type === 'TRY' || this.walk.event?.type === 'FULL_TIME'
    const { L: l } = this
    const ex = h * (party ? 0.8 : 0.56)
    const ey = h * (party ? 0.6 : 0.46)
    for (let n = 0; n < (party ? 9 : 5); n++) {
      for (let i = 0; i < men.length; i++) {
        for (let j = i + 1; j < men.length; j++) {
          const a = men[i]
          const b = men[j]
          const wide = wrapped && (a === wrapped || b === wrapped) ? 1.45 : 1
          const dx = (b.sx - a.sx) / ex / wide
          const dy = (b.sy - a.sy) / ey / wide
          const d = Math.hypot(dx, dy)
          if (d >= 1) continue
          const push = (1 - d) * 0.5
          const ux = d > 0.01 ? dx / d : 1
          const uy = d > 0.01 ? dy / d : 0
          // The man with the ball gives the least ground.
          const give = a.hasBall ? 0.3 : b.hasBall ? 1.7 : 1
          a.sx -= ux * push * ex * give
          a.sy -= uy * push * ey * give
          b.sx += ux * push * ex * (2 - give)
          b.sy += uy * push * ey * (2 - give)
        }
      }
      // Nobody ends up in row three.
      for (const m of men) {
        m.sx = clamp(m.sx, l.fx + h * 0.2, l.fx + l.fw - h * 0.2)
        m.sy = clamp(m.sy, l.fy + h * (party ? 0.8 : 0.4), l.fy + l.fh)
      }
    }
  }

  private printDuel(c: Ctx, [runner, last]: Drawn[], h: number): void {
    c.strokeStyle = INK.sun
    c.lineWidth = 3
    c.lineCap = 'round'
    c.setLineDash([0.1, 8])
    c.beginPath()
    c.moveTo(runner.sx, runner.sy)
    c.lineTo(last.sx, last.sy)
    c.stroke()
    c.setLineDash([])
    c.lineWidth = 2.5
    c.beginPath()
    c.ellipse(last.sx, last.sy - h * 0.03, h * 0.6, h * 0.37, 0, 0, TAU)
    c.stroke()
  }

  // ---- Striking it: the posts stand up at the end of the field and the aim swings across them. ----

  /** Pixels to one unit of aim. */
  private get unit(): number {
    const { L: l } = this
    return (0.95 * (l.up ? l.fw : l.fh)) / 2 / 142
  }

  private aimed(tee: Tee, aim: number): [number, number] {
    const [x, y] = onPage(this.L, 50, 0)
    const off = (aim - tee.posts) * this.unit
    return this.L.up ? [x + off, y] : [x, y + off]
  }

  private printAim(c: Ctx, tee: Tee, kx: number, kz: number, aim: number): void {
    const { L: l } = this
    const [x, y] = onPage(l, kx, kz)
    const [ax, ay] = this.aimed(tee, aim)
    const w = Math.max(5, l.s)
    c.save()
    c.globalAlpha = this.ease.kick
    c.fillStyle = INK.sun
    if (l.up) poly(c, x, y, ax - w, ay, ax + w, ay)
    else poly(c, x, y, ax, ay - w, ax, ay + w)
    c.fill()
    c.strokeStyle = INK.ink
    c.lineWidth = 1.6
    c.lineJoin = 'round'
    c.stroke()
    c.restore()
  }

  private printShot(c: Ctx, tee: Tee, swing: ReturnType<Tee['read']>, kx: number, kz: number): void {
    const { L: l, ease } = this
    const q = this.unit
    const room = l.up ? l.fy + 8 * l.s - 4 : l.mode === 'short' ? 8 * l.s + 6 : 8 * l.s + l.side * 0.92
    const [tx, ty] = onPage(l, kx, kz)
    const r = Math.max(5, l.man * 0.14)
    c.save()
    c.globalAlpha = ease.kick
    paintPosts(c, l, 1, { half: tee.half * q, thick: tee.half * tee.paint * q, bar: room * 0.3, long: room * lerp(0.4, 1, ease.kick) })
    const f = swing.flight
    if (!f) {
      ballShape(c, tx, ty, r, -1.2)
      const [ax, ay] = this.aimed(tee, swing.aim)
      c.fillStyle = INK.sun
      c.strokeStyle = INK.ink
      c.lineWidth = 2
      c.beginPath()
      c.arc(ax, ay, r * 1.15, 0, TAU)
      c.fill()
      c.stroke()
    } else {
      // Off the paint: it gets to the upright, then goes in or stays out.
      const post = f.strike === 'POST'
      const t = still() ? 1 : f.t
      const reach = post ? Math.min(1, t / 0.75) : t
      const side = f.aim < tee.posts ? -1 : 1
      const after = post ? Math.max(0, (t - 0.75) / 0.25) : 0
      const aim = f.aim + (f.made ? -side : side) * after * tee.half * 0.9
      const [ax, ay] = this.aimed(tee, reach < 1 ? f.aim : aim)
      const beyond = room * 0.62
      const x = lerp(tx, ax + (l.up ? 0 : beyond), reach)
      const y = lerp(ty, ay - (l.up ? beyond : 0), reach)
      const high = Math.sin(Math.PI * reach * 0.86)
      paintBall(c, x, y, high * l.s * (l.up ? 3 : 5), r * (1 + high * 1.3), t * 12)
      if (f.t >= 1) {
        paintFlags(c, l, 1, 12, f.made, 1)
        const [mx, my] = onPage(l, 50, 0)
        this.tag(c, verdictOf(f.strike, f.made), l.up ? mx : mx - l.man * 2.8, l.up ? my + l.man * 1.6 : my, { size: l.mode === 'wide' ? 26 : 20 })
      }
    }
    c.restore()
  }

  /** A name on a slip of paper, kept on the page and off the moon. */
  private tag(c: Ctx, text: string, x: number, y: number, { fill = INK.paper, ink = INK.ink, size = 15 } = {}): void {
    const { L: l, moon } = this
    c.font = `800 ${size}px ${PRINT}`
    const w = c.measureText(text).width + size * 0.95
    const h = size * 1.5
    const tight = l.small && !l.stage
    const lo = tight ? l.fx - 9 : 4
    const hi = tight ? l.fx + l.fw + 9 : l.edgeR - 4
    x = clamp(x, lo + w / 2, Math.max(lo + w / 2, hi - w / 2))
    y = Math.max(y, h / 2 + 3)
    if (l.stage && l.up && y - h / 2 < l.top && Math.abs(x - moon.x) < w / 2 + moon.r + 6) x = moon.x + (moon.x < l.edgeR / 2 ? 1 : -1) * (moon.r + 7 + w / 2)
    paintSlip(c, text, x, y, { fill, ink, size })
  }

  /** The near stand: their backs carry the words. */
  private printStand(e: MatchEvent, now: number, t: number, party: boolean): void {
    const { near: c, L: l, W, H, D, ease } = this
    c.setTransform(D, 0, 0, D, 0, 0)
    c.clearRect(0, 0, W, H)
    if (l.mode === 'short' && !l.stage) {
      c.fillStyle = INK.hole
      poly(c, l.band.x + 6, 0, W, 0, W, H, l.band.x + 2, H)
      c.fill()
    } else {
      for (const p of this.heads) head(c, p, l.headY, t, ease.lift, ease.blue)
      c.fillStyle = INK.hole
      if (l.stage) c.fillRect(0, l.headY, W, H)
      else {
        poly(c, 0, l.headY + 3, W * 0.3, l.headY, W * 0.7, l.headY + 4, W, l.headY + 1, W, H, 0, H)
        c.fill()
      }
    }
    this.printCreatures(c, e, now, party)
  }

  private printCreatures(c: Ctx, e: MatchEvent, now: number, party: boolean): void {
    const { L: l, set } = this
    const live = e.live
    if (!live || (l.stage && !l.toads)) return
    // On its side a phone has one strip for the words and the tackle count. A long line needs all of it.
    const { root } = this
    if (l.mode === 'short' && (root.hasAttribute('data-vlong') || root.classList.contains('replay') || (this.W <= 640 && root.hasAttribute('data-long')))) return
    const side = live.possession
    const n = clamp(live.tackle, 0, 6)
    if (side !== set.side || n !== set.n) Object.assign(set, { side, n, at: now })
    const fresh = still() ? 1 : clamp((now - set.at) / 200, 0, 1)
    const one = (who: Side, i: number, x: number, y: number, k: number) => {
      const on = who === side && i < n
      const ours = party && who === 'QLD'
      const newest = on && i === n - 1
      const hop = ours && !still() ? Math.abs(Math.sin(now / 150 + i * 0.8)) * 26 * k : newest ? Math.sin(fresh * Math.PI) * 12 * k : 0
      ;(who === 'QLD' ? toad : roach)(c, x, y - hop, k * (newest ? 0.86 + 0.14 * fresh : 1), ours || on, on && i === 5)
    }
    const column = l.mode === 'wide' || (l.big && !l.stage)
    if (column || (l.small && l.stage !== 'call')) {
      // One column each side of the field, counting up.
      const gap = column ? Math.min(l.fh / 6, l.side * 0.92) : l.fh / 6.4
      const k = column ? Math.min(gap / 108, (l.side - 16) / 112) : (l.side - 5) / 104
      // Clear of the match's name in the corner above.
      const y = l.fy + l.fh / 2 + gap * 2.5 + (l.mode === 'wide' ? clamp(gap * 0.12, 6, 14) : 0)
      for (let i = 0; i < 6; i++) {
        one('QLD', i, l.side / 2, y - i * gap, k)
        // The posts need the room when there's a shot on.
        if (l.up || this.ease.kick < 0.3) one('NSW', i, this.W - l.side / 2, y - i * gap, k)
      }
      return
    }
    const tall = l.mode === 'tall'
    const k = tall ? 0.29 : 0.27
    const gap = tall ? Math.min(l.big ? 52 : 28.5, (l.edgeR - 14) / 6) : (l.band.w - 26) / 6
    const x = tall ? 28 : l.band.x + 14 + gap / 2
    const y = tall ? l.toads || l.band.y - 22 : 102
    for (let i = 0; i < 6; i++) one(side, i, x + i * gap, y, k)
  }
}

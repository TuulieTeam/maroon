import type { Side } from '../../engine'
import { planScene } from '../ground/play'
import type { Pose } from '../ground/play'
import { toad } from './creatures'
import type { Ctx } from './cut'
import { TAU, canvas2d, clamp, lerp, makeGrain, poly, rnd, still } from './cut'
import { GRASS, INK, PRINT } from './ink'
import { onPage } from './layout'
import type { Layout } from './layout'
import { lay } from './letters'
import { ballShape, man } from './men'
import type { Drawn } from './men'
import { Visitor, paintLines, paintMoon, paintPosts, paintRain, paintShield, paintSlip, paintTurf } from './props'
import type { Night, Sheet, Show, View } from './show'
import { aFan, aHead, fan, head } from './stand'
import type { Fan, Head } from './stand'

type Of<M extends Show['mode']> = Extract<Show, { mode: M }>

/** Standing about is done on twos, the way the studios did it: a dozen drawings a second. */
const TWOS = 83
/** The first toad of the night, and how long till the next. */
const TOAD = { first: 14, every: 47, hop: 0.76 }

const front = (side: Side, i: number) => (side === 'QLD' ? 0.06 : -0.06) + Math.PI / 2 + (i % 2 ? 0.12 : -0.12)

/** A man who isn't in a match, so all he needs is a jumper and something to do. */
const figure = (side: Side, slot: number, number: number, pose: Pose = 'stand', heading = front(side, slot)): Drawn => ({
  side, slot: slot % 13, number, name: '', x: 0, z: 0, speed: 0, heading, pose, hasBall: false, stride: 0, sx: 0, sy: 0, tired: false,
})

const ease = (t: number) => 1 - (1 - clamp(t, 0, 1)) ** 3

/**
 * The poster behind every screen that isn't the match. Same scissors, same ink. Each screen says what
 * it wants (`Show`) and which part of the window it's leaving clear (`View`), and this prints it: a back
 * plate that only changes when something on it does, and the men in front.
 */
export class Backdrop {
  private readonly back: Ctx
  private readonly front: Ctx
  private readonly grain: CanvasPattern | null
  private readonly birds: Visitor[]
  private night: Night = { blueCrowd: 0.2, wet: false, gulls: false }
  private show: Show | null = null
  private view: View = { x: 0, y: 0, w: 0, h: 0 }
  private W = 0
  private H = 0
  private D = 1
  private raf = 0
  private born = 0
  private stamp = { back: -1e9, front: -1e9 }
  private redo = true
  private fans: Fan[] = []
  private heads: Head[] = []
  private readonly walk = { x: 0.2, to: 0.7, at: 0, way: 1 }
  private readonly slide = { from: [0, 0], to: [0, 0], at: -1e9 }
  /** Who was in each spot, and when he got there. */
  private readonly ran: Array<{ who: string; at: number }> = Array.from({ length: 21 }, () => ({ who: '', at: -1e9 }))
  /** Where each man is on the grass while the plan's being changed. */
  private stood: Array<{ x: number; z: number; stride: number; speed: number; heading: number }> | null = null
  private last = 0

  private readonly watch = new ResizeObserver(() => this.size())

  constructor(back: HTMLCanvasElement, front: HTMLCanvasElement) {
    this.back = canvas2d(back)
    this.front = canvas2d(front)
    const g = makeGrain()
    document.documentElement.style.setProperty('--grain', `url(${g.toDataURL()})`)
    this.grain = this.back.createPattern(g, 'repeat')
    this.birds = [new Visitor(false), new Visitor(true)]
    this.size()
    this.watch.observe(back)
    window.addEventListener('resize', this.size)
    void document.fonts?.load(`900 20px ${PRINT}`).then(this.dirty, () => {})
    void document.fonts?.ready.then(this.dirty)
  }

  destroy(): void {
    cancelAnimationFrame(this.raf)
    this.raf = 0
    this.watch.disconnect()
    window.removeEventListener('resize', this.size)
  }

  dress(night: Night): void {
    this.night = night
    this.redo = true
  }

  /** What to print. Nothing, and it stops altogether. */
  put(show: Show | null): void {
    const was = this.show
    this.show = show
    this.redo = true
    if (was?.mode !== show?.mode) {
      this.born = performance.now()
      this.stood = null
      for (const r of this.ran) Object.assign(r, { who: '', at: -1e9 })
    }
    if (show?.mode === 'sheet') this.follow(show, was?.mode === 'sheet' ? was : null)
    if (show && !this.raf) this.raf = requestAnimationFrame(this.frame)
    if (!show) {
      cancelAnimationFrame(this.raf)
      this.raf = 0
    }
  }

  /** The clear part of the window. */
  clear(view: View): void {
    const v = this.view
    if (v.x === view.x && v.y === view.y && v.w === view.w && v.h === view.h) return
    this.view = view
    this.redo = true
  }

  private readonly dirty = () => {
    this.redo = true
  }

  /** The canvas knows its size better than the window does: a phone can give the wrong width while a page is loading. */
  private readonly size = () => {
    const { clientWidth: W, clientHeight: H } = this.back.canvas
    const D = Math.min(3, window.devicePixelRatio || 1)
    if (W === this.W && H === this.H && D === this.D) return
    Object.assign(this, { W, H, D })
    for (const { canvas } of [this.back, this.front]) {
      canvas.width = Math.round(this.W * this.D)
      canvas.height = Math.round(this.H * this.D)
    }
    this.redo = true
  }

  // ---- Printing ----

  private readonly frame = (now: number) => {
    this.raf = requestAnimationFrame(this.frame)
    const { show, view, stamp } = this
    if (!show || view.w < 40 || view.h < 40) return
    const calm = still()
    const age = calm ? 1e3 : (now - this.born) / 1000
    const busy = !calm && (age < 1.6 || this.moving(now))
    if (!this.redo && (calm || (!busy && now - stamp.front < TWOS))) return
    const t = calm ? 0 : now / 1000
    const dt = Math.min(0.12, (now - this.last) / 1000)
    this.last = now
    const cheering = show.mode === 'after' || show.mode === 'shield'
    if (this.redo || (cheering && now - stamp.back > 150) || (age < 1.2 && show.mode === 'after')) {
      stamp.back = now
      const c = this.back
      c.setTransform(this.D, 0, 0, this.D, 0, 0)
      this.plate(c, show, age, t)
      if (this.grain) {
        c.fillStyle = this.grain
        c.fillRect(0, 0, this.W, this.H)
      }
    }
    stamp.front = now
    const c = this.front
    c.setTransform(this.D, 0, 0, this.D, 0, 0)
    c.clearRect(0, 0, this.W, this.H)
    this.men(c, show, age, t, dt, now)
    if (this.night.wet && !calm && show.mode !== 'gate') {
      // It doesn't rain on the words.
      c.save()
      c.beginPath()
      c.rect(0, view.y, this.W, view.h)
      c.clip()
      paintRain(c, this.W, view.y + view.h, t)
      c.restore()
    }
    this.redo = false
  }

  private moving(now: number): boolean {
    if (this.show?.mode === 'sheet') return now - this.slide.at < 320 || this.ran.some((r) => now - r.at < 700)
    if (this.show?.mode === 'plan') return !!this.stood?.some((m) => m.speed > 0.05)
    if (this.show?.mode === 'gate') return this.toadAt((now - this.born) / 1000) !== null
    return false
  }

  private plate(c: Ctx, show: Show, age: number, t: number): void {
    c.fillStyle = INK.deep
    c.fillRect(0, 0, this.W, this.H)
    switch (show.mode) {
      case 'gate': return this.gatePlate(c, show)
      case 'sheet': return this.sheetPlate(c, show)
      case 'plan': return this.planPlate(c, show)
      case 'after':
        this.afterPlate(c, show, age, t)
        return show.winner === 'QLD' ? undefined : this.fascia(c)
      case 'series':
        this.seriesPlate(c, show)
        return this.fascia(c)
      case 'shield':
        this.shieldPlate(c, show, t)
        return show.winner === 'QLD' ? undefined : this.fascia(c)
      case 'empty': return this.emptyPlate(c)
    }
  }

  private men(c: Ctx, show: Show, age: number, t: number, dt: number, now: number): void {
    switch (show.mode) {
      case 'gate': return this.gateMen(c, show, age, t)
      case 'sheet': return this.sheetMen(c, show, t, now)
      case 'plan': return this.planMen(c, show, t, dt)
      case 'after': return this.afterMen(c, show, age, t)
      case 'series': return this.stroll(c, this.floor + this.view.h * 0.05, clamp(this.view.h * 0.0036, 0.8, 2.2), t, dt)
      case 'shield': return this.shieldMen(c, show, age, t)
      case 'empty': return this.stroll(c, this.floor + this.view.h * 0.12, 1.6, t, dt)
    }
  }

  // ---- What the scenes share: a stand, the grass in front of it, and the backs of the near row ----

  /** Bottom of the clear part. Past it is the near stand, and the words are on its back. */
  private get foot(): number {
    return this.view.y + this.view.h
  }

  /** Where the grass meets the fence. */
  private get floor(): number {
    return this.view.y + this.view.h * 0.62
  }

  private grass(c: Ctx, y: number, colour?: [string, string]): void {
    const g = this.night.wet ? GRASS.wet : GRASS.dry
    const [a, b] = colour ?? [g.turf, g.strip]
    c.fillStyle = a
    c.fillRect(0, y, this.W, this.H - y)
    // Mown across, and wider the nearer it gets.
    let top = y
    let deep = 7
    for (let i = 0; top < this.foot + 40; i++) {
      if (i % 2) {
        c.fillStyle = b
        poly(c, 0, top, this.W, top + (rnd(i) - 0.5) * 3, this.W, top + deep, 0, top + deep + (rnd(i + 4) - 0.5) * 3)
        c.fill()
      }
      top += deep
      deep *= 1.42
    }
  }

  private fence(c: Ctx, y: number, blue: number): void {
    const h = clamp(this.view.h * 0.018, 6, 12)
    const x = this.W * (1 - blue)
    c.fillStyle = INK.blue
    c.fillRect(0, y - h, this.W, h)
    c.fillStyle = INK.rose
    poly(c, 0, y - h, x - h, y - h, x + h, y - h / 2, x - h, y, 0, y)
    c.fill()
  }

  /** Every seat down to the fence. `there` is who's in them: nobody between games. */
  private stand(c: Ctx, y: number, { there = 1, lift = 0.08, blue = 0.05, t = 0 } = {}): void {
    const r = this.W < 700 ? 7 : 9.5
    const key = this.fans[0]
    if (!key || key.r !== r || this.fans.at(-1)!.y < y - r * 3 || this.fans.at(-1)!.y > y || this.redo) {
      this.fans = []
      let n = 0
      let row = 0
      for (let at = y - r * 1.7; at > -r * 2; at -= r * 1.6, row++) {
        for (let x = (row % 2) * r * 1.15 - 4; x < this.W + r; x += r * 2.3, n++) {
          this.fans.unshift(aFan(n, x + (rnd(n) - 0.5) * 2, at, r, x / this.W > 1 - this.night.blueCrowd + (rnd(row + 3) - 0.5) * 0.05))
        }
      }
    }
    c.save()
    c.beginPath()
    c.rect(0, 0, this.W, y)
    c.clip()
    for (const p of this.fans) {
      if (p.keen < there) fan(c, p, p.blue ? blue : lift, t)
      else {
        // An empty seat is a hole in the paper.
        c.fillStyle = INK.hole
        c.beginPath()
        c.arc(p.x, p.y + r * 1.15, r * 0.82, Math.PI, 0)
        c.fill()
      }
    }
    c.restore()
  }

  /** The row in front of you, and the dark their backs make for the words. */
  private near(c: Ctx, people: boolean, lift = 0.1, blue = 0.05, t = 0): void {
    const y = this.foot
    if (people) {
      const r = clamp(this.W / 62, 11, 22)
      if (this.redo) {
        this.heads = []
        let i = 0
        for (let x = r * 0.6; x < this.W + r; x += r * (2.3 + rnd(i) * 0.5), i++) this.heads.push(aHead(i, x, y, r, rnd(i + 60) < this.night.blueCrowd))
      }
      for (const p of this.heads) head(c, p, y, t, lift, blue)
    }
    c.fillStyle = INK.hole
    poly(c, 0, y + 2, this.W * 0.3, y - 1, this.W * 0.7, y + 3, this.W, y, this.W, this.H, 0, this.H)
    c.fill()
  }

  /** The edge of the roof, so the heading isn't printed over people. */
  private fascia(c: Ctx): void {
    const y = this.view.y
    if (y < 8) return
    c.fillStyle = INK.hole
    poly(c, 0, 0, this.W, 0, this.W, y - 1, this.W * 0.62, y + 3, this.W * 0.28, y - 2, 0, y + 2)
    c.fill()
  }

  private stood2(c: Ctx, m: Drawn, x: number, y: number, h: number, t: number, bronze = false): void {
    if (!bronze) {
      c.fillStyle = 'rgba(43,20,32,.28)'
      c.beginPath()
      c.ellipse(x, y, h * 0.27, h * 0.06, 0, 0, TAU)
      c.fill()
    }
    man(c, m, x, y, h, t, { up: false, defending: false, bronze })
  }

  /** The bin chicken, having a look round now everyone's gone. */
  private stroll(c: Ctx, y: number, k: number, t: number, dt: number): void {
    const w = this.walk
    if (Math.abs(w.to - w.x) < 0.01) {
      if (t > w.at) Object.assign(w, { to: 0.08 + rnd(Math.floor(t)) * 0.84, at: t + 6 + rnd(Math.floor(t) + 9) * 9 })
    } else {
      w.way = Math.sign(w.to - w.x)
      w.x += w.way * Math.min(dt * 0.028, Math.abs(w.to - w.x))
    }
    c.save()
    c.translate(this.view.x + w.x * this.view.w, y)
    c.scale(w.way * k, k)
    this.birds[0].ibis(c, t, Math.abs(w.to - w.x) >= 0.01)
    c.restore()
  }

  // ---- The front gate ----

  /** The name of the game, as big as the window allows, with the greats standing along the top of it. */
  private gateSize(bronze: number): { x: number; y: number; w: number; h: number; man: number; ground: number; cast: number; rows: boolean } {
    const { view: v } = this
    const tall = v.w < v.h * 1.2
    const w = Math.min(v.w * 0.94, v.h * 2.9)
    const h = Math.min(v.h * 0.5, w * (tall ? 0.62 : 0.34))
    const cast = bronze ? Math.min(v.h * 0.2, w * 0.13) : 0
    const men = tall ? Math.min(v.h * 0.3, (w / 7) * 2.3) : Math.min(v.h * 0.44, (w / 13) * 2.6)
    const below = men * (tall ? 1.02 : 0.62)
    const all = cast + h + below
    const y = v.y + Math.max(v.h * 0.04, (v.h - all) * 0.46) + cast
    return { x: v.x + (v.w - w) / 2, y, w, h, man: men, ground: y + h + below, cast, rows: tall }
  }

  private gatePlate(c: Ctx, show: Of<'gate'>): void {
    const { W, view: v } = this
    const g = this.gateSize(show.bronze)
    c.fillStyle = INK.maroon
    c.fillRect(0, 0, W, this.H)
    const grass = g.ground - g.man * 0.16
    c.fillStyle = INK.sun
    c.beginPath()
    c.arc(v.x + v.w / 2, grass, Math.min(v.w * 0.47, (grass - v.y) * 0.98), Math.PI, 0)
    c.fill()
    this.grass(c, grass)
    c.fillStyle = INK.ink
    lay(c, 'MAROON', g.x + g.h * 0.035, g.y + g.h * 0.035, g.w, g.h, { wild: 0.8 })
    c.fillStyle = INK.paper
    lay(c, 'MAROON', g.x, g.y, g.w, g.h, { wild: 0.8 })
    // Whoever's done enough for you gets a place up there for good. Oldest first, from the middle out.
    const places = Math.min(show.bronze, 12)
    const across = places > 6 ? 12 : 6
    for (let i = 0; i < places; i++) {
      const place = across / 2 + (i % 2 ? Math.floor(i / 2) : -1 - Math.floor(i / 2))
      const x = g.x + (g.w * (place + 0.5)) / across
      const h = g.cast * 0.84
      this.stood2(c, figure('QLD', [6, 1, 8, 11, 0, 12][i % 6], i + 1, (['joy', 'stand', 'kick'] as const)[i % 3]), x, g.y + g.h * 0.012, h, 0, true)
      if (i !== show.ibis) continue
      c.save()
      c.translate(x, g.y - h * 0.94)
      c.scale(h / 90, h / 90)
      this.birds[0].ibis(c, 0, false)
      c.restore()
    }
    this.near(c, false)
  }

  private gateMen(c: Ctx, show: Of<'gate'>, age: number, t: number): void {
    const g = this.gateSize(show.bronze)
    // No room for thirteen across on a phone, so it's two rows, like the team photo: forwards at the back.
    const step = (g.w * 0.95) / (g.rows ? 7 : 13)
    // Arms linked for the anthem, tallest wherever they like. They come up from behind the grass one at a time.
    for (let n = 0; n < 13; n++) {
      const i = g.rows ? (n + 7) % 13 : n
      const behind = g.rows && i > 6
      const x = g.x + g.w * 0.025 + step * (behind ? i - 6 : i + 0.5)
      const up = ease((age - 0.12 - Math.abs(i - 6) * 0.05) / 0.35)
      if (up <= 0) continue
      const sway = still() ? 0 : Math.sin(t * 0.9) * 1.4
      this.stood2(c, figure('QLD', i, i + 1), x + sway, g.ground - (behind ? g.man * 0.42 : 0) + (1 - up) * g.man * 0.35, g.man, t)
    }
    const at = this.toadAt(age)
    if (at === null) return
    const k = clamp(g.man / 210, 0.24, 0.6)
    const reach = 74 * k
    const hop = at.t < 0.5 ? at.t * 2 : 1
    const x = -60 * k + (at.n + hop) * reach
    if (x > this.W + 60 * k) return
    toad(c, at.right ? x : this.W - x, this.foot - 46 * k - Math.sin(Math.PI * hop) * 34 * k, k, true, false)
  }

  /** Every so often a cane toad crosses the ground. Nobody chases it off. */
  private toadAt(age: number): { n: number; t: number; right: boolean } | null {
    if (still() || age < TOAD.first) return null
    const since = (age - TOAD.first) % TOAD.every
    const n = since / TOAD.hop
    return n > 60 ? null : { n: Math.floor(n), t: n % 1, right: Math.floor((age - TOAD.first) / TOAD.every) % 2 === 0 }
  }

  // ---- Naming the side ----

  private follow(show: Sheet, was: Sheet | null): void {
    const now = performance.now()
    const s = this.slide
    if (!was) Object.assign(s, { from: show.slide, to: show.slide, at: -1e9 })
    else if (was.slide[0] !== show.slide[0] || was.slide[1] !== show.slide[1]) Object.assign(s, { from: this.slid(now), to: show.slide, at: now })
    show.who.forEach((who, i) => {
      if (this.ran[i].who === who) return
      // A whole side named at once runs out in order.
      this.ran[i] = { who, at: who ? now + (was ? 0 : 150) + (show.who.filter((w, j) => w && j < i && this.ran[j].at >= now).length ? i * 26 : 0) : -1e9 }
    })
  }

  private slid(now: number): [number, number] {
    const { from, to, at } = this.slide
    const k = still() ? 1 : ease((now - at) / 250)
    return [lerp(from[0], to[0], k), lerp(from[1], to[1], k)]
  }

  private sheetPlate(c: Ctx, show: Sheet): void {
    const { W, H, view: v } = this
    const g = this.night.wet ? GRASS.wet : GRASS.dry
    const top = v.y
    c.fillStyle = g.turf
    c.fillRect(0, top, W, H - top)
    const deep = Math.max(46, v.h / 9)
    for (let i = 0, y = top; y < this.foot; i++, y += deep) {
      if (i % 2) continue
      c.fillStyle = g.strip
      poly(c, 0, y, W, y + (rnd(i) - 0.5) * 5, W, y + deep, 0, y + deep + (rnd(i + 7) - 0.5) * 5)
      c.fill()
    }
    // How many you've named, mown into the grass like a score.
    const named = String(show.who.filter(Boolean).length)
    const h = v.h * 0.6
    const w = Math.min(v.w * 0.74, h * (named.length === 1 ? 0.72 : 1.42))
    c.fillStyle = g.mown
    c.globalAlpha = 0.5
    lay(c, named, v.x + (v.w - w) / 2, v.y + v.h * 0.24, w, h, { gap: 9 })
    c.globalAlpha = 1
    this.fence(c, top, 0.5)
    this.near(c, false)
  }

  private sheetMen(c: Ctx, show: Sheet, t: number, now: number): void {
    const [dx, dy] = this.slid(now)
    const h = show.man
    c.save()
    c.beginPath()
    c.rect(0, this.view.y, this.W, this.H)
    c.clip()
    show.spots.forEach(([x0, y0], i) => {
      const x = x0 + dx
      const y = y0 + dy
      const picking = show.picking === i
      if (picking) {
        c.fillStyle = INK.sun
        c.beginPath()
        c.ellipse(x, y - h * 0.02, h * 0.56, h * 0.2, 0, 0, TAU)
        c.fill()
      }
      const slot = i < 13 ? i : [8, 3, 10, 12, 5, 9, 6, 11][i - 13]
      const { who, at } = this.ran[i]
      if (!who) return this.hook(c, x, y, h, i + 1, picking)
      const k = still() ? 1 : clamp((now - at) / 480, 0, 1)
      if (k <= 0) return this.hook(c, x, y, h, i + 1, picking)
      const from = (x0 < this.view.x + this.view.w / 2 ? -1 : 1) * h * 1.5
      const m = figure('QLD', slot, i + 1)
      if (k < 1) Object.assign(m, { pose: 'run', speed: 6, stride: k * 5, heading: from < 0 ? 0 : Math.PI })
      c.globalAlpha = clamp(k * 5, 0, 1)
      const at2 = x + from * (1 - ease(k))
      if (h < 46) {
        // No height for a whole man on the smallest phones, so it's his number and his face: a footy card.
        const tall = h * 1.8
        c.save()
        c.beginPath()
        c.rect(at2 - tall, y - h * 1.2, tall * 2, h * 1.2 + 4)
        c.clip()
        man(c, m, at2, y + tall - h - 2, tall, t, { up: false, defending: false, bronze: false })
        c.restore()
      } else this.stood2(c, m, at2, y, h, t)
      c.globalAlpha = 1
      if (show.kicker === i) ballShape(c, x + h * (h < 46 ? 0.62 : 0.36), y - h * (h < 46 ? 0.16 : 0.06), h * (h < 46 ? 0.17 : 0.1), -1.2)
    })
    c.restore()
  }

  /** A jersey nobody's in yet: the hole it was cut from, with its number still showing. */
  private hook(c: Ctx, x: number, y: number, h: number, jersey: number, hot: boolean): void {
    const w = h * 0.5
    const s = h * 0.56
    c.save()
    c.translate(x, y - s - h * 0.1)
    c.fillStyle = hot ? INK.maroon : (this.night.wet ? GRASS.wet : GRASS.dry).goal
    poly(c, -w * 0.24, 0, w * 0.24, 0, w * 0.52, s * 0.1, w * 0.78, s * 0.46, w * 0.52, s * 0.58, w * 0.46, s * 0.48, w * 0.46, s, -w * 0.46, s, -w * 0.46, s * 0.48, -w * 0.52, s * 0.58, -w * 0.78, s * 0.46, -w * 0.52, s * 0.1)
    c.fill()
    c.fillStyle = INK.paper
    c.font = `900 ${Math.max(13, s * 0.52)}px ${PRINT}`
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText(String(jersey), 0, s * 0.55)
    c.restore()
  }

  // ---- The plan ----

  /** Enough of the field for the plan to be walked through on, and no more. */
  private field(): Layout {
    const { view: v } = this
    const up = v.w < v.h * 1.25
    const [x0, x1] = [-26, 17]
    const s = Math.min((up ? v.h : v.w) / (x1 - x0), (up ? v.w : v.h) / 68)
    const long = 116 * s
    const wide = 68 * s
    const mid = ((x0 + x1) / 2 + 58) * s
    const [cx, cy] = [v.x + v.w / 2, v.y + v.h / 2]
    const l = up
      ? { fx: cx - wide / 2, fy: cy - (long - mid), fw: wide, fh: long }
      : { fx: cx - mid, fy: cy - wide / 2, fw: long, fh: wide }
    return {
      ...l, mode: up ? 'tall' : 'wide', small: false, big: false, stage: '', up, s, fence: 0, apron: 0, top: 0, side: 0, band: { x: 0, y: 0, w: 0, h: 0 }, row: 0,
      headY: 0, headR: 0, man: clamp(s * (up ? 6.6 : 5.4), 24, 92), edgeR: this.W, stand: false, toads: 0,
    }
  }

  private planPlate(c: Ctx, show: Of<'plan'>): void {
    const { view: v } = this
    const l = this.field()
    const { runs, wall } = planScene(show.plan, show.theirs)
    const top = Math.max(0, Math.min(v.y, l.fy))
    c.save()
    c.beginPath()
    c.rect(0, Math.max(0, v.y - 2), this.W, this.foot - v.y + 4)
    c.clip()
    c.fillStyle = (this.night.wet ? GRASS.wet : GRASS.dry).goal
    c.fillRect(0, top, this.W, this.foot)
    paintTurf(c, l, this.night.wet)
    paintLines(c, l)
    paintPosts(c, l, -1)
    // What the line does without the ball: chalk, behind them.
    c.strokeStyle = INK.paper
    c.lineCap = 'butt'
    c.lineWidth = l.s * 0.9
    for (const path of wall) {
      const [a, b] = [path[0], path.at(-1)!]
      const [x0, y0] = onPage(l, a.x, a.z)
      const [x1, y1] = onPage(l, b.x, b.z)
      c.beginPath()
      c.moveTo(x0, y0)
      c.lineTo(x1, y1)
      c.stroke()
      if (show.plan.defence === 'HOLD') continue
      const n = Math.atan2(y1 - y0, x1 - x0)
      const q = l.s * 1.5
      c.fillStyle = INK.paper
      poly(c, x1 + Math.cos(n) * q * 1.3, y1 + Math.sin(n) * q * 1.3, x1 + Math.cos(n + 2.2) * q, y1 + Math.sin(n + 2.2) * q, x1 + Math.cos(n - 2.2) * q, y1 + Math.sin(n - 2.2) * q)
      c.fill()
    }
    // Where the ball's going: cut out of gold and laid on the grass.
    for (const path of runs) this.arrow(c, path.map((p) => onPage(l, p.x, p.z)), l.s * (runs.length > 1 ? 1.5 : 2.2))
    c.restore()
    this.near(c, false)
  }

  private arrow(c: Ctx, pts: Array<[number, number]>, w: number): void {
    // Through the corners, not round them: it was cut with scissors.
    c.strokeStyle = INK.sun
    c.fillStyle = INK.sun
    c.lineWidth = w * 2
    c.lineJoin = 'miter'
    c.beginPath()
    pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)))
    c.stroke()
    const [a, b] = pts.slice(-2)
    const n = Math.atan2(b[1] - a[1], b[0] - a[0])
    const at = (r: number, q: number): [number, number] => [b[0] + Math.cos(n + r) * q, b[1] + Math.sin(n + r) * q]
    poly(c, ...at(0, w * 4.2), ...at(1.75, w * 2.7), ...at(-1.75, w * 2.7))
    c.fill()
  }

  private planMen(c: Ctx, show: Of<'plan'>, t: number, dt: number): void {
    const l = this.field()
    const scene = planScene(show.plan, show.theirs)
    const marks = [...scene.QLD, ...scene.NSW]
    this.stood ??= marks.map((m, i) => ({ x: m.x + (i < 13 ? -14 : 14), z: m.z, stride: 0, speed: 0, heading: i < 13 ? 0 : Math.PI }))
    const chase = still() ? 1 : 1 - Math.exp(-dt * 5)
    const men = marks.map((m, i): Drawn => {
      const p = this.stood![i]
      const dx = (m.x - p.x) * chase
      const dz = (m.z - p.z) * chase
      const moved = Math.hypot(dx, dz)
      p.x += dx
      p.z += dz
      p.stride += moved
      p.speed = still() || dt <= 0 ? 0 : moved / dt
      const run = p.speed > 1.2
      p.heading = run ? Math.atan2(dz, dx) : i < 13 ? 0 : Math.PI
      const [sx, sy] = onPage(l, p.x, p.z)
      return { ...figure(i < 13 ? 'QLD' : 'NSW', i % 13, (i % 13) + 1, run ? 'run' : 'stand', p.heading), stride: p.stride, speed: p.speed, sx, sy }
    })
    men.sort((a, b) => a.sy - b.sy)
    c.save()
    c.beginPath()
    c.rect(0, this.view.y, this.W, this.view.h)
    c.clip()
    c.fillStyle = 'rgba(43,20,32,.28)'
    for (const m of men) {
      c.beginPath()
      c.ellipse(m.sx, m.sy, l.man * 0.27, l.man * 0.085, 0, 0, TAU)
      c.fill()
    }
    for (const m of men) man(c, m, m.sx, m.sy, l.man, t, { up: l.up, defending: m.side === 'NSW' })
    const [bx, by] = onPage(l, scene.ball.x, scene.ball.z)
    ballShape(c, bx, by, Math.max(5, l.man * 0.12))
    for (const { jersey, text } of show.named) {
      const m = men.find((p) => p.side === 'QLD' && p.number === jersey)
      if (m) this.slip(c, text, m.sx, m.sy - l.man * 1.2, { fill: INK.sun, size: l.s > 11 ? 16 : 14 })
    }
    c.restore()
  }

  /** A name, kept in the clear part of the window. */
  private slip(c: Ctx, text: string, x: number, y: number, o: { fill?: string; ink?: string; size?: number } = {}): void {
    const { view: v } = this
    const size = o.size ?? 15
    c.font = `800 ${size}px ${PRINT}`
    const half = (c.measureText(text).width + size) / 2 + 4
    paintSlip(c, text, clamp(x, v.x + half, Math.max(v.x + half, v.x + v.w - half)), clamp(y, v.y + size, this.foot - size), o)
  }

  // ---- Full time ----

  /** The numbers take the top, the men take the bottom, and they overlap. */
  private afterSize() {
    const { view: v } = this
    const tall = v.w < v.h * 1.15
    const men = Math.min(v.h * (tall ? 0.36 : 0.43), v.w * (tall ? 0.34 : 0.2))
    return { tall, men, floor: this.foot - men * 0.12, numbers: Math.min(v.h * (tall ? 0.42 : 0.7), v.w * (tall ? 0.56 : 0.34)) }
  }

  private afterPlate(c: Ctx, show: Of<'after'>, age: number, t: number): void {
    const { W, view: v } = this
    const { floor, men, numbers: nh, tall } = this.afterSize()
    const won = show.winner === 'QLD'
    const lost = show.winner === 'NSW'
    const line = floor - men * 0.2
    this.stand(c, line, { there: lost ? 0.34 : 1, lift: won ? 1 : 0.02, blue: 0.1, t })
    if (won) {
      // The gold flood again, only this time it doesn't drain away.
      const far = Math.hypot(W, this.H) * 1.05 * ease(age / 0.7)
      const [x, y] = [v.x + v.w / 2, line]
      const edge: number[] = []
      for (let i = 0; i < 26; i++) {
        const a = (i / 26) * TAU
        const r = far * (0.93 + rnd(i) * 0.1)
        edge.push(x + Math.cos(a) * r, y + Math.sin(a) * r)
      }
      c.fillStyle = INK.sun
      poly(c, ...edge)
      c.fill()
      if (age > 0.4) this.grass(c, line, ['#D8931A', '#CC8814'])
    } else {
      this.fence(c, line, this.night.blueCrowd)
      this.grass(c, line)
    }
    const each = (i: number) => (still() ? 1 : clamp((age - 0.2 - i * 0.09) / 0.14, 0, 1))
    const top = v.y + v.h * (tall ? 0.07 : 0.05)
    for (const side of ['QLD', 'NSW'] as const) {
      const digits = String(show.score[side])
      const q = side === 'QLD'
      const w = Math.min(v.w * (tall ? 0.45 : 0.4), nh * (digits.length === 1 ? 0.62 : 1.18))
      const mid = v.x + v.w * (q ? (tall ? 0.255 : 0.24) : tall ? 0.745 : 0.76)
      const x = mid - w / 2
      c.fillStyle = won ? (q ? INK.maroon : '#C27F0E') : INK.ink
      if (!won) lay(c, digits, x + nh * 0.03, top + nh * 0.03, w, nh, { gap: 9, wild: 0.8, each: (i) => each(i + (q ? 0 : 2)) })
      if (!won) c.fillStyle = q ? INK.paper : INK.blue
      lay(c, digits, x, top, w, nh, { gap: 9, wild: 0.8, each: (i) => each(i + (q ? 0 : 2)) })
    }
    this.near(c, true, won ? 1 : lost ? 0 : 0.1, lost ? 0.3 : 0.05, t)
  }

  /** Two men with a third sat on their shoulders. */
  private chair(c: Ctx, side: Side, jersey: number, text: string, x: number, y: number, h: number, t: number): void {
    const bob = still() ? 0 : Math.abs(Math.sin(t * 2.4)) * h * 0.025
    this.stood2(c, figure(side, 9, 10, 'joy', 0.2), x - h * 0.23, y, h, 0)
    this.stood2(c, figure(side, 7, 8, 'joy', Math.PI - 0.2), x + h * 0.23, y, h, 0)
    man(c, figure(side, clamp(jersey - 1, 0, 12), jersey, 'joy', side === 'QLD' ? 0.2 : Math.PI - 0.2), x, y - h * 0.62 - bob, h * 0.94, 0, { up: false, defending: false })
    const ours = side === 'QLD'
    this.slip(c, text, x, y - h * 1.98 - bob, { fill: ours ? INK.deep : INK.navy, ink: INK.paper, size: this.view.w > 700 ? 18 : 15 })
  }

  private afterMen(c: Ctx, show: Of<'after'>, age: number, t: number): void {
    const { view: v } = this
    const { floor, men: h, tall } = this.afterSize()
    const { winner, star } = show
    const cx = v.x + v.w / 2
    if (age < 0.25) return
    const row = (side: Side, pose: Pose, x: number, step: number, size: number, slots: number[], y = floor) =>
      slots.forEach((s, i) => this.stood2(c, figure(side, s, s + 1, pose, i % 2 ? 0.3 : Math.PI - 0.3), x + step * i, y - (i % 2) * size * 0.07, size, t))
    // Whoever isn't being carried.
    const pack = (n: number, hide: number) => [0, 4, 6, 11, 2, 8, 12, 5].filter((s) => s !== hide).slice(0, n)
    if (winner === star.side) {
      const lost: Side = winner === 'QLD' ? 'NSW' : 'QLD'
      if (winner === 'QLD') {
        const side = pack(4, star.jersey - 1)
        row('QLD', 'joy', cx - h * 1.32, h * 0.54, h, side.slice(0, side.length / 2))
        row('QLD', 'joy', cx + h * 0.78, h * 0.54, h, side.slice(side.length / 2))
        this.chair(c, 'QLD', star.jersey, star.text, cx, floor, h, t)
      } else {
        // Theirs is up the back somewhere. Ours are the ones you're looking at.
        this.chair(c, 'NSW', star.jersey, star.text, v.x + v.w * (tall ? 0.76 : 0.78), floor - h * 0.24, h * 0.62, t)
        row(lost, 'gutted', v.x + v.w * (tall ? 0.12 : 0.16), h * (tall ? 0.5 : 0.62), h, pack(tall ? 3 : 5, -1))
      }
      return
    }
    // A draw, or the best man out there finished on the wrong side of it. Nobody gets carried anywhere.
    const n = tall ? 2 : 4
    row('QLD', winner === 'QLD' ? 'joy' : 'gutted', cx - h * (0.6 + n * 0.54), h * 0.54, h, pack(n, star.jersey - 1))
    row('NSW', winner === 'NSW' ? 'joy' : 'gutted', cx + h * 0.98, h * 0.54, winner === 'NSW' ? h * 0.8 : h, pack(n, star.jersey - 1))
    this.stood2(c, figure(star.side, clamp(star.jersey - 1, 0, 12), star.jersey, 'stand'), cx, floor + h * 0.03, h * 1.12, t)
    const ours = star.side === 'QLD'
    this.slip(c, star.text, cx, floor - h * 1.34, { fill: ours ? INK.deep : INK.navy, ink: INK.paper, size: v.w > 700 ? 18 : 15 })
  }

  // ---- Between games ----

  /** Eight in a row is the record. Eight shields, and every one you haven't won is a hole. */
  private seriesPlate(c: Ctx, show: Of<'series'>): void {
    const { view: v } = this
    const { floor } = this
    this.stand(c, floor, { there: 0 })
    this.fence(c, floor, 0)
    this.grass(c, floor)
    const rows = v.w < v.h * 1.3 ? 2 : 1
    const n = 8 / rows
    const cell = Math.min((v.w * 0.96) / n, 190)
    const k = Math.min((cell * 0.86) / 168, (v.h * (rows === 2 ? 0.27 : 0.5)) / 216)
    const deep = 216 * k + 62 * Math.max(k, 0.42)
    const y0 = v.y + (v.h - deep * rows - (rows - 1) * 12) * 0.62
    for (let i = 0; i < 8; i++) {
      const row = Math.floor(i / n)
      const x = v.x + v.w / 2 + ((i % n) - (n - 1) / 2) * cell
      const y = y0 + row * (deep + 12) + 104 * k
      const base = y + 108 * k
      const ph = deep - 216 * k
      const pw = cell * 0.4
      c.fillStyle = INK.ink
      poly(c, x - pw + 4, base + 4, x + pw + 4, base + 4, x + pw * 1.1 + 4, base + ph + 4, x - pw * 1.1 + 4, base + ph + 4)
      c.fill()
      c.fillStyle = INK.paper
      poly(c, x - pw, base, x + pw, base - 1.5, x + pw * 1.1, base + ph, x - pw * 1.1, base + ph + 1)
      c.fill()
      // The one you're playing for has a gold edge on it.
      if (i === show.held) {
        c.save()
        c.translate(x, y)
        c.scale(1.09, 1.09)
        c.fillStyle = INK.sun
        this.outline(c, k)
        c.fill()
        c.restore()
      }
      paintShield(c, x, y, k, i < show.held)
      c.fillStyle = i < show.held ? INK.maroon : INK.ink
      const nh = ph * 0.62
      lay(c, String(i + 1), x - nh * 0.32, base + ph * 0.19, nh * 0.64, nh)
    }
    this.near(c, false)
  }

  private outline(c: Ctx, k: number): void {
    c.beginPath()
    c.moveTo(-74 * k, -92 * k)
    c.lineTo(-20 * k, -80 * k)
    c.lineTo(0, -96 * k)
    c.lineTo(20 * k, -80 * k)
    c.lineTo(76 * k, -92 * k)
    c.quadraticCurveTo(84 * k, 30 * k, 0, 104 * k)
    c.quadraticCurveTo(-84 * k, 30 * k, -74 * k, -92 * k)
    c.closePath()
  }

  private shieldSize(ours: boolean) {
    const { view: v } = this
    const men = Math.min(v.h * 0.42, v.w * 0.26)
    const floor = this.foot - men * 0.1
    const k = Math.min((v.h - men * 1.1) / 205, (v.w * 0.62) / 168) * (ours ? 1 : 0.36)
    return { men, floor, k }
  }

  private shieldPlate(c: Ctx, show: Of<'shield'>, t: number): void {
    const { view: v } = this
    const ours = show.winner === 'QLD'
    const { men, floor } = this.shieldSize(ours)
    const line = floor - men * 0.22
    if (ours) {
      c.fillStyle = INK.sun
      c.fillRect(0, 0, this.W, this.H)
      // Rays, cut in one go and not quite even.
      c.fillStyle = '#F3BE4B'
      const [x, y] = [v.x + v.w / 2, line - men]
      const far = Math.hypot(this.W, this.H)
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * TAU + rnd(i) * 0.06
        poly(c, x, y, x + Math.cos(a) * far, y + Math.sin(a) * far, x + Math.cos(a + 0.2) * far, y + Math.sin(a + 0.2) * far)
        c.fill()
      }
      this.grass(c, line, ['#D8931A', '#CC8814'])
    } else {
      this.stand(c, line, { there: 0.22, lift: 0.02, t })
      this.fence(c, line, this.night.blueCrowd)
      this.grass(c, line)
    }
    this.near(c, true, ours ? 1 : 0, 0.05, t)
  }

  private shieldMen(c: Ctx, show: Of<'shield'>, age: number, t: number): void {
    const { view: v } = this
    const ours = show.winner === 'QLD'
    const { men: h, floor, k } = this.shieldSize(ours)
    const cx = v.x + v.w / 2
    if (!ours) {
      // They can have it. We're not staying for the speeches.
      const x = v.x + v.w * 0.8
      const s = h * 0.6
      this.stood2(c, figure('NSW', 9, 10, 'joy'), x - s * 0.3, floor - h * 0.24, s, 0)
      this.stood2(c, figure('NSW', 6, 7, 'joy'), x + s * 0.3, floor - h * 0.24, s, 0)
      paintShield(c, x, floor - h * 0.24 - s * 1.12 - 100 * k, k)
      ;[7, 1, 11, 6].slice(0, v.w > 700 ? 4 : 2).forEach((s2, i) => this.stood2(c, figure('QLD', s2, s2 + 1, 'gutted', i % 2 ? 0.3 : Math.PI - 0.3), v.x + v.w * 0.16 + i * h * 0.62, floor - (i % 2) * h * 0.07, h, t))
      return
    }
    const wide = Math.min(13, Math.floor((v.w / h) * 1.9)) | 1
    const gap = Math.min(h * 0.5, (v.w * 0.94) / wide)
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < wide; i++) {
        if (i % 2 !== pass) continue
        const s = (i * 5) % 13
        this.stood2(c, figure('QLD', s, s + 1, 'joy', i % 2 ? 0.3 : Math.PI - 0.3), cx + (i - (wide - 1) / 2) * gap, floor - (pass ? 0 : h * 0.08), h, Math.abs(i - (wide - 1) / 2) < 1.5 ? 0 : t)
      }
    }
    const up = ease((age - 0.2) / 0.5)
    const y = floor - h * 1.06 - 100 * k
    paintShield(c, cx, lerp(this.foot + 120 * k, y, up) + (still() ? 0 : Math.sin(t * 2.2) * 3), k)
    if (still()) return
    // Ticker tape: maroon, cream, and one bit of gold paper is the same as the sky.
    if (age < 0.7) return
    c.save()
    c.beginPath()
    c.rect(0, v.y, this.W, v.h)
    c.clip()
    for (let i = 0; i < 46; i++) {
      const fall = v.y + ((rnd(i) * 1.2 + t * (0.05 + rnd(i + 70) * 0.05)) % 1.2) * v.h - 20
      c.save()
      c.translate(rnd(i + 20) * this.W + Math.sin(t + i) * 14, fall)
      c.rotate(Math.sin(t * 1.4 + i) * 1.2)
      c.fillStyle = [INK.maroon, INK.paper, INK.rose][i % 3]
      c.fillRect(-3, -9, 6, 18)
      c.restore()
    }
    c.restore()
  }

  // ---- Nobody here ----

  private emptyPlate(c: Ctx): void {
    const { view: v } = this
    const { floor } = this
    this.stand(c, floor, { there: 0 })
    this.fence(c, floor, 0)
    this.grass(c, floor)
    // The posts, head on.
    const h = floor - v.y
    const cx = v.x + v.w * 0.5
    const half = Math.min(v.w * 0.16, h * 0.42)
    const thick = Math.max(5, half * 0.07)
    c.fillStyle = INK.paper
    poly(c, cx - half - thick, v.y - 20, cx - half, v.y - 20, cx - half, floor + h * 0.1, cx - half - thick, floor + h * 0.1)
    c.fill()
    poly(c, cx + half, v.y - 20, cx + half + thick, v.y - 20, cx + half + thick, floor + h * 0.1, cx + half, floor + h * 0.1)
    c.fill()
    c.fillRect(cx - half, floor - h * 0.34, half * 2, thick)
    c.fillStyle = INK.maroon
    for (const s of [-1, 1]) c.fillRect(cx + s * (half + thick / 2) - thick, floor - h * 0.12, thick * 2, h * 0.22)
    paintMoon(c, v.x + v.w * (v.w > 700 ? 0.8 : 0.84), v.y + h * 0.34, clamp(h * 0.16, 18, 46), 80)
  }
}

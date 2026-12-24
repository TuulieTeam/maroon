import type { MatchEvent, Side, Strike, VenueId } from '../../engine'
import { BOWLS, layOutSeats, perimeter, rowsOf, SEAT, spotAt } from './bowl'
import type { Bowl } from './bowl'
import { boxShot, easeShot, endShot, gateShot, kickShot, lapShot, sheetShot, tryShot } from './camera'
import type { Shot } from './camera'
import { CARD_ROWS, spellOut } from './cards'
import { attributes, lookAt, multiply, perspective, program, rgb } from './gl'
import type { Mat4, Program, Vec3 } from './gl'
import { Boxes, MAN_SCALE, moveMan, newMan, pushBall, pushMan } from './men'
import type { Man } from './men'
import { CARRIES, isGood, kickOffScene, sceneFor } from './play'
import type { OnField, Scene, Who } from './play'
import { BOX_F, BOX_V, CROWD_F, CROWD_V, FLAT_F, FLAT_V, SHELL_F, SHELL_V, SKY_F, SKY_V, TURF_F, TURF_V } from './shaders'
import { buildShell, SHELL } from './shell'
import { paintTurf, TURF } from './turf'

/** Tonight: which ground, who's in it and what it's doing outside. */
export interface Night {
  venue: VenueId
  blueCrowd: number
  wet: boolean
}

/** What the ground is being used for right now. */
export type Show =
  | { mode: 'gate'; bronze: number; ibis: number }
  | { mode: 'lap' }
  /** Your side in position: a jersey number for every spot that's filled. */
  | { mode: 'sheet'; filled: boolean[]; picking: number | null }
  | { mode: 'shield'; winner: Side }
  | { mode: 'match' }

/** A shot at goal being lined up. `read` is asked once a frame, so what's drawn is what's judged. */
export interface Tee {
  metresOut: number
  from: 'LEFT' | 'MIDDLE' | 'RIGHT'
  /** The aim's own units: middle of the posts, and half the gap. */
  posts: number
  half: number
  read(now: number): { aim: number; flight: { aim: number; strike: Strike; made: boolean; t: number } | null }
}

export interface Tag {
  text: string
  side: Side
  below: boolean
  x: number
  y: number
}

interface Bit {
  p: Vec3
  v: Vec3
  life: number
  age: number
  size: number
  col: Vec3
  /** Streamers flutter, turf falls, flames rise and shrink. */
  kind: 'paper' | 'turf' | 'flame'
}

const GOLD = rgb('#f4c430')
const MAROON = rgb('#8d1839')
const DEEP = rgb('#4a0a1e')
const SKY = rgb('#6fb4ea')
const WHITE = rgb('#fdf9ee')
const NAVY = rgb('#0f3a6b')
const PAPER: Record<Side, Vec3[]> = { QLD: [GOLD, rgb('#c22a56'), WHITE, MAROON], NSW: [SKY, WHITE, rgb('#3f7fc0')] }
const FLAME = [rgb('#fff1b8'), rgb('#f4c430'), rgb('#e8743b')]

/** What the crowd spells. Short ones only: every letter costs them a few hundred cards. */
const CARDS: Partial<Record<MatchEvent['type'], string>> = {
  TRY: 'TRY!',
  FIELD_GOAL: 'FIELD GOAL!',
  PENALTY_GOAL: 'TWO POINTS',
  FORTY_TWENTY: '40/20!',
  SIN_BIN: 'SIN BIN',
  SEND_OFF: 'SENT OFF',
  GOLDEN_POINT: 'GOLDEN POINT',
  CHALLENGE_WON: 'OVERTURNED!',
  RALLY: 'QUEENSLANDER!',
}
/** For these, it's the other mob enjoying themselves. */
const THEIR_GAIN = new Set<MatchEvent['type']>(['SIN_BIN', 'SEND_OFF'])

const ATLAS = 512
const CELL = 64

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const flip = (s: Side): Side => (s === 'QLD' ? 'NSW' : 'QLD')

/** What a scene looks like before anyone has asked for it. */
const FIRST_SHOT = (aspect: number, still: boolean): Shot => {
  const g = gateShot(0, aspect, still)
  return still ? g : { ...g, eye: [0, 46, 62], fov: g.fov + 10 }
}

export class Ground {
  private readonly gl: WebGL2RenderingContext
  private readonly canvas: HTMLCanvasElement
  private readonly still: boolean
  private readonly onTags: (tags: Tag[]) => void

  private sky!: Program
  private crowd!: Program
  private solid!: Program
  private shell!: Program
  private flat!: Program
  private grass!: Program
  private vao: Record<'none' | 'crowd' | 'shell' | 'solid' | 'flat' | 'grass', WebGLVertexArrayObject> = {} as never
  private buf: Record<'crowd' | 'shell' | 'solid' | 'flat', WebGLBuffer> = {} as never
  private tex: Record<'text' | 'atlas' | 'grass', WebGLTexture> = {} as never

  private night: Night | null = null
  private bowl: Bowl = BOWLS.SUNCORP
  private people = 0
  private shellCount = 0
  private lamps: Vec3[] = []
  private top = 40

  private show_: Show = { mode: 'gate', bronze: 0, ibis: -1 }
  private readonly men: Record<Side, Man[]> = { QLD: [], NSW: [] }
  private readonly ref = newMan('REF', 3, 0, 9)
  private readonly boxes = new Boxes()
  private flats: number[] = []
  private bits: Bit[] = []

  private event: MatchEvent | null = null
  private scene: Scene = kickOffScene()
  private rush = 1
  private changedAt = 0
  private ball = { x: 0, y: 0.4, z: 0, spin: 0 }
  private holder: Who | null = null
  private pass: { x: number; z: number; at: number; time: number } | null = null
  private tee: Tee | null = null
  private teeLanded = false

  private hop: Record<Side, number> = { QLD: 0, NSW: 0 }
  private hopTo: Record<Side, number> = { QLD: 0, NSW: 0 }
  private flash = 0
  private wave = 0
  private torch = 0
  private excite = 0
  private ribbon: Side = 'QLD'
  private stunt = { text: '', side: 'QLD' as Side, on: false, up: 0, scale: 1, row: 1, middle: 0, stands: 15, width: 0 }

  private shot: Shot
  private flying = 0
  private inset = { right: 0, bottom: 0 }
  private insetTo = { right: 0, bottom: 0 }
  private raf = 0
  private last = 0
  private lastDraw = 0
  private clock = 0
  private sharp = 1
  private slow = 0
  private easy = 0
  /** Seconds of plain sailing before it tries for more. */
  private patience = 2
  private dead = false
  private queued = false
  /** Frames drawn, and how long the last one took: for whoever's checking. */
  readonly stats = { frames: 0, people: 0, sharp: 1 }

  constructor(canvas: HTMLCanvasElement, onTags: (tags: Tag[]) => void) {
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' })
    if (!gl) throw new Error('no webgl2')
    this.gl = gl
    this.canvas = canvas
    this.onTags = onTags
    this.still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    for (const side of ['QLD', 'NSW'] as Side[]) for (let i = 0; i < 13; i++) this.men[side].push(newMan(side, i, (side === 'QLD' ? -1 : 1) * (4 + i), 6))
    this.shot = FIRST_SHOT(this.aspect(), this.still)
    this.build()
    canvas.addEventListener('webglcontextlost', this.lost)
    canvas.addEventListener('webglcontextrestored', this.restored)
    window.addEventListener('resize', this.nudge)
    // The turf is lettered in the game's own face, so do it again once it's here.
    void document.fonts?.load(`16px VT323`).then(() => {
      if (this.dead) return
      this.paint()
      this.nudge()
    })
    if (!this.still) this.raf = requestAnimationFrame(this.frame)
  }

  destroy(): void {
    this.dead = true
    cancelAnimationFrame(this.raf)
    this.canvas.removeEventListener('webglcontextlost', this.lost)
    this.canvas.removeEventListener('webglcontextrestored', this.restored)
    window.removeEventListener('resize', this.nudge)
    // The canvas may be handed straight to the next Ground (React mounts twice in development).
    const { gl } = this
    for (const v of Object.values(this.vao)) gl.deleteVertexArray(v)
    for (const b of Object.values(this.buf)) gl.deleteBuffer(b)
    for (const t of Object.values(this.tex)) gl.deleteTexture(t)
  }

  // ---- What the rest of the game tells it ----

  dress(night: Night): void {
    const was = this.night
    if (was && was.venue === night.venue && was.blueCrowd === night.blueCrowd && was.wet === night.wet) return
    this.night = night
    this.fill()
    if (!was || was.wet !== night.wet) this.paint()
    this.nudge()
  }

  show(show: Show): void {
    const was = this.show_.mode
    this.show_ = show
    if (show.mode !== 'match') {
      this.event = null
      this.tee = null
      this.torch = 0
      this.wave = 0
      this.scene = kickOffScene()
      this.hopTo = { QLD: 0, NSW: 0 }
    }
    if (show.mode === 'gate') this.card('MAROON', 'QLD')
    else if (show.mode === 'shield') this.card(show.winner === 'QLD' ? 'QUEENSLAND' : 'NSW', show.winner)
    else if (was !== show.mode) this.stunt.on = false
    if (was !== show.mode) this.flying = 1
    if (show.mode === 'match' && was !== 'match') {
      // Flames and flashbulbs as they run out.
      this.flash = 1
      if (!this.still) for (const x of [-46, -30, -14, 14, 30, 46]) this.flame(x, -36.5)
    }
    this.nudge()
  }

  play(event: MatchEvent, on: OnField, rush: number): void {
    if (this.event === event) {
      this.rush = rush
      return
    }
    const first = this.event === null
    this.event = event
    this.rush = rush
    this.changedAt = this.clock
    const from = { x: this.ball.x, z: this.ball.z }
    this.scene = sceneFor(event, this.scene.ball, on)
    for (const side of ['QLD', 'NSW'] as Side[]) {
      this.men[side].forEach((m, i) => {
        const mark = this.scene[side][i]
        m.tx = mark.x
        m.tz = mark.z
        m.pose = mark.pose
        m.face = mark.facing ?? null
        m.number = on[side][i]?.number ?? i + 1
        m.hidden = false
      })
    }
    // Back with the defence, where he can see the ten.
    this.ref.tx = clamp(this.scene.ball.x + (event.live?.possession === 'NSW' ? -8 : 8), -57, 57)
    this.ref.tz = clamp(this.scene.ball.z + (this.scene.ball.z > 0 ? -1 : 1) * (this.scene.duel ? 17 : 4), -30, 30)
    this.ref.face = this.scene.ball

    const { carrier } = this.scene
    const same = carrier && this.holder && carrier.side === this.holder.side && carrier.slot === this.holder.slot
    this.pass = carrier && !same && !this.still ? { ...from, at: this.clock, time: 0.2 / rush } : null
    this.holder = this.scene.flight ? null : carrier

    // The house. It only gets up when there's something to get up for, and only the half it's good for.
    this.hopTo = { QLD: 0, NSW: 0 }
    const { type, side } = event
    if (type === 'TRY' || type === 'FIELD_GOAL' || type === 'RALLY') this.hopTo[side] = 1
    else if (type === 'PENALTY_GOAL' || type === 'CHALLENGE_WON' || type === 'FORTY_TWENTY') this.hopTo[side] = 0.7
    else if (type === 'LINE_BREAK') this.hopTo[side] = 0.5
    else if (type === 'CONVERSION' && isGood(event)) this.hopTo[side] = 0.45
    const { qld, nsw } = event.score
    if (type === 'FULL_TIME') {
      if (qld !== nsw) {
        const won: Side = qld > nsw ? 'QLD' : 'NSW'
        this.hopTo[won] = 1
        this.card(won === 'QLD' ? 'QUEENSLAND' : 'NSW', won)
        this.torch = 1
        this.paper(won, 260)
        // If their mob's down one end, that's where they go.
        const end = this.stunt.stands === 2 ? 1 : this.stunt.stands === 8 ? -1 : 0
        for (const m of [...this.men.QLD, ...this.men.NSW]) {
          m.tx += end * 21
          if (end && m.face) m.face = { x: m.face.x + end * 21, z: m.face.z }
        }
      }
    } else {
      const words = CARDS[type]
      if (words) this.card(words, THEIR_GAIN.has(type) ? flip(side) : side, type === 'TRY')
      else if (type !== 'COLOR') this.stunt.on = false
    }
    if (type === 'KICKOFF' || type === 'GOLDEN_POINT') this.flash = 1
    if (type === 'TRY') {
      this.flash = 0.8
      this.paper(side, 170)
    }
    this.ribbon = type === 'TRY' || type === 'RALLY' || type === 'FULL_TIME' ? (this.stunt.on ? this.stunt.side : side) : (event.live?.possession ?? 'QLD')
    // Nobody starts a Mexican wave in a close one.
    this.wave = Math.abs(qld - nsw) >= 24 && event.minute >= 55 && type !== 'FULL_TIME' ? 1 : 0
    if (first) this.flying = Math.max(this.flying, 0.6)
    this.nudge()
  }

  /** Line up a shot at goal, or `null` once it's over. */
  lineUp(tee: Tee | null): void {
    if (this.tee === tee) return
    this.tee = tee
    this.teeLanded = false
    if (tee) {
      this.stunt.on = false
      this.hopTo = { QLD: 0, NSW: 0 }
    }
    this.nudge()
  }

  /** Panels cover this much of the window, in pixels. Keep the action in what's left. */
  clear(right: number, bottom: number): void {
    this.insetTo = { right, bottom }
    this.nudge()
  }

  // ---- The card stunt ----

  private card(text: string, side: Side, close = false): void {
    const night = this.night
    if (!night) return
    const bowl = this.bowl
    const home = bowl.id === 'SUNCORP' ? 'QLD' : 'NSW'
    const share = side === 'NSW' ? night.blueCrowd : 1 - night.blueCrowd
    this.spell(text)
    const s = this.stunt
    s.side = side
    s.on = true
    const wide = s.width * 0.56
    // Keep it all inside one deck. Split across two, nobody can read it.
    const rows = rowsOf(bowl)
    const everyone = this.show_.mode === 'gate' || this.show_.mode === 'shield'
    const deck = rows.filter((r) => r.tier === (everyone ? bowl.tiers.length - 1 : 0))
    const fits = (deck.length - 3) / CARD_ROWS
    // As wide as the camera can see from where it'll be: close in behind a try, or up in the box.
    const tall = this.tall()
    const room = close ? (tall ? 25 : 34) : tall ? 34 : 62
    if (everyone) {
      // It's your ground. Everybody's holding one.
      const shot = gateShot(0, this.aspect(), true)
      const seen = 2 * (shot.eye[2] + bowl.halfZ + 45) * Math.tan((shot.fov * Math.PI) / 360) * this.aspect()
      s.scale = clamp((seen * 0.84) / wide, 0.8, fits)
      s.middle = 0
      s.stands = 1
    } else if (side === home && share > 0.6) {
      s.scale = clamp(room / wide, 0.8, fits)
      s.middle = 0
      s.stands = 15
    } else {
      // Away from home there's one bay of you, and it does what it can.
      const at = side === 'QLD' ? 0.25 : 0.75
      const round = perimeter(bowl, 8)
      const spot = spotAt(bowl, 8, at * round)
      s.scale = clamp(Math.min(room, share * round * 0.72) / wide, 0.6, fits)
      s.middle = spot.along
      s.stands = 1 << spot.side
    }
    // From the box the front rows are the ones you can see.
    s.row = deck[0].index + (everyone || close ? (deck.length - CARD_ROWS * s.scale) / 2 : 2)
    this.nudge()
  }

  private spell(text: string): void {
    if (this.stunt.text === text) return
    const columns = spellOut(text)
    this.stunt.text = text
    this.stunt.up = 0
    this.stunt.width = columns.length
    const { gl } = this
    // Bottom row first, which is how the seats count.
    const ink = new Uint8Array(columns.length * CARD_ROWS)
    columns.forEach((bits, x) => {
      for (let y = 0; y < CARD_ROWS; y++) if (bits & (1 << y)) ink[(CARD_ROWS - 1 - y) * columns.length + x] = 255
    })
    gl.bindTexture(gl.TEXTURE_2D, this.tex.text)
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, columns.length, CARD_ROWS, 0, gl.RED, gl.UNSIGNED_BYTE, ink)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
  }

  // ---- Bits in the air ----

  private paper(side: Side, n: number): void {
    if (this.still) return
    const { x, z } = this.scene.ball
    for (let i = 0; i < n; i++) {
      const cols = PAPER[side]
      this.bits.push({
        p: [x + (Math.random() - 0.5) * 60, 14 + Math.random() * 16, z * 0.5 + (Math.random() - 0.5) * 54],
        v: [(Math.random() - 0.5) * 2, -2.2 - Math.random() * 2, (Math.random() - 0.5) * 2],
        life: 6, age: -Math.random() * 0.6, size: 0.2 + Math.random() * 0.22, col: cols[i % cols.length], kind: 'paper',
      })
    }
  }

  private flame(x: number, z: number): void {
    for (let i = 0; i < 46; i++) {
      this.bits.push({
        p: [x + (Math.random() - 0.5) * 0.5, 0.2, z], v: [(Math.random() - 0.5) * 1.6, 9 + Math.random() * 7, (Math.random() - 0.5) * 1.6],
        life: 0.7 + Math.random() * 0.5, age: -Math.random() * 1.5 - 0.4, size: 0.5 + Math.random() * 0.6, col: FLAME[i % 3], kind: 'flame',
      })
    }
  }

  private divots(x: number, z: number): void {
    const wet = this.night?.wet
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + Math.random()
      this.bits.push({
        p: [x, 0.3, z], v: [Math.cos(a) * (2 + Math.random() * 3), 2.5 + Math.random() * 3, Math.sin(a) * (2 + Math.random() * 3)],
        life: 0.7, age: 0, size: 0.13 + Math.random() * 0.12, col: wet ? rgb('#b9cfdc') : i % 2 ? rgb('#3f6b34') : rgb('#6b5130'), kind: 'turf',
      })
    }
  }

  // ---- Building it ----

  private readonly lost = (e: Event) => {
    e.preventDefault()
    cancelAnimationFrame(this.raf)
  }

  private readonly restored = () => {
    if (this.dead) return
    this.build()
    this.fill()
    this.paint()
    const { text } = this.stunt
    this.stunt.text = ''
    if (text) this.spell(text)
    if (this.still) this.nudge()
    else this.raf = requestAnimationFrame(this.frame)
  }

  private build(): void {
    const { gl } = this
    this.sky = program(gl, SKY_V, SKY_F)
    this.crowd = program(gl, CROWD_V, CROWD_F)
    this.solid = program(gl, BOX_V, BOX_F)
    this.shell = program(gl, SHELL_V, SHELL_F)
    this.flat = program(gl, FLAT_V, FLAT_F)
    this.grass = program(gl, TURF_V, TURF_F)
    for (const k of ['none', 'crowd', 'shell', 'solid', 'flat', 'grass'] as const) this.vao[k] = gl.createVertexArray()!
    for (const k of ['crowd', 'shell', 'solid', 'flat'] as const) this.buf[k] = gl.createBuffer()!
    for (const k of ['text', 'atlas', 'grass'] as const) this.tex[k] = gl.createTexture()!

    gl.bindVertexArray(this.vao.crowd)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf.crowd)
    attributes(gl, [3, 2, 4], true)
    gl.bindVertexArray(this.vao.shell)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf.shell)
    attributes(gl, [3, 3, 2])
    gl.bindVertexArray(this.vao.flat)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf.flat)
    attributes(gl, [3, 2, 4])

    gl.bindVertexArray(this.vao.solid)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, cube(), gl.STATIC_DRAW)
    attributes(gl, [3, 3])
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf.solid)
    attributes(gl, [4, 4, 4, 4], true, 2)

    gl.bindVertexArray(this.vao.grass)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    const { halfX: x, halfZ: z } = TURF
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-x, 0, -z, 0, 0, x, 0, -z, 1, 0, x, 0, z, 1, 1, -x, 0, -z, 0, 0, x, 0, z, 1, 1, -x, 0, z, 0, 1]), gl.STATIC_DRAW)
    attributes(gl, [3, 2])
    gl.bindVertexArray(null)
  }

  /** Put the ground up and let everybody in. */
  private fill(): void {
    const { gl, night } = this
    if (!night) return
    this.bowl = BOWLS[night.venue]
    const seats = layOutSeats(this.bowl, night.blueCrowd)
    this.people = seats.length / SEAT
    this.stats.people = this.people
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf.crowd)
    gl.bufferData(gl.ARRAY_BUFFER, seats, gl.STATIC_DRAW)
    const { mesh, lamps, top } = buildShell(this.bowl)
    this.shellCount = mesh.length / SHELL
    this.lamps = lamps
    this.top = top
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf.shell)
    gl.bufferData(gl.ARRAY_BUFFER, mesh, gl.STATIC_DRAW)
  }

  /** Turf and numbers. */
  private paint(): void {
    const { gl } = this
    gl.bindTexture(gl.TEXTURE_2D, this.tex.grass)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, paintTurf(this.night?.wet ?? false))
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    const soft = gl.getExtension('EXT_texture_filter_anisotropic')
    if (soft) gl.texParameterf(gl.TEXTURE_2D, soft.TEXTURE_MAX_ANISOTROPY_EXT, 8)

    const c = document.createElement('canvas')
    c.width = c.height = ATLAS
    const g = c.getContext('2d')!
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.font = '62px VT323, monospace'
    g.fillStyle = '#fff'
    for (let n = 1; n <= 21; n++) g.fillText(String(n), (n % 8) * CELL + CELL / 2, Math.floor(n / 8) * CELL + CELL / 2)
    // A square of plain white, and a soft glow, in the bottom half.
    g.fillRect(0, 256, CELL, CELL)
    const glow = g.createRadialGradient(384, 384, 0, 384, 384, 126)
    glow.addColorStop(0, 'rgba(255,255,255,1)')
    glow.addColorStop(0.12, 'rgba(255,255,255,0.55)')
    glow.addColorStop(0.4, 'rgba(255,255,255,0.13)')
    glow.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = glow
    g.fillRect(256, 256, 256, 256)
    gl.bindTexture(gl.TEXTURE_2D, this.tex.atlas)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c)
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  }

  // ---- Every frame ----

  private aspect(): number {
    // What's left once the panels have had their share.
    const w = Math.max(200, window.innerWidth - this.insetTo.right)
    const h = Math.max(200, window.innerHeight - this.insetTo.bottom)
    // Which way up you're holding it doesn't change because a panel opened.
    return this.tall() ? Math.min(0.84, w / h) : Math.max(0.86, w / h)
  }

  private tall(): boolean {
    return window.innerWidth / window.innerHeight < 0.85
  }

  /** With less motion asked for, nothing runs on its own: each change is drawn once, finished. */
  private readonly nudge = () => {
    if (!this.still || this.queued || this.dead) return
    this.queued = true
    requestAnimationFrame((now) => {
      this.queued = false
      if (this.dead) return
      this.draw(now, 0)
      // A swinging aim can't be still. They've asked to take the kicks, so it swings.
      if (this.tee) this.nudge()
    })
  }

  private readonly frame = (now: number) => {
    this.raf = requestAnimationFrame(this.frame)
    // Flat out for the match; a stroll behind the menus and paperwork, to be kind to a phone battery.
    const gap = this.show_.mode === 'match' || this.flying > 0.05 ? 0 : this.show_.mode === 'gate' || this.show_.mode === 'shield' ? 30 : 48
    if (now - this.lastDraw < gap) return
    const dt = Math.min(0.05, (now - this.last) / 1000)
    this.last = now
    this.lastDraw = now
    this.draw(now, dt)
  }

  /**
   * Can't keep up? Draw it a bit coarser before dropping a single person from the crowd. Once it's been
   * easy going for a while, sharpen up again, and wait longer to try each time that turns out badly.
   */
  private pace(dt: number): void {
    if (dt === 0 || this.show_.mode !== 'match') return
    if (dt > 0.026) {
      this.slow++
      this.easy = 0
    } else {
      this.slow = Math.max(0, this.slow - 1.5)
      this.easy += dt
    }
    if (this.slow > 50 && this.sharp > 0.5) {
      this.sharp = Math.max(0.5, this.sharp * 0.8)
      this.slow = 0
      this.patience *= 2
    } else if (this.easy > this.patience && this.sharp < 1) {
      this.sharp = Math.min(1, this.sharp * 1.25)
      this.easy = 0
    }
  }

  private draw(now: number, dt: number): void {
    const { gl, still } = this
    if (gl.isContextLost() || !this.night) return
    this.pace(dt)
    this.clock += dt
    const t = still ? 0 : this.clock
    this.stats.frames++
    this.stats.sharp = this.sharp

    const dpr = Math.min(window.devicePixelRatio || 1, 2) * this.sharp
    const w = Math.max(1, Math.round(this.canvas.clientWidth * dpr))
    const h = Math.max(1, Math.round(this.canvas.clientHeight * dpr))
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w
      this.canvas.height = h
    }

    this.advance(now, dt)

    // Camera.
    const ease = still ? 1 : 1 - Math.exp(-dt * 7)
    this.inset.right += (this.insetTo.right - this.inset.right) * ease
    this.inset.bottom += (this.insetTo.bottom - this.inset.bottom) * ease
    const freeW = 1 - this.inset.right / Math.max(1, window.innerWidth)
    const freeH = 1 - this.inset.bottom / Math.max(1, window.innerHeight)
    const want = this.wanted(t)
    this.shot = still ? want : easeShot(this.shot, want, dt, this.flying > 0.02 ? 2.4 : this.tee ? 6 : 3.1 + this.rush * 0.5)
    this.flying *= Math.exp(-dt * 1.1)
    const { eye, at, fov } = this.shot
    const cam = lookAt(eye, at)
    const fovY = 2 * Math.atan(Math.tan((fov * Math.PI) / 360) / freeH)
    const tan = Math.tan(fovY / 2)
    const shiftX = -(1 - freeW)
    const shiftY = 1 - freeH
    const view = multiply(perspective(fovY, w / h, 0.8, 420, shiftX, shiftY), cam.view)

    gl.viewport(0, 0, w, h)
    gl.disable(gl.BLEND)
    gl.disable(gl.DEPTH_TEST)
    gl.depthMask(true)
    gl.clearColor(0.07, 0.01, 0.03, 1)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)

    gl.bindVertexArray(this.vao.none)
    this.sky.use()
    gl.uniform3fv(this.sky.at('uRight'), cam.right)
    gl.uniform3fv(this.sky.at('uUp'), cam.up)
    gl.uniform3fv(this.sky.at('uForward'), cam.forward)
    gl.uniform4f(this.sky.at('uLens'), (tan * w) / h, tan, -shiftX, -shiftY)
    gl.uniform1f(this.sky.at('uTime'), t)
    gl.uniform1f(this.sky.at('uWet'), this.night.wet ? 1 : 0)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    gl.enable(gl.DEPTH_TEST)

    this.drawStands(view, eye, t)
    this.collect(now, t)
    this.drawPlay(view, eye, cam.right, cam.up, t)
    this.tag(view)
  }

  private drawStands(view: Mat4, eye: Vec3, t: number): void {
    const { gl, stunt } = this
    // The lights drop a touch when the phones come out.
    const dim = 1 - this.torch * 0.35
    gl.bindVertexArray(this.vao.shell)
    this.shell.use()
    gl.uniformMatrix4fv(this.shell.at('uView'), false, view)
    gl.uniform3fv(this.shell.at('uEye'), eye)
    gl.uniform3fv(this.shell.at('uRibbon'), this.ribbon === 'QLD' ? MAROON : NAVY)
    gl.uniform3fv(this.shell.at('uRibbon2'), this.ribbon === 'QLD' ? GOLD : SKY)
    gl.uniform1f(this.shell.at('uTime'), t)
    gl.uniform1f(this.shell.at('uExcite'), this.excite)
    gl.uniform1f(this.shell.at('uDim'), dim)
    gl.drawArrays(gl.TRIANGLES, 0, this.shellCount)

    gl.bindVertexArray(this.vao.crowd)
    this.crowd.use()
    const c = this.crowd
    gl.uniformMatrix4fv(c.at('uView'), false, view)
    gl.uniform3fv(c.at('uEye'), eye)
    gl.uniform1f(c.at('uTime'), t)
    gl.uniform1f(c.at('uWave'), this.still ? 0 : this.wave)
    gl.uniform1f(c.at('uFlash'), this.still ? 0 : this.flash)
    gl.uniform1f(c.at('uTorch'), this.torch)
    gl.uniform1f(c.at('uDim'), dim)
    gl.uniform2f(c.at('uHop'), this.still ? 0 : this.hop.QLD, this.still ? 0 : this.hop.NSW)
    const everyone = this.show_.mode === 'gate' || this.show_.mode === 'shield'
    gl.uniform4f(c.at('uStunt'), stunt.up, everyone ? 2 : stunt.side === 'QLD' ? 0 : 1, stunt.scale, stunt.row)
    gl.uniform4f(c.at('uTextBox'), stunt.width, CARD_ROWS, stunt.middle, stunt.stands)
    gl.uniform3fv(c.at('uCard'), stunt.side === 'QLD' ? rgb('#5f0d27') : NAVY)
    gl.uniform3fv(c.at('uInk'), stunt.side === 'QLD' ? GOLD : rgb('#d6ecff'))
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, this.tex.text)
    gl.uniform1i(c.at('uText'), 0)
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 12, this.people)
  }

  private drawPlay(view: Mat4, eye: Vec3, right: Vec3, up: Vec3, t: number): void {
    const { gl, boxes } = this
    gl.bindVertexArray(this.vao.grass)
    this.grass.use()
    gl.uniformMatrix4fv(this.grass.at('uView'), false, view)
    gl.uniform3fv(this.grass.at('uEye'), eye)
    gl.uniform1f(this.grass.at('uWet'), this.night!.wet ? 1 : 0)
    gl.uniform1f(this.grass.at('uTime'), t)
    gl.uniform1f(this.grass.at('uDim'), 1 - this.torch * 0.2)
    gl.bindTexture(gl.TEXTURE_2D, this.tex.grass)
    gl.uniform1i(this.grass.at('uTex'), 0)
    gl.drawArrays(gl.TRIANGLES, 0, 6)

    gl.enable(gl.BLEND)
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
    gl.depthMask(false)
    const shadows = this.flats
    this.flats = []
    this.drawFlats(view, shadows)

    gl.depthMask(true)
    gl.disable(gl.BLEND)
    gl.bindVertexArray(this.vao.solid)
    this.solid.use()
    gl.uniformMatrix4fv(this.solid.at('uView'), false, view)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf.solid)
    gl.bufferData(gl.ARRAY_BUFFER, boxes.data.subarray(0, boxes.count * 16), gl.DYNAMIC_DRAW)
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, boxes.count)

    gl.enable(gl.BLEND)
    gl.depthMask(false)
    this.drawFlats(view, this.numbers)
    // Lights last, and additive: they flare over whatever's in front.
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE)
    const glow: number[] = []
    const size = this.bowl.towers ? 26 : 13
    for (const l of this.lamps) billboard(glow, l, right, up, size, [1, 0.95, 0.8, this.bowl.towers ? 0.9 : 0.5])
    this.drawFlats(view, glow)
    gl.depthMask(true)
    gl.disable(gl.BLEND)
  }

  private numbers: number[] = []

  private drawFlats(view: Mat4, data: number[]): void {
    if (data.length === 0) return
    const { gl } = this
    gl.bindVertexArray(this.vao.flat)
    this.flat.use()
    gl.uniformMatrix4fv(this.flat.at('uView'), false, view)
    gl.bindTexture(gl.TEXTURE_2D, this.tex.atlas)
    gl.uniform1i(this.flat.at('uTex'), 0)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf.flat)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.DYNAMIC_DRAW)
    gl.drawArrays(gl.TRIANGLES, 0, data.length / 9)
  }

  private wanted(t: number): Shot {
    const aspect = this.aspect()
    const mode = this.show_.mode
    if (this.tee) return kickShot(this.teeSpot(), this.tee.half, aspect)
    if (mode === 'gate' || mode === 'shield') return gateShot(t, aspect, this.still)
    if (mode === 'sheet') return sheetShot(aspect)
    if (mode === 'lap') return lapShot(t, this.bowl.halfX, aspect)
    const e = this.event
    if (!e || e.type === 'HALF_TIME' || e.type === 'FULL_TIME') return this.still ? boxShot(0, 0, aspect) : e?.type === 'FULL_TIME' && e.score.qld !== e.score.nsw ? this.lapOfHonour(t, aspect) : lapShot(t, this.bowl.halfX, aspect)
    const age = (this.clock - this.changedAt) * this.rush
    if (this.still) return boxShot(this.scene.ball.x, this.scene.ball.z, aspect)
    if (e.type === 'TRY' && age > 0.35) return tryShot(this.scene.ball.x, this.scene.ball.z, e.side === 'QLD' ? 1 : -1, age, aspect)
    if (this.scene.duel) return boxShot(this.scene.ball.x + (e.live?.possession === 'QLD' ? 5 : -5), this.scene.ball.z, aspect, 0.8)
    if (e.type === 'LINE_BREAK') return boxShot(this.ball.x, this.ball.z, aspect, 0.55)
    if (e.type === 'RALLY') return boxShot(this.scene.ball.x, this.scene.ball.z, aspect, 0.2)
    if (e.type === 'DECISION') return boxShot(this.scene.ball.x, this.scene.ball.z, aspect, 0.35)
    return boxShot(this.ball.x, this.ball.z, aspect)
  }

  /** Go and stand in front of the people who are singing. */
  private lapOfHonour(t: number, aspect: number): Shot {
    if (this.stunt.stands === 2) return endShot(t, 1, aspect)
    if (this.stunt.stands === 8) return endShot(t, -1, aspect)
    return gateShot(t, aspect, false)
  }

  private teeSpot(): Vec3 {
    const tee = this.tee!
    return [50 - Math.max(11, tee.metresOut), 0, tee.from === 'LEFT' ? -17 : tee.from === 'RIGHT' ? 17 : 0]
  }

  private advance(now: number, dt: number): void {
    const { still, rush } = this
    const e = this.event
    const age = (this.clock - this.changedAt) * rush
    const toward = still ? 1 : 1 - Math.exp(-dt * 5)
    for (const s of ['QLD', 'NSW'] as Side[]) this.hop[s] += (this.hopTo[s] - this.hop[s]) * toward
    this.excite += (Math.max(this.hopTo.QLD, this.hopTo.NSW) - this.excite) * toward
    this.flash = Math.max(0, this.flash - dt * 0.3)
    const s = this.stunt
    s.up = still ? (s.on ? 1 : 0) : clamp(s.up + (s.on ? dt * 1.5 * Math.min(2, rush) : -dt * 2.4), 0, 1)

    this.place(now)
    const all = [...this.men.QLD, ...this.men.NSW]
    for (const m of all) {
      const wasDown = m.limbs.lean > 1.1
      moveMan(m, dt, rush, still)
      if (!still && !wasDown && m.limbs.lean > 1.1 && m.pose === 'down') this.divots(m.x, m.z)
      const jumping = !still && m.pose === 'joy'
      m.hop = jumping ? Math.abs(Math.sin(this.clock * 6.4 + m.slot * 1.3)) * 0.55 : 0
    }
    moveMan(this.ref, dt, rush, still)

    // The ball.
    const b = this.ball
    const { flight } = this.scene
    if (flight && e) {
      const t = still ? 1 : Math.min(1, age / flight.time)
      b.x = flight.from.x + (flight.to.x - flight.from.x) * t
      b.z = flight.from.z + (flight.to.z - flight.from.z) * t
      b.y = 0.4 + Math.sin(Math.PI * t) * flight.height
      b.spin = t * 22
    } else if (this.holder) {
      const h = this.men[this.holder.side][this.holder.slot]
      const p = this.pass
      const t = p ? Math.min(1, (this.clock - p.at) / p.time) : 1
      if (p && t < 1) {
        b.x = p.x + (h.x - p.x) * t
        b.z = p.z + (h.z - p.z) * t
        b.y = 1.5 + Math.sin(Math.PI * t) * 0.7
        b.spin = t * 9
      } else {
        this.pass = null
        b.x = h.x
        b.z = h.z
        b.y = 1.4
      }
    } else {
      const k = still ? 1 : 1 - Math.exp(-dt * 7 * rush)
      b.x += (this.scene.ball.x - b.x) * k
      b.z += (this.scene.ball.z - b.z) * k
      b.y += (0.42 - b.y) * k
    }

    for (const p of this.bits) {
      p.age += dt
      if (p.age < 0) continue
      p.p[0] += p.v[0] * dt
      p.p[1] += p.v[1] * dt
      p.p[2] += p.v[2] * dt
      if (p.kind === 'turf') p.v[1] -= 13 * dt
      if (p.kind === 'paper') p.v[0] += Math.sin(this.clock * 3 + p.life * 9 + p.p[1]) * dt * 3
    }
    this.bits = this.bits.filter((p) => p.age < p.life && p.p[1] > 0)
  }

  /** Where everyone stands when it isn't a match event telling them. */
  private place(now: number): void {
    const show = this.show_
    const line = (m: Man, x: number, z: number, pose: Man['pose'], face: { x: number; z: number } | null) => {
      m.tx = x
      m.tz = z
      m.pose = pose
      m.face = face
      m.hidden = false
    }
    const tall = this.aspect() < 0.85
    if (this.tee) {
      const [x, , z] = this.teeSpot()
      const { flight } = this.tee.read(now)
      this.men.QLD.forEach((m, i) => {
        // The kicker's to the left of it. Everybody else is behind you, holding their breath.
        if (i === 6) line(m, x - (flight ? 0.7 : 1.8), z - (flight ? 1.1 : 2.9), flight ? 'kick' : 'stand', { x: 50, z: 0 })
        else line(m, x - 24 - i, z + (i - 6) * 2, 'stand', { x: 50, z: 0 })
      })
      this.men.NSW.forEach((m, i) => line(m, 53.5, (i - 6) * 1.7 + (i % 2) * 0.5, 'stand', { x, z }))
      this.ref.tx = x - 14
      this.ref.tz = z + 12
      return
    }
    if (show.mode === 'gate') {
      // Front on, arms linked for the anthem.
      const gap = tall ? 1.42 : 1.5
      this.men.QLD.forEach((m, i) => line(m, -(2 + (tall ? Math.floor(i / 2) * 1.5 : i * gap)), 9 - (tall ? (i % 2) * 2.4 : 0), 'stand', { x: -(2.2 + i * gap), z: 90 }))
      this.men.NSW.forEach((m, i) => line(m, 2 + (tall ? Math.floor(i / 2) * 1.5 : i * gap), 9 - (tall ? (i % 2) * 2.4 : 0), 'stand', { x: 2.2 + i * gap, z: 90 }))
      this.ref.tx = 0
      this.ref.tz = 4
      this.ref.face = { x: 0, z: 90 }
    } else if (show.mode === 'shield') {
      const won = show.winner
      this.men[won].forEach((m, i) => line(m, (i - 6) * 1.55, 7 + (i % 2) * 1.4, 'joy', { x: (i - 6) * 1.55, z: 90 }))
      this.men[flip(won)].forEach((m, i) => line(m, (i % 2 ? 1 : -1) * (17 + i * 1.7), 11 + ((i * 5) % 4), 'gutted', null))
    } else if (show.mode === 'sheet') {
      kickOffScene().QLD.forEach((_, i) => {
        const [x, z] = SHEET[i]
        line(this.men.QLD[i], x, z, 'stand', { x: 60, z })
        this.men.QLD[i].hidden = !show.filled[i]
      })
      this.men.NSW.forEach((m) => (m.hidden = true))
    } else if (show.mode === 'lap') {
      const s = kickOffScene()
      this.men.QLD.forEach((m, i) => line(m, s.QLD[i].x, s.QLD[i].z, 'stand', { x: 0, z: 0 }))
      this.men.NSW.forEach((m, i) => line(m, s.NSW[i].x, s.NSW[i].z, 'stand', { x: 0, z: 0 }))
    }
  }

  /** Everything made of boxes, plus shadows and numbers. */
  private collect(now: number, t: number): void {
    const { boxes, still } = this
    boxes.reset()
    this.numbers = []
    const e = this.event
    const mud = this.night!.wet && e ? e.minute / 80 : 0
    const show = this.show_

    // Posts at both ends, pads in the home colours of each.
    for (const s of [-1, 1]) {
      for (const z of [-2.75, 2.75]) {
        boxes.box(s * 50, 7, z, 0.26, 14, 0.26, WHITE, 1.95)
        boxes.box(s * 50, 1.05, z, 0.9, 2.1, 0.9, s < 0 ? MAROON : rgb('#1e64b4'))
      }
      boxes.box(s * 50, 3, 0, 0.24, 0.26, 5.5, WHITE, 1.95)
      for (const z of [-34, 34]) for (const x of [50, 59]) boxes.box(s * x, 0.65, z, 0.2, 1.3, 0.2, GOLD)
    }

    const men = [...this.men.QLD, ...this.men.NSW, this.ref]
    for (const m of men) {
      if (m.hidden) continue
      const has = !!this.holder && this.holder.side === m.side && this.holder.slot === m.slot && !this.pass && this.show_.mode === 'match' && !this.tee
      const { at, right, up, out } = pushMan(boxes, m, { mud: m.side === 'REF' ? 0 : mud, ball: has })
      this.shadow(m.x, m.z, MAN_SCALE, 0.17)
      if (m.side !== 'REF' && m.number > 0) this.number(m.number, at, right, up, out, m.side === 'QLD' ? GOLD : NAVY)
    }
    if (show.mode === 'sheet') this.spots(show.filled, show.picking, t)

    const held = this.holder && !this.pass
    if (show.mode === 'match' && !this.tee && !held) {
      pushBall(boxes, this.ball.x, this.ball.y, this.ball.z, this.ball.spin)
      this.blob(this.ball.x, this.ball.z, 0.5, 0.4)
    }
    if (show.mode === 'gate') {
      pushBall(boxes, 0, 0.75, 11, Math.PI / 2, 1.35)
      this.blob(0, 11, 0.6, 0.35)
      this.bronze(show.bronze, show.ibis)
      if (!still) this.toad(now)
    }
    if (show.mode === 'shield') this.shield(show.winner, t)
    if (this.tee) this.kick(now, t)

    if (this.scene.duel && show.mode === 'match' && !this.tee) {
      const { runner } = this.scene.duel
      const m = this.men[runner.side][runner.slot]
      const r = 2.5 + (still ? 0 : Math.sin(t * 6) * 0.3)
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * Math.PI * 2 + t * 0.8
        boxes.box(m.x + Math.cos(a) * r, 0.1, m.z + Math.sin(a) * r, 0.34, 0.12, 0.34, GOLD, 2)
      }
    }

    for (const p of this.bits) {
      if (p.age < 0) continue
      const left = 1 - p.age / p.life
      if (p.kind === 'flame') boxes.box(p.p[0], p.p[1], p.p[2], p.size * left, p.size * left * 1.4, p.size * left, p.col, 2.1)
      else if (p.kind === 'paper') {
        const a = this.clock * 5 + p.life * 7 + p.p[0]
        boxes.axes([Math.cos(a) * p.size, Math.sin(a) * p.size, 0], [0, 0, p.size * 1.5], [0.02, 0, 0], p.p, p.col, 1.9)
      } else boxes.box(p.p[0], p.p[1], p.p[2], p.size, p.size, p.size, p.col)
    }
    if (this.night!.wet) this.rain(t)
  }

  /** Four towers, four shadows. Every night game you've ever been to. */
  private shadow(x: number, z: number, size: number, dark: number): void {
    for (const [dx, dz] of [[1, 0.6], [-1, 0.6], [1, -0.6], [-1, -0.6]]) {
      const l = Math.hypot(dx, dz)
      const ux = dx / l
      const uz = dz / l
      const w = 0.3 * size
      const len = 1.9 * size
      quad(this.flats, [x - uz * w, 0.03, z + ux * w], [x + uz * w, 0.03, z - ux * w], [x + ux * len + uz * w * 0.7, 0.03, z + uz * len - ux * w * 0.7], [x + ux * len - uz * w * 0.7, 0.03, z + uz * len + ux * w * 0.7], PLAIN, [0, 0.02, 0, dark])
    }
    this.blob(x, z, 0.5 * size, dark * 1.6)
  }

  private blob(x: number, z: number, r: number, dark: number): void {
    quad(this.flats, [x - r, 0.04, z - r * 0.7], [x + r, 0.04, z - r * 0.7], [x + r, 0.04, z + r * 0.7], [x - r, 0.04, z + r * 0.7], PLAIN, [0, 0.02, 0, dark])
  }

  private number(n: number, at: Vec3, right: Vec3, up: Vec3, out: Vec3, col: Vec3): void {
    const s = 0.33 * MAN_SCALE
    const p = (x: number, y: number): Vec3 => [0, 1, 2].map((i) => at[i] + right[i] * x * s + up[i] * y * s + out[i] * 0.06) as Vec3
    const u = (n % 8) * CELL
    const v = Math.floor(n / 8) * CELL
    // Seen from behind, his right is your right.
    quad(this.numbers, p(-1, 1), p(1, 1), p(1, -1), p(-1, -1), [u / ATLAS, v / ATLAS, (u + CELL) / ATLAS, (v + CELL) / ATLAS], [...col, 1])
  }

  /** Empty spots on the team sheet, waiting for someone. */
  private spots(filled: boolean[], picking: number | null, t: number): void {
    SHEET.forEach(([x, z], i) => {
      const on = picking === i
      if (filled[i] && !on) return
      const r = 1.5 + (on && !this.still ? Math.sin(t * 5) * 0.16 : 0)
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2 + (on ? t : 0)
        this.boxes.box(x + Math.cos(a) * r, 0.08, z + Math.sin(a) * r, 0.3, 0.1, 0.3, on ? GOLD : WHITE, on ? 2 : 1.5)
      }
    })
  }

  /** Your greats, up along the far touchline where everyone can see them. One of them has company. */
  private bronze(count: number, ibis: number): void {
    const { boxes } = this
    const half = this.aspect() < 0.85 ? 9 : 26
    const shown = Math.min(count, Math.floor(half / 4.4) * 2)
    for (let i = 0; i < shown; i++) {
      const x = (i % 2 ? 1 : -1) * (4.6 + Math.floor(i / 2) * 5.2)
      const z = -7
      boxes.box(x, 0.9, z, 2.5, 1.8, 2.5, rgb('#8b7f86'))
      boxes.box(x, 1.85, z, 2.8, 0.2, 2.8, rgb('#b3a7ac'))
      boxes.box(x, 1.0, z + 1.28, 1.1, 0.6, 0.06, GOLD)
      const m = newMan('QLD', i, x, z)
      m.heading = 0
      m.limbs = i % 3 === 0 ? { lean: 0, drop: 0, armL: 0.2, armR: 2.95, legL: 0.1, legR: -0.1 } : i % 3 === 1 ? { lean: 0.25, drop: 0, armL: -0.8, armR: 0.9, legL: 1, legR: -0.7 } : { lean: 0.12, drop: 0, armL: 1.55, armR: 0.8, legL: 0.5, legR: -0.4 }
      pushMan(boxes, m, { bronze: true, scale: 1.3, y: 1.95, ball: i % 3 !== 0 })
      this.shadow(x, z, 1.9, 0.14)
      if (i === ibis) {
        // Every statue in Brisbane has an ibis on it sooner or later.
        const y = 1.95 + 1.98 * MAN_SCALE * 1.3
        const white = rgb('#f2ede4')
        const black = rgb('#1c1418')
        for (const s of [-0.14, 0.14]) boxes.box(x + s, y + 0.2, z, 0.07, 0.5, 0.07, black)
        boxes.box(x, y + 0.66, z, 1, 0.5, 0.5, white)
        boxes.box(x + 0.55, y + 0.62, z, 0.3, 0.24, 0.36, black)
        boxes.box(x - 0.5, y + 1.05, z, 0.18, 0.5, 0.18, black)
        boxes.box(x - 0.6, y + 1.3, z, 0.34, 0.26, 0.26, black)
        boxes.box(x - 0.86, y + 1.18, z, 0.3, 0.1, 0.1, black)
        boxes.box(x - 1.0, y + 1.0, z, 0.09, 0.34, 0.1, black)
      }
    }
  }

  /**
   * Every so often a cane toad crosses the ground. Queensland are the Cane Toads, so nobody chases it
   * off. It only turns up once you've sat there a while, and it never asks for anything.
   */
  private toadFrom = -1
  private toad(now: number): void {
    if (this.toadFrom < 0) this.toadFrom = now + 14_000
    if (now < this.toadFrom) return
    const since = (now - this.toadFrom) % 47_000
    const trip = Math.floor((now - this.toadFrom) / 47_000)
    const wide = this.aspect() < 0.85 ? 11 : 21
    const hops = since / 760
    const reach = 1.5
    // Sits and has a think at halfway.
    const mid = Math.ceil(wide / reach)
    const rest = hops > mid ? Math.min(3, hops - mid) : 0
    const done = hops - rest
    const thinking = rest > 0 && rest < 3
    const t = thinking ? 1 : Math.min(1, (done % 1) * 2)
    const along = -wide + ((thinking ? mid - 1 : Math.floor(done)) + t) * reach
    if (along > wide + 2) return
    const dir = trip % 2 ? -1 : 1
    const x = along * dir
    const z = 17
    const y = t < 1 ? Math.sin(Math.PI * t) * 0.9 : 0
    const brown = rgb('#94713a')
    const dark = rgb('#5c421e')
    const { boxes } = this
    this.blob(x, z, 0.8, 0.35)
    boxes.box(x, y + 0.42, z, 1.15, 0.52, 0.9, rgb('#7a5a2c'))
    boxes.box(x + dir * 0.1, y + 0.74, z, 0.8, 0.24, 0.7, brown)
    boxes.box(x + dir * 0.62, y + 0.72, z, 0.42, 0.4, 0.66, brown)
    boxes.box(x, y + 0.2, z, 1, 0.14, 0.8, rgb('#d9c48a'))
    for (const s of [-1, 1]) {
      boxes.box(x + dir * 0.7, y + 0.98, z + s * 0.24, 0.17, 0.17, 0.17, GOLD, 1.9)
      boxes.box(x + dir * 0.42, y + 0.14, z + s * 0.5, 0.36, 0.14, 0.16, dark)
      boxes.box(x - dir * (y > 0 ? 0.85 : 0.5), y + (y > 0 ? 0.24 : 0.24), z + s * 0.5, y > 0 ? 0.7 : 0.5, y > 0 ? 0.14 : 0.36, 0.2, dark)
    }
  }

  private shield(winner: Side, t: number): void {
    const { boxes } = this
    const won = this.men[winner][6]
    const y = 4.4 + (this.still ? 0 : (Math.sin(t * 2.6) + 1) * 0.18)
    const z = won.z + 0.4
    const x = won.x
    ;[2, 2.3, 2.3, 2.3, 2.2, 1.9, 1.5, 0.9].forEach((w, r) => {
      boxes.box(x, y + 1.9 - r * 0.32, z, w, 0.32, 0.24, rgb('#5b3216'))
      if (w > 1) boxes.box(x, y + 1.9 - r * 0.32, z + 0.08, w - 0.4, 0.32, 0.22, rgb('#8a5226'))
    })
    boxes.box(x, y + 1, z + 0.16, 0.95, 0.95, 0.22, rgb('#e8edf2'), 1.95)
    for (const [dx, dy] of [[-0.85, 1.6], [0.85, 1.6], [-0.85, 0.8], [0.85, 0.8], [-0.5, 0.1], [0.5, 0.1]]) boxes.box(x + dx, y + dy, z + 0.14, 0.2, 0.2, 0.24, GOLD, 1.95)
    if (!this.still && this.bits.length < 220 && Math.random() < 0.5) this.paper(winner, 6)
  }

  private kick(now: number, t: number): void {
    const { boxes } = this
    const tee = this.tee!
    const { aim, flight } = tee.read(now)
    const [x, , z] = this.teeSpot()
    // The aim's own numbers, laid across the goal line: between the posts there is between them here.
    const across = (a: number) => ((a - tee.posts) / tee.half) * 2.75
    boxes.box(x, 0.12, z, 0.5, 0.24, 0.5, rgb('#e4a534'))
    const goal = 6
    if (!flight) {
      pushBall(boxes, x, 0.85, z, Math.PI / 2)
      const mark = across(aim)
      const on = Math.abs(mark) <= 2.75
      const size = Math.hypot(50 - x, z) * 0.012 + 0.16
      for (let i = 1; i < 10; i++) {
        const k = i / 10
        boxes.box(x + (50 - x) * k, 1 + (goal - 1) * k, z + (mark - z) * k, 0.12 + size * k * 0.5, 0.12 + size * k * 0.5, 0.12 + size * k * 0.5, rgb('#fff6dc'), 1.75)
      }
      const col = on ? GOLD : WHITE
      boxes.box(49.3, goal, mark, 0.1, size * 5.6, size * 5.6, DEEP, 1.6)
      boxes.box(49.1, goal, mark, 0.1, size * 0.9, size * 4.6, col, 2.1)
      boxes.box(49.1, goal, mark, 0.1, size * 4.6, size * 0.9, col, 2.1)
      if (on) boxes.box(49, goal, mark, 0.1, size * 2.4, size * 2.4, col, 2.1)
    } else {
      const f = flight
      const target = across(f.aim)
      const side = target < 0 ? -1 : 1
      const hit = f.strike === 'POST'
      // Off the paint: it reaches the upright, then goes in or stays out.
      const reach = hit ? Math.min(1, f.t / 0.75) : f.t
      const gate = hit ? side * 2.75 : target
      let bx = x + (50 - x) * reach
      let bz = z + (gate - z) * reach
      let by = 0.8 + (goal - 0.8) * (1 - (1 - reach) ** 2.4) + Math.sin(Math.PI * reach) * 3.4
      if (hit && f.t > 0.75) {
        const after = (f.t - 0.75) / 0.25
        bz += (f.made ? -side : side) * after * 2.4
        by += after * (f.made ? 0.6 : -3)
        bx += after * (f.made ? 5 : -3)
      }
      pushBall(boxes, bx, by, bz, f.t * 24)
      this.blob(bx, bz, 0.5, 0.35)
      if (f.t >= 1 && !this.teeLanded) {
        this.teeLanded = true
        this.hopTo = f.made ? { QLD: 1, NSW: 0 } : { QLD: 0, NSW: 0.6 }
        if (f.made) this.flash = 0.5
      }
    }
    // Two touch judges behind the posts. Flags up means it's good, and everyone at the ground knows it.
    const good = !!flight && flight.t >= 1 && flight.made
    for (const s of [-1, 1]) {
      const m = newMan('REF', s < 0 ? 1 : 2, 52, s * 4.6)
      m.heading = -Math.PI / 2
      m.limbs = { ...m.limbs, armL: s < 0 ? 0.1 : good ? 2.9 : 0.1, armR: s > 0 ? 0.1 : good ? 2.9 : 0.1 }
      pushMan(boxes, m)
      const top = good ? 5.6 : 1.1
      boxes.box(52, top - 0.6, s * 5.2, 0.08, 1.9, 0.08, WHITE, 1.9)
      boxes.box(52, top, s * 5.65, 0.08, 0.6, 0.85, rgb('#e2533f'), good ? 2 : 1)
    }
    void t
  }

  private rain(t: number): void {
    const [ex, , ez] = this.shot.at
    const eye = this.shot.eye
    const lean = 0.16
    for (let i = 0; i < 420; i++) {
      const a = (i * 0.61803) % 1
      const b = (i * 0.41421) % 1
      const fall = (((i * 0.7321) % 1) + t * (1.15 + a * 0.3)) % 1
      const near = i % 3 === 0
      // Some of it's out over the pitch; some of it's running down the glass.
      const cx = near ? eye[0] + (ex - eye[0]) * 0.22 : ex
      const cz = near ? eye[2] + (ez - eye[2]) * 0.22 : ez
      const y = (1 - fall) * (near ? eye[1] + 6 : 30)
      const s = near ? 0.45 : 1
      this.boxes.axes([0.045 * s, 0, 0], [lean * 1.3 * s, 1.5 * s, 0], [0, 0, 0.045 * s], [cx + (a - 0.5) * (near ? 34 : 92) - y * lean * -1, y, cz + (b - 0.5) * (near ? 20 : 74)], rgb('#a9c4d6'), 1.42)
    }
  }

  // ---- Names over heads ----

  private tag(view: Mat4): void {
    const tags: Tag[] = []
    const e = this.event
    const name = (who: Who, text: string, below: boolean) => {
      const m = this.men[who.side][who.slot]
      const y = below ? -0.2 : 3.3 + (m.limbs.drop < -0.5 ? -1 : 0)
      const p = [0, 1, 3].map((r) => view[r] * m.x + view[4 + r] * y + view[8 + r] * m.z + view[12 + r])
      if (p[2] <= 0) return
      tags.push({ text: text.split(/\s+/).at(-1) ?? text, side: who.side, below, x: (p[0] / p[2]) * 0.5 + 0.5, y: 0.5 - (p[1] / p[2]) * 0.5 })
    }
    if (e && this.show_.mode === 'match' && !this.tee) {
      const away = e.decision?.away
      if (this.scene.duel && away) {
        name(this.scene.duel.runner, away.runner, false)
        name(this.scene.duel.last, away.last, true)
      } else if (CARRIES.has(e.type) && e.attacker && this.scene.carrier) name(this.scene.carrier, e.attacker.name, false)
    }
    this.onTags(tags)
  }

  /** How many rows deep the place is. */
  get rows(): number {
    return rowsOf(this.bowl).length
  }

  get roof(): number {
    return this.top
  }
}

/** Your thirteen as they'd line up on the whiteboard: forwards at the front, fullback at the back. */
export const SHEET: Array<[x: number, z: number]> = [
  [-44, 0], [-34, 24], [-31, 14.5], [-31, -14.5], [-34, -24], [-25, -9], [-25, 9],
  [-9, -6.4], [-9, 0], [-9, 6.4], [-14, -14], [-14, 14], [-17, 0],
]

const PLAIN: [number, number, number, number] = [0.02, 0.52, 0.08, 0.6]

function quad(out: number[], a: Vec3, b: Vec3, c: Vec3, d: Vec3, [u0, v0, u1, v1]: number[], col: number[]): void {
  out.push(...a, u0, v0, ...col, ...b, u1, v0, ...col, ...c, u1, v1, ...col, ...a, u0, v0, ...col, ...c, u1, v1, ...col, ...d, u0, v1, ...col)
}

function billboard(out: number[], at: Vec3, right: Vec3, up: Vec3, r: number, col: number[]): void {
  const p = (x: number, y: number): Vec3 => [0, 1, 2].map((i) => at[i] + (right[i] * x + up[i] * y) * r) as Vec3
  quad(out, p(-1, 1), p(1, 1), p(1, -1), p(-1, -1), [0.5, 0.5, 1, 1], col)
}

/** A one-metre cube: 36 corners, each with its face's direction. */
function cube(): Float32Array {
  const out: number[] = []
  for (const axis of [0, 1, 2]) {
    for (const s of [-1, 1]) {
      const n = [0, 0, 0]
      n[axis] = s
      const [u, v] = [(axis + 1) % 3, (axis + 2) % 3]
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) {
        const p = [0, 0, 0]
        p[axis] = s * 0.5
        p[u] = a * 0.5
        p[v] = b * 0.5
        out.push(...p, ...n)
      }
    }
  }
  return new Float32Array(out)
}

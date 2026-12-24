import type { MatchEvent } from '../engine'

/**
 * Match-day sound, all generated in the browser: no audio files, nothing to licence. A bed of crowd
 * noise that swells with the game, plus whistle, siren, boot and collision.
 */
const MUTE_KEY = 'maroon.muted.v1'

export function loadMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === '1'
  } catch {
    return false
  }
}

export function saveMuted(muted: boolean): void {
  try {
    localStorage.setItem(MUTE_KEY, muted ? '1' : '0')
  } catch {
    // The setting just won't be remembered.
  }
}

export class MatchSound {
  private ctx: AudioContext | null = null
  private readonly blueCrowd: number

  constructor(blueCrowd: number) {
    this.blueCrowd = blueCrowd
  }

  private master!: GainNode
  private crowd!: GainNode
  private tone!: BiquadFilterNode
  private noise!: AudioBuffer
  private bed: AudioBufferSourceNode | null = null
  private bootedAt = -10

  start(muted: boolean, wet = false): void {
    if (this.ctx || typeof AudioContext === 'undefined') return
    const ctx = new AudioContext()
    this.ctx = ctx
    this.master = ctx.createGain()
    this.master.gain.value = muted ? 0 : 0.5
    this.master.connect(ctx.destination)

    // Pink-ish noise: closer to thirty thousand throats than white noise is.
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate)
    const data = this.noise.getChannelData(0)
    let a = 0
    let b = 0
    let c = 0
    for (let i = 0; i < data.length; i++) {
      const w = Math.random() * 2 - 1
      a = 0.997 * a + w * 0.03
      b = 0.963 * b + w * 0.08
      c = 0.57 * c + w * 0.25
      data[i] = (a + b + c) * 0.6
    }
    this.tone = ctx.createBiquadFilter()
    this.tone.type = 'bandpass'
    this.tone.frequency.value = 520
    this.tone.Q.value = 0.6
    this.crowd = ctx.createGain()
    this.crowd.gain.value = 0.16
    this.bed = ctx.createBufferSource()
    this.bed.buffer = this.noise
    this.bed.loop = true
    this.bed.connect(this.tone).connect(this.crowd).connect(this.master)
    this.bed.start()
    if (wet) this.rain()
    void ctx.resume().catch(() => undefined)
  }

  /** Steady rain on a tin roof, under everything else. */
  private rain(): void {
    const ctx = this.ctx!
    const src = ctx.createBufferSource()
    src.buffer = this.noise
    src.loop = true
    src.playbackRate.value = 1.7
    const hiss = ctx.createBiquadFilter()
    hiss.type = 'highpass'
    hiss.frequency.value = 2600
    const level = ctx.createGain()
    level.gain.value = 0.22
    src.connect(hiss).connect(level).connect(this.master)
    src.start(0, 1.3)
  }

  setMuted(muted: boolean): void {
    if (this.ctx) this.master.gain.setTargetAtTime(muted ? 0 : 0.5, this.ctx.currentTime, 0.05)
  }

  stop(): void {
    void this.ctx?.close().catch(() => undefined)
    this.ctx = null
  }

  /** Lift the crowd to `peak`, hold, then fall back to `rest`. */
  private swell(peak: number, freq: number, hold: number, rest: number): void {
    const ctx = this.ctx!
    const t = ctx.currentTime
    this.crowd.gain.cancelScheduledValues(t)
    this.tone.frequency.cancelScheduledValues(t)
    this.crowd.gain.setTargetAtTime(peak, t, 0.09)
    this.tone.frequency.setTargetAtTime(freq, t, 0.12)
    this.crowd.gain.setTargetAtTime(rest, t + hold, 0.9)
    this.tone.frequency.setTargetAtTime(520, t + hold, 1)
  }

  private burst(freq: number, gain: number, length: number): void {
    const ctx = this.ctx!
    const src = ctx.createBufferSource()
    src.buffer = this.noise
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = freq
    const g = ctx.createGain()
    const t = ctx.currentTime
    g.gain.setValueAtTime(gain, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + length)
    src.connect(filter).connect(g).connect(this.master)
    src.start(t, Math.random() * 3, length)
  }

  private whistle(blasts: number): void {
    const ctx = this.ctx!
    for (let i = 0; i < blasts; i++) {
      const t = ctx.currentTime + i * 0.32
      const osc = ctx.createOscillator()
      const trill = ctx.createOscillator()
      const depth = ctx.createGain()
      const g = ctx.createGain()
      osc.type = 'square'
      osc.frequency.value = 2350
      trill.frequency.value = 32
      depth.gain.value = 130
      trill.connect(depth).connect(osc.frequency)
      g.gain.setValueAtTime(0, t)
      g.gain.linearRampToValueAtTime(0.045, t + 0.02)
      g.gain.setValueAtTime(0.045, t + 0.18)
      g.gain.linearRampToValueAtTime(0, t + 0.24)
      osc.connect(g).connect(this.master)
      osc.start(t)
      trill.start(t)
      osc.stop(t + 0.26)
      trill.stop(t + 0.26)
    }
  }

  private siren(): void {
    const ctx = this.ctx!
    const t = ctx.currentTime
    for (const f of [311, 392]) {
      const osc = ctx.createOscillator()
      const g = ctx.createGain()
      osc.type = 'sawtooth'
      osc.frequency.value = f
      g.gain.setValueAtTime(0, t)
      g.gain.linearRampToValueAtTime(0.05, t + 0.08)
      g.gain.setValueAtTime(0.05, t + 1.5)
      g.gain.linearRampToValueAtTime(0, t + 1.8)
      osc.connect(g).connect(this.master)
      osc.start(t)
      osc.stop(t + 1.85)
    }
  }

  /** Boot on ball, for a kick the player struck. The event that follows then leaves its own thump out. */
  boot(): void {
    if (!this.ctx) return
    this.bootedAt = this.ctx.currentTime
    this.burst(210, 0.85, 0.12)
  }

  /** Lining one up. At home you could hear a pin drop; away they let the kicker have it. */
  hush(): void {
    if (!this.ctx) return
    const away = this.blueCrowd > 0.5
    this.crowd.gain.cancelScheduledValues(this.ctx.currentTime)
    this.tone.frequency.cancelScheduledValues(this.ctx.currentTime)
    this.crowd.gain.setTargetAtTime(away ? 0.42 : 0.04, this.ctx.currentTime, 0.25)
    this.tone.frequency.setTargetAtTime(away ? 1500 : 420, this.ctx.currentTime, 0.25)
  }

  /** "QUEENS-LAN-DER!", three times, from a few thousand throats. */
  private chant(): void {
    const ctx = this.ctx!
    const syllables: Array<[at: number, length: number, pitch: number, low: number, high: number]> = [
      [0, 0.26, 196, 340, 2200],
      [0.28, 0.2, 196, 720, 1650],
      [0.5, 0.42, 165, 520, 1350],
    ]
    for (let round = 0; round < 3; round++) {
      for (const [at, length, pitch, low, high] of syllables) {
        const t = ctx.currentTime + 0.1 + round * 1.15 + at
        const mouth = ctx.createGain()
        mouth.gain.setValueAtTime(0, t)
        mouth.gain.linearRampToValueAtTime(0.16, t + 0.04)
        mouth.gain.setValueAtTime(0.16, t + length * 0.7)
        mouth.gain.linearRampToValueAtTime(0, t + length)
        mouth.connect(this.master)
        for (const vowel of [low, high]) {
          const formant = ctx.createBiquadFilter()
          formant.type = 'bandpass'
          formant.frequency.value = vowel
          formant.Q.value = 4
          formant.connect(mouth)
          // Nobody in a crowd is quite in tune, or quite on time.
          for (const detune of [-45, -18, 6, 29, 52]) {
            const voice = ctx.createOscillator()
            voice.type = 'sawtooth'
            voice.frequency.value = pitch
            voice.detune.value = detune + Math.random() * 12
            voice.connect(formant)
            voice.start(t + Math.random() * 0.03)
            voice.stop(t + length + 0.05)
          }
        }
      }
    }
  }

  play(e: MatchEvent): void {
    if (!this.ctx) return
    const booted = this.ctx.currentTime - this.bootedAt < 2
    const close = Math.abs(e.score.qld - e.score.nsw) <= 6
    const rest = 0.13 + (close ? 0.05 : 0) + (close && e.minute >= 65 ? 0.08 : 0)
    // Whose crowd is it? A try by the visitors gets a groan and a pocket of noise.
    const ours = e.side === 'QLD' ? this.blueCrowd <= 0.5 : this.blueCrowd >= 0.5
    switch (e.type) {
      case 'KICKOFF':
        this.whistle(1)
        this.swell(0.6, 800, 1.2, rest)
        break
      case 'TRY':
        this.whistle(1)
        this.swell(ours ? 1.1 : 0.34, ours ? 1050 : 300, ours ? 2.4 : 1, rest)
        break
      case 'FIELD_GOAL':
      case 'PENALTY_GOAL':
        if (!booted) this.burst(180, 0.7, 0.12)
        this.swell(ours ? 0.8 : 0.28, ours ? 950 : 320, 1.4, rest)
        break
      case 'CONVERSION':
      case 'PENALTY_GOAL_MISS':
        if (!booted) this.burst(180, 0.6, 0.12)
        if (e.reason === 'made') this.swell(ours ? 0.6 : 0.34, ours ? 900 : 420, 0.8, rest)
        else this.swell(0.34, ours ? 330 : 700, 0.6, rest)
        break
      case 'LINE_BREAK':
        this.swell(ours ? 0.62 : 0.4, ours ? 900 : 480, 0.7, rest)
        break
      case 'DECISION':
        // Someone's away. Everyone's on their feet, whoever they came for.
        if (e.decision?.away) this.swell(0.75, (e.decision.away.side === 'QLD') === this.blueCrowd <= 0.5 ? 950 : 460, 1.6, 0.3)
        break
      case 'KICK':
        this.burst(200, 0.6, 0.1)
        break
      case 'HIT_UP':
      case 'TACKLE':
        this.burst(e.type === 'HIT_UP' ? 240 : 150, e.type === 'HIT_UP' ? 0.55 : 0.3, 0.09)
        break
      case 'PENALTY':
      case 'FOUL_PLAY':
      case 'ERROR':
        this.whistle(1)
        this.swell(0.32, ours ? 340 : 700, 0.5, rest)
        break
      case 'SIN_BIN':
      case 'SEND_OFF':
        this.whistle(2)
        this.swell(0.6, ours ? 330 : 850, 1.4, rest)
        break
      case 'CHALLENGE_WON':
        this.swell(ours ? 0.85 : 0.4, ours ? 950 : 330, 1.3, rest)
        break
      case 'RALLY':
        this.chant()
        this.swell(0.9, 900, 3, rest)
        break
      case 'HALF_TIME':
      case 'GOLDEN_POINT':
        this.siren()
        break
      case 'FULL_TIME':
        this.siren()
        {
          const happy = e.score.qld > e.score.nsw ? this.blueCrowd <= 0.5 : this.blueCrowd >= 0.5
          this.swell(happy ? 1.1 : 0.2, happy ? 1000 : 300, 3, 0.2)
        }
        break
    }
  }
}

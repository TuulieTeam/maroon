import { PITCH } from './bowl'

/** The pitch, painted once per match: mown bands, lines, numbers and a name in each in-goal. */
const PX = 16
/** Metres of grass painted round the outside of the touchlines. */
const RUN_OFF = 5
export const TURF = {
  halfX: PITCH.halfLength + PITCH.inGoal + RUN_OFF,
  halfZ: PITCH.halfWidth + RUN_OFF,
}

export function paintTurf(wet: boolean): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = TURF.halfX * 2 * PX
  c.height = TURF.halfZ * 2 * PX
  const g = c.getContext('2d')!
  const X = (m: number) => Math.round((m + TURF.halfX) * PX)
  const Z = (m: number) => Math.round((m + TURF.halfZ) * PX)
  const rect = (x: number, z: number, w: number, d: number) => g.fillRect(X(x), Z(z), Math.round(w * PX), Math.round(d * PX))
  const [light, dark, apron] = wet ? ['#2a6e38', '#235c30', '#1c4a28'] : ['#378a44', '#2e773a', '#25602f']
  g.fillStyle = apron
  g.fillRect(0, 0, c.width, c.height)
  for (let m = -50; m < 50; m += 5) {
    g.fillStyle = (m / 5) % 2 ? light : dark
    rect(m, -PITCH.halfWidth, 5, PITCH.halfWidth * 2)
  }
  // Coarse tufts, so there's something to see going past.
  for (let i = 0; i < 5200; i++) {
    g.fillStyle = i % 2 ? 'rgba(255,255,220,0.05)' : 'rgba(0,20,0,0.09)'
    g.fillRect((i * 7919) % c.width, (i * 104729) % c.height, 6 + (i % 4) * 3, 4)
  }

  const ends: Array<[number, string, string, string]> = [
    [-1, '#7a1734', '#f4c430', 'QUEENSLAND'],
    [1, '#1d5a9c', '#bfe0fb', 'NEW SOUTH WALES'],
  ]
  for (const [side, paint, ink, name] of ends) {
    g.fillStyle = paint
    rect(side < 0 ? -PITCH.halfLength - PITCH.inGoal : PITCH.halfLength, -PITCH.halfWidth, PITCH.inGoal, PITCH.halfWidth * 2)
    g.save()
    g.translate(X(side * (PITCH.halfLength + PITCH.inGoal / 2)), Z(0))
    g.rotate((side * Math.PI) / 2)
    g.fillStyle = ink
    g.globalAlpha = 0.5
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.font = `${8 * PX}px VT323, monospace`
    g.fillText(name, 0, 4)
    g.restore()
  }

  if (wet) {
    // Up the middle has been a bog since the under-19s.
    for (let i = 0; i < 420; i++) {
      const along = ((i * 37.7) % 96) - 48
      const across = (((i * 53) % 41) - 20) * (0.35 + (i % 5) * 0.14)
      g.fillStyle = i % 5 ? 'rgba(92,70,40,0.42)' : 'rgba(150,170,186,0.20)'
      rect(along, across, 0.8 + (i % 5) * 0.5, 0.3 + (i % 3) * 0.3)
    }
  }

  g.fillStyle = 'rgba(255,255,255,0.42)'
  for (let m = -40; m < 50; m += 10) if (m) rect(m - 0.07, -PITCH.halfWidth, 0.14, PITCH.halfWidth * 2)
  // Ten in from touch, and twenty: broken lines.
  for (let m = -50; m < 50; m += 2) for (const z of [-24, -14, 14, 24]) rect(m, z - 0.06, 0.9, 0.12)
  g.fillStyle = 'rgba(255,255,255,0.92)'
  for (const m of [-50, 0, 50]) rect(m - 0.12, -PITCH.halfWidth, 0.24, PITCH.halfWidth * 2)
  for (const s of [-1, 1]) {
    rect(-PITCH.halfLength - PITCH.inGoal, s * PITCH.halfWidth - 0.12, (PITCH.halfLength + PITCH.inGoal) * 2, 0.24)
    rect(s * (PITCH.halfLength + PITCH.inGoal) - 0.12, -PITCH.halfWidth, 0.24, PITCH.halfWidth * 2)
  }
  // The forties are painted red: kick from behind yours, past theirs, and it's a 40/20.
  g.fillStyle = 'rgba(214,58,48,0.8)'
  for (const m of [-10, 10]) rect(m - 0.12, -PITCH.halfWidth, 0.24, PITCH.halfWidth * 2)

  g.fillStyle = 'rgba(255,255,255,0.8)'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.font = `${5 * PX}px VT323, monospace`
  for (let m = -40; m < 50; m += 10) {
    const label = String(50 - Math.abs(m))
    g.fillText(label, X(m), Z(PITCH.halfWidth - 6.4))
    g.save()
    g.translate(X(m), Z(-PITCH.halfWidth + 6.4))
    g.fillText(label, 0, 0)
    g.restore()
  }
  return c
}

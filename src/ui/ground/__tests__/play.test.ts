import { describe, expect, it } from 'vitest'
import { DEFAULT_PLAN } from '../../../engine'
import type { AwayChoice, MatchEvent } from '../../../engine'
import { defaultSetup } from '../../../engine/__tests__/fixtures'
import { playFixture } from '../../../match/fixture'
import { LAST_MAN, applyChange, kickOffScene, numbersOf, sceneFor, startersOf } from '../play'
import type { OnField, Scene } from '../play'

const setup = defaultSetup()
const numbers = { QLD: numbersOf(setup.qld), NSW: numbersOf(setup.nsw) }

/** Every scene of a match, in order, with who was on at the time. */
function walk(seed: number): Array<{ e: MatchEvent; scene: Scene; on: OnField }> {
  let on = startersOf(setup.qld, setup.nsw)
  let ball = kickOffScene().ball
  return playFixture({ setup, seed, plan: DEFAULT_PLAN }, []).events.map((e) => {
    on = applyChange(on, e, numbers)
    const scene = sceneFor(e, ball, on)
    ball = scene.ball
    return { e, scene, on }
  })
}
const matches = [11, 2026, 424242].map(walk)

describe('where everybody stands', () => {
  it('always has thirteen a side, on the ground, at real places', () => {
    for (const { e, scene } of matches.flat()) {
      for (const men of [scene.QLD, scene.NSW]) {
        expect(men).toHaveLength(13)
        for (const m of men) {
          const ok = Number.isFinite(m.x + m.z) && Math.abs(m.x) <= 60 && Math.abs(m.z) <= 34
          expect(ok, `${e.seq} ${e.type} ${m.x},${m.z}`).toBe(true)
        }
      }
    }
  })

  it('gives the ball to the man the commentary named', () => {
    let named = 0
    for (const { e, scene, on } of matches.flat()) {
      if (!scene.carrier || !e.attacker || e.decision?.away) continue
      if (!on[scene.carrier.side].some((m) => m.id === e.attacker!.id)) continue
      expect(on[scene.carrier.side][scene.carrier.slot].id).toBe(e.attacker.id)
      named++
    }
    expect(named).toBeGreaterThan(200)
  })

  it('puts the last man where the clue says he is, whichever end it is', () => {
    let seen = 0
    for (const { e, scene, on } of matches.flat()) {
      const away = e.decision?.away
      if (!away) continue
      seen++
      const { runner, last } = scene.duel!
      expect(on[runner.side][runner.slot].name.split(' ').at(-1)).toBe(away.runner)
      expect(on[last.side][last.slot].name.split(' ').at(-1)).toBe(away.last)
      const [r, l] = [scene[runner.side][runner.slot], scene[last.side][last.slot]]
      const [ahead, inside] = LAST_MAN[e.decision!.on as AwayChoice]
      const dir = runner.side === 'QLD' ? 1 : -1
      expect(Math.abs(l.z - r.z)).toBeCloseTo(inside)
      // Closer only when there's no more ground behind him.
      expect((l.x - r.x) * dir).toBeLessThanOrEqual(ahead + 1e-6)
      expect((l.x - r.x) * dir).toBeGreaterThan(0)
    }
    expect(seen).toBeGreaterThan(3)
  })

  it('scores tries over the right line', () => {
    for (const { e, scene } of matches.flat()) if (e.type === 'TRY') expect(Math.sign(scene.ball.x)).toBe(e.side === 'QLD' ? 1 : -1)
  })
})

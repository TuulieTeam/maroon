import { describe, expect, it } from 'vitest'
import type { AttackFocus, AttackStyle, DefenceStyle } from '../../../engine'
import { planScene } from '../play'

const FOCUS: AttackFocus[] = ['BALANCED', 'LEFT', 'MIDDLE', 'RIGHT']
const STYLE: AttackStyle[] = ['CONTROL', 'BALANCED', 'EXPANSIVE']
const DEFENCE: DefenceStyle[] = ['HOLD', 'RUSH', 'SLIDE']

/** The grass has to say what the buttons say. */
describe('the plan on the grass', () => {
  it('points the ball where you said to send it', () => {
    for (const style of STYLE) {
      const ends = (focus: AttackFocus) => planScene({ focus, style, defence: 'HOLD' }, 'HOLD').runs.map((r) => Math.sign(r.at(-1)!.z))
      expect(ends('LEFT')).toEqual([-1])
      expect(ends('MIDDLE')).toEqual([0])
      expect(ends('RIGHT')).toEqual([1])
      expect(ends('BALANCED')).toEqual([-1, 0, 1])
    }
  })

  it('draws every plan differently', () => {
    const drawn = FOCUS.flatMap((focus) => STYLE.flatMap((style) => DEFENCE.map((defence) => {
      const { runs, wall } = planScene({ focus, style, defence }, 'HOLD')
      return JSON.stringify([runs, wall])
    })))
    expect(new Set(drawn).size).toBe(36)
  })

  it('keeps all 26 men on the field, whatever the plan', () => {
    for (const focus of FOCUS) {
      for (const theirs of DEFENCE) {
        const { QLD, NSW } = planScene({ focus, style: 'BALANCED', defence: 'HOLD' }, theirs)
        expect([QLD.length, NSW.length]).toEqual([13, 13])
        for (const m of [...QLD, ...NSW]) expect(Math.abs(m.x) <= 50 && Math.abs(m.z) <= 34).toBe(true)
      }
    }
  })
})

import { describe, expect, it } from 'vitest'
import { answerCard, cleanName, duelFromParams, duelQuery, duelUrl, nextLegSeed, settle, throwDownCard } from '../duel'
import type { Duel, Turn } from '../duel'

const turn = (qld: number, nsw: number, right?: number, total?: number): Turn => ({
  score: { qld, nsw },
  ...(total ? { reads: { right: right!, total } } : {}),
})
const read = (url: string) => duelFromParams(new URL(url).searchParams)

describe('duels by link', () => {
  it('carries the sender’s name, score and reads, and turns the tally round for the reader', () => {
    const duel = read(duelUrl(42, 'Mick', turn(18, 12, 7, 9), { you: 1, them: 0 }))
    expect(duel).toEqual({ rival: 'Mick', theirs: turn(18, 12, 7, 9), legs: { you: 0, them: 1 } })
  })

  it('plays a whole series there and back', () => {
    // Mick goes first, Dave answers and wins, Dave sets leg two, Mick answers and wins, Mick sets the decider.
    const one = read(duelUrl(1, 'Mick', turn(18, 12), { you: 0, them: 0 }))
    const afterOne = settle(one, turn(30, 6))!
    expect(afterOne).toEqual({ leg: 'you', legs: { you: 1, them: 0 } })
    const two = read(duelUrl(2, 'Dave', turn(10, 12), afterOne.legs))
    const afterTwo = settle(two, turn(12, 12))!
    expect(afterTwo).toEqual({ leg: 'you', legs: { you: 1, them: 1 } })
    const three = read(duelUrl(3, 'Mick', turn(20, 0), afterTwo.legs))
    expect(settle(three, turn(8, 0))).toEqual({ leg: 'them', legs: { you: 1, them: 2 }, series: 'them' })
  })

  it('splits level margins on reads, and leaves a dead heat alone', () => {
    const duel: Duel = { theirs: turn(18, 12, 3, 9), legs: { you: 0, them: 0 } }
    expect(settle(duel, turn(6, 0, 6, 9))?.leg).toBe('you')
    expect(settle(duel, turn(6, 0, 3, 9))?.leg).toBe('level')
    expect(settle({ legs: { you: 0, them: 0 } }, turn(6, 0))).toBeNull()
  })

  it('shrugs off a mangled link', () => {
    const none = { rival: undefined, legs: { you: 0, them: 0 } }
    for (const q of ['', 's=lots', 's=18', 's=999-0', 's=-4-2', 'w=2-0', 'w=9-9', 'r=9-3']) {
      expect(duelFromParams(new URLSearchParams(q))).toEqual(none)
    }
    expect(cleanName('  <b>Big   Mick</b> the third ')).toBe('bBig Mickb the')
    expect(cleanName('😀')).toBeUndefined()
  })

  it('survives a closed tab while you set a leg', () => {
    const duel: Duel = { rival: 'Mick', legs: { you: 1, them: 0 } }
    expect(duelFromParams(new URLSearchParams(duelQuery(42, duel)))).toEqual(duel)
  })

  it('draws a different next leg, the same one for both', () => {
    let seed = 7
    const seen = new Set<number>()
    for (let i = 0; i < 200; i++) seen.add((seed = nextLegSeed(seed)))
    expect(seen.size).toBe(200)
  })

  it('writes cards a mate can follow', () => {
    const card = throwDownCard(42, 'at Suncorp', 'Dave', turn(30, 6, 5, 8), { rival: 'Mick', legs: { you: 1, them: 0 } })
    expect(card).toContain('Leg 2, 1–0 to Dave')
    expect(card).toContain('Dave finished 30–6 at Suncorp, read 5 of 8.')
    expect(read(card.split('\n').at(-1)!).theirs).toEqual(turn(30, 6, 5, 8))
    const duel: Duel = { rival: 'Mick', theirs: turn(18, 12), legs: { you: 1, them: 0 } }
    expect(answerCard('Dave', turn(30, 6), duel, settle(duel, turn(30, 6))!)).toContain('Dave wins the series 2–0.')
  })
})

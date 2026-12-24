import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { QLD_SQUAD } from '../../data/qldSquad'
import { simulateMatch } from '../../engine'
import type { SelectedTeam } from '../../engine'
import { defaultSetup, qldTeam } from '../../engine/__tests__/fixtures'
import {
  LEGEND, isDebut, leaders, legendPoints, loadBook, menUsed, newBook, priorRecords, recordLine, retireMen, saveBook, settleSeries, shedMoments, statues, writeGame,
} from '..'
import type { Book } from '..'

const team = qldTeam()
const result = simulateMatch(defaultSetup(), 11)
const entry = (game: number, seed = 1) => ({ seed, game, year: 2026, team, result })
const man = (name: string) => QLD_SQUAD.find((p) => p.name === name)!
const withMan = (name: string, pos: 'WL' | 'HB' | 'HK' = 'WL'): SelectedTeam => ({ ...team, lineup: { ...team.lineup, [pos]: man(name) } })

describe('the book', () => {
  it('gives a game to everyone who got on, and nobody who didn’t', () => {
    const book = writeGame(newBook(2026), entry(1))
    const used = menUsed(team, result)
    expect(used.length).toBeGreaterThanOrEqual(13)
    expect(used.length).toBeLessThanOrEqual(19)
    expect(Object.keys(book.men).sort()).toEqual(used.map((p) => p.id).sort())
    const tries = Object.values(book.men).reduce((n, m) => n + m.tries, 0)
    expect(tries).toBe(result.stats.tries.QLD)
  })

  it('writes each game in once, however often it’s told', () => {
    const once = writeGame(newBook(2026), entry(1))
    expect(writeGame(once, entry(1))).toBe(once)
    expect(writeGame(once, entry(2)).men['def-HB'].games).toBe(2)
  })

  it('hands out the shield once, to the men who played in the series', () => {
    const played = writeGame(newBook(2026), entry(1))
    const won = settleSeries(played, 1, true)
    expect(won.men['def-HB'].shields).toBe(1)
    expect(settleSeries(won, 1, true)).toBe(won)
    expect(settleSeries(played, 1, false).men['def-HB'].shields).toBe(0)
    expect(settleSeries(played, 99, true)).toBe(played)
  })

  it('casts the great ones in bronze, and only when they’re done', () => {
    const base = writeGame(newBook(2026), entry(1))
    const set = (id: string, games: number): Book => ({ ...base, men: { ...base.men, [id]: { ...base.men[id], games, tries: 0, best: 0, shields: 0 } } })
    const great = set('def-HB', LEGEND.statue)
    expect(statues(great)).toEqual([])
    expect(statues(retireMen(great, ['def-HB', 'nobody'], 2030)).map((m) => m.id)).toEqual(['def-HB'])
    const good = retireMen(set('def-HB', LEGEND.statue - 1), ['def-HB'], 2030)
    expect(good.men['def-HB'].retired).toBe(2030)
    expect(statues(good)).toEqual([])
    expect(legendPoints(great.men['def-HB'])).toBe(LEGEND.statue)
  })

  it('leads with the men who’ve done the most', () => {
    const book = writeGame(newBook(2026), entry(1))
    for (const m of leaders(book, 'tries')) expect(m.tries).toBeGreaterThan(0)
    expect(leaders(book, 'games', 3)).toHaveLength(3)
  })

  it('leaves the noughts out of a man’s record', () => {
    expect(recordLine({ games: 1, tries: 0, best: 0, shields: 0 })).toBe('1 game')
    expect(recordLine({ games: 12, tries: 1, best: 2, shields: 3 })).toBe('12 games, 1 try, best on ground twice, 3 shields')
  })
})

describe('debuts', () => {
  it('are only claimed for men who really haven’t played Origin', () => {
    const book = newBook(2026)
    const claimed = QLD_SQUAD.filter((p) => isDebut(book, p, 2026)).map((p) => p.name)
    expect(claimed.sort()).toEqual(['Jojo Fifita', 'Max Plath', 'Sam Walker'])
  })

  it('aren’t claimed when the book was opened too late to know', () => {
    expect(isDebut(newBook(2027), man('Jojo Fifita'), 2026)).toBe(false)
    const kid = { ...man('Jojo Fifita'), id: 'dyn-q-2028-1' }
    expect(isDebut(newBook(2027), kid, 2026)).toBe(true)
    expect(isDebut(newBook(2029), kid, 2026)).toBe(false)
  })

  it('happen once', () => {
    const debutant = withMan('Jojo Fifita')
    const before = newBook(2026)
    expect(priorRecords(before, debutant, 2026).jfifita).toEqual({ games: 0, tries: 0, debut: true })
    const after = writeGame(before, { ...entry(1), team: debutant })
    expect(priorRecords(after, debutant, 2026).jfifita.debut).toBeUndefined()
  })

  it('get the jersey from one of your own greats, once you have one', () => {
    const debutant = withMan('Jojo Fifita')
    expect(shedMoments(newBook(2026), debutant, 2026)).toMatchObject([{ kind: 'debut', jersey: 5 }])
    const played = writeGame(newBook(2026), entry(1))
    const elder = retireMen({ ...played, men: { ...played.men, 'def-HB': { ...played.men['def-HB'], name: 'Old Mate', games: 14 } } }, ['def-HB'], 2026)
    expect(shedMoments(elder, debutant, 2026)[0].line).toContain('Old Mate')
  })
})

describe('in the sheds', () => {
  it('nobody hands out two jerseys, and one man leads them out', () => {
    const two = { ...team, lineup: { ...team.lineup, WL: man('Jojo Fifita'), HB: man('Sam Walker') } }
    const played = writeGame(newBook(2026), entry(1))
    const men = { ...played.men }
    men['def-CL'] = { ...men['def-CL'], games: 9 }
    men['def-CR'] = { ...men['def-CR'], games: 19 }
    men['def-HB'] = { ...men['def-HB'], name: 'Old Mate', games: 14, retired: 2025 }
    const moments = shedMoments({ ...played, men }, two, 2026)
    expect(moments.map((m) => m.kind)).toEqual(['debut', 'debut', 'milestone', 'milestone'])
    expect(moments.filter((m) => m.line.includes('Old Mate'))).toHaveLength(1)
    expect(moments.filter((m) => m.line.includes('leads them out')).map((m) => m.id)).toEqual(['def-CR'])
  })
})

describe('the commentary box', () => {
  const words = (records?: Parameters<typeof simulateMatch>[0]['records']) => simulateMatch({ ...defaultSetup(), records }, 11)
  const scorer = result.events.find((e) => e.type === 'TRY' && e.side === 'QLD')!.attacker!

  it('knows a try on debut when it sees one, and changes nothing but the words', () => {
    const debut = words({ [scorer.id]: { games: 0, tries: 0, debut: true } })
    expect(debut.events.find((e) => e.type === 'TRY' && e.side === 'QLD')!.commentary).toContain('ON DEBUT')
    expect(debut.finalScore).toEqual(result.finalScore)
    expect(debut.events.map((e) => [e.seq, e.type, e.minute])).toEqual(result.events.map((e) => [e.seq, e.type, e.minute]))
  })

  it('counts the tries that end in a five, and the one he’s waited for', () => {
    const first = (r: typeof result) => r.events.find((e) => e.type === 'TRY' && e.side === 'QLD')!.commentary
    expect(first(words({ [scorer.id]: { games: 9, tries: 4 } }))).toContain('5 tries for this coach')
    expect(first(words({ [scorer.id]: { games: 9, tries: 0 } }))).toContain('9 games he’s waited')
  })
})

describe('the saved book', () => {
  const store = new Map<string, string>()
  beforeEach(() => {
    store.clear()
    Object.assign(globalThis, { localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) } })
  })
  afterEach(() => {
    Reflect.deleteProperty(globalThis, 'localStorage')
  })

  it('comes back as it was', () => {
    const book = retireMen(settleSeries(writeGame(newBook(2026), entry(1)), 1, true), ['def-HB'], 2026)
    saveBook(book)
    expect(loadBook()).toEqual(book)
  })

  it('loses a bad page, not the book', () => {
    const book = writeGame(newBook(2026), entry(1))
    store.set('maroon.book.v1', JSON.stringify({ ...book, men: { ...book.men, ghost: { id: 'ghost', name: 'Ghost' }, 'def-HB': { ...book.men['def-HB'], tries: 'lots' } } }))
    const back = loadBook()!
    expect(back.men.ghost).toBeUndefined()
    expect(back.men['def-HB']).toBeUndefined()
    expect(back.men['def-FB']).toEqual(book.men['def-FB'])
  })

  it('starts again from anything unreadable', () => {
    expect(loadBook()).toBeNull()
    for (const junk of ['{', '[]', '{"schemaVersion":2}', 'null']) {
      store.set('maroon.book.v1', junk)
      expect(loadBook()).toBeNull()
    }
  })
})

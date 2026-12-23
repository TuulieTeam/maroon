import { describe, expect, it } from 'vitest'
import type { Player, Position } from '../../data/types'
import type { PlayerStatLine } from '../../engine'
import { WIRE_TUNING, buildNewsWire, renderNewsWire } from '../newsWire'
import type { NewsWire, WireInputs } from '../newsWire'
import type { ConditionMap, PlayerCondition } from '../types'

function mkPlayer(id: string, pos: Position, club = 'Broncos'): Player {
  return {
    id,
    name: `Test ${id.toUpperCase()}`,
    club,
    naturalPositions: [pos],
    attrs: { attack: 70, defence: 70, speed: 70, hands: 70, composure: 70 },
    goalKicking: 10,
  }
}

const fit = (form = 50): PlayerCondition => ({ form, injury: { kind: 'fit', gamesOut: 0 } })

function inputs(players: Player[], nswIds: string[] = [], priorIds: string[] = []): WireInputs {
  const priorQldLineup: Partial<Record<string, string>> = {}
  priorIds.forEach((id, i) => {
    priorQldLineup[`P${i}`] = id // arbitrary non-reserve slot keys
  })
  return {
    forGame: 2,
    players,
    nswIds: new Set(nswIds),
    priorQldLineup,
    lines: {} as Record<string, PlayerStatLine>,
  }
}

describe('buildNewsWire', () => {
  it('narrates a fresh ruling-out with its cause, ahead of everything else', () => {
    const players = [mkPlayer('a', 'FB'), mkPlayer('b', 'HK')]
    const prev: ConditionMap = { a: fit(), b: fit() }
    const next: ConditionMap = {
      a: { form: 48, injury: { kind: 'out', gamesOut: 1, cause: 'failed-hia' } },
      b: fit(),
    }
    const wire = buildNewsWire(prev, next, inputs(players))
    expect(wire.items[0]).toMatchObject({ kind: 'ruled-out', playerId: 'a', cause: 'failed-hia', side: 'QLD' })
  })

  it('runs the judiciary story for a fresh suspension and the cleared story once served', () => {
    const players = [mkPlayer('a', 'PR')]
    const suspended: ConditionMap = { a: { form: 50, injury: { kind: 'suspended', gamesOut: 1, cause: 'send-off' } } }
    const banned = buildNewsWire({ a: fit() }, suspended, inputs(players))
    expect(banned.items.map((i) => i.kind)).toContain('suspended')
    // The ban aging back to fit is news too — but only once, on the transition.
    const cleared = buildNewsWire(suspended, { a: fit() }, inputs(players))
    expect(cleared.items.map((i) => i.kind)).toContain('cleared')
    const quiet = buildNewsWire({ a: fit() }, { a: fit() }, inputs(players))
    expect(quiet.items).toHaveLength(0)
  })

  it('tells returning (out → doubtful) apart from a fresh doubt (fit → doubtful)', () => {
    const players = [mkPlayer('a', 'CL'), mkPlayer('b', 'CR')]
    const prev: ConditionMap = {
      a: { form: 50, injury: { kind: 'out', gamesOut: 1, cause: 'club-knock' } },
      b: fit(),
    }
    const next: ConditionMap = {
      a: { form: 50, injury: { kind: 'doubtful', gamesOut: 0, cause: 'club-knock', returnedHurt: true } },
      b: { form: 50, injury: { kind: 'doubtful', gamesOut: 0, cause: 'club-knock' } },
    }
    const kinds = new Map(buildNewsWire(prev, next, inputs(players)).items.map((i) => [i.playerId, i.kind]))
    expect(kinds.get('a')).toBe('returning')
    expect(kinds.get('b')).toBe('doubtful')
  })

  it('caps form stories and never runs a form line on a man already carrying injury news', () => {
    const players = [
      ...['s1', 's2', 's3', 's4'].map((id) => mkPlayer(id, 'WL')),
      mkPlayer('hurt', 'WR'),
    ]
    const prev: ConditionMap = Object.fromEntries(players.map((p) => [p.id, fit(50)]))
    const next: ConditionMap = {
      s1: fit(80), s2: fit(78), s3: fit(76), s4: fit(74),
      hurt: { form: 90, injury: { kind: 'doubtful', gamesOut: 0, cause: 'club-knock' } },
    }
    const wire = buildNewsWire(prev, next, inputs(players, [], players.map((p) => p.id)))
    const surges = wire.items.filter((i) => i.kind === 'form-surge')
    expect(surges).toHaveLength(WIRE_TUNING.maxFormEach)
    // The biggest movers made the page; the hurt man's only story is his doubt.
    expect(surges.map((i) => i.playerId)).toEqual(['s1', 's2', 's3'])
    expect(wire.items.find((i) => i.playerId === 'hurt')?.kind).toBe('doubtful')
  })

  it('finds the door-knocker: hot, fit, and outside the last matchday 19', () => {
    // Hot enough to knock (≥ doorKnockMin) without the sharp rise that makes a surge story instead.
    const players = [mkPlayer('in19', 'FB'), mkPlayer('outside', 'HK')]
    const prev: ConditionMap = { in19: fit(64), outside: fit(64) }
    const next: ConditionMap = { in19: fit(70), outside: fit(70) }
    const wire = buildNewsWire(prev, next, { ...inputs(players), priorQldLineup: { FB: 'in19' } })
    const knock = wire.items.find((i) => i.kind === 'door-knock')
    expect(knock?.playerId).toBe('outside')
  })

  it('keeps the Blues camp foggy: one whisper max, only at the extremes, availability always told', () => {
    const players = [
      mkPlayer('q1', 'FB'),
      mkPlayer('n1', 'FB', 'Panthers'),
      mkPlayer('n2', 'HK', 'Roosters'),
      mkPlayer('n3', 'PR', 'Eels'),
    ]
    const prev: ConditionMap = { q1: fit(), n1: fit(), n2: fit(), n3: fit() }
    const next: ConditionMap = {
      q1: fit(),
      n1: fit(WIRE_TUNING.whisperHot + 3),
      n2: fit(WIRE_TUNING.whisperCold - 3),
      n3: { form: 50, injury: { kind: 'out', gamesOut: 1, cause: 'failed-hia' } },
    }
    const wire = buildNewsWire(prev, next, inputs(players, ['n1', 'n2', 'n3']))
    expect(wire.items.filter((i) => i.kind === 'nsw-whisper')).toHaveLength(1)
    expect(wire.items.filter((i) => i.kind === 'nsw-out')).toHaveLength(1)
    // Whispers carry direction but the fog holds: no QLD-grade detail on Blues form.
    expect(wire.items.find((i) => i.kind === 'nsw-whisper')?.playerId).toBe('n1')
  })

  it('is deterministic: same inputs, same wire, byte for byte', () => {
    const players = [mkPlayer('a', 'FB'), mkPlayer('b', 'HK', 'Storm'), mkPlayer('n1', 'PR', 'Eels')]
    const prev: ConditionMap = { a: fit(40), b: fit(), n1: fit() }
    const next: ConditionMap = {
      a: fit(72),
      b: { form: 30, injury: { kind: 'out', gamesOut: 1, cause: 'club-knock' } },
      n1: { form: 50, injury: { kind: 'doubtful', gamesOut: 0, cause: 'head-knock' } },
    }
    const one = buildNewsWire(prev, next, inputs(players, ['n1']))
    const two = buildNewsWire(prev, next, inputs(players, ['n1']))
    expect(two).toEqual(one)
  })
})

describe('renderNewsWire', () => {
  const wire: NewsWire = {
    forGame: 2,
    items: [
      { kind: 'ruled-out', side: 'QLD', playerId: 'a', playerName: 'Kalyn Ponga', club: 'Knights', cause: 'failed-hia' },
      { kind: 'nsw-out', side: 'NSW', playerId: 'n1', playerName: 'Nathan Cleary', club: 'Panthers', cause: 'club-knock' },
      { kind: 'form-surge', side: 'QLD', playerId: 'c', playerName: 'Selwyn Cobbo', club: 'Broncos', delta: 14 },
    ],
  }

  it('fills every token and names the game', () => {
    for (const line of renderNewsWire(wire, 123)) {
      expect(line.text).not.toMatch(/\{[a-zA-Z]+\}/)
      expect(line.tag.length).toBeGreaterThan(0)
    }
    const out = renderNewsWire(wire, 123)[0]
    expect(out.text).toContain('Origin II')
    expect(out.text).toMatch(/Ponga/)
  })

  it('names the replacement in a Blues-out story when the re-seated sheet provides one', () => {
    const withSub = renderNewsWire(wire, 123, new Map([['n1', 'Jarome Luai']]))[1]
    expect(withSub.text).toContain('Jarome Luai steps into the breach.')
    const without = renderNewsWire(wire, 123)[1]
    expect(without.text).not.toContain('steps into the breach')
    expect(without.text).not.toContain('{replacement}')
  })

  it('is stable per story: reordering the wire never changes a man’s line', () => {
    const reordered: NewsWire = { ...wire, items: [...wire.items].reverse() }
    const a = renderNewsWire(wire, 99).find((l) => l.text.includes('Ponga'))
    const b = renderNewsWire(reordered, 99).find((l) => l.text.includes('Ponga'))
    expect(b?.text).toBe(a?.text)
  })
})

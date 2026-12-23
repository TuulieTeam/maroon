import type { BenchSnapshot, CoachCall, MatchEvent } from '../engine'

/**
 * The bench as the coach should see it right now. A sub is made at the next stoppage, so between the
 * order and the swap the last snapshot is out of date: show the men he's already sent as if they're on.
 */
export function benchNow(
  snapshots: BenchSnapshot[],
  events: MatchEvent[],
  calls: CoachCall[],
  shown: number,
): { bench: BenchSnapshot; lapsed: { off: string; on: string } | null } {
  const latest = snapshots.findLast((b) => b.seq <= shown) ?? snapshots[0]
  let bench = latest
  let lapsed: { off: string; on: string } | null = null
  const names = new Map(snapshots.flatMap((s) => [...s.onField, ...s.bench].map((p) => [p.id, p.name] as const)))

  for (const call of calls) {
    if (call.type !== 'SUB') continue
    const swap = events.find(
      (e) =>
        e.seq >= call.atSeq &&
        e.type === 'INTERCHANGE' &&
        e.reason === 'coach' &&
        e.playerOn?.id === call.onId &&
        e.playerOff?.id === call.offId,
    )
    if (!swap) {
      // Something got in first: he was hurt, sent off, or already replaced. Say so for a little while.
      if (shown - call.atSeq <= 6) lapsed = { off: names.get(call.offId) ?? 'him', on: names.get(call.onId) ?? 'that sub' }
      continue
    }
    if (swap.seq < latest.seq) continue
    const off = bench.onField.find((p) => p.id === call.offId)
    const on = bench.bench.find((p) => p.id === call.onId)
    if (!off || !on) continue
    bench = {
      ...bench,
      interchangesLeft: bench.interchangesLeft - 1,
      onField: bench.onField.map((p) => (p === off ? { id: on.id, name: on.name, energy: on.energy, slot: off.slot } : p)),
      bench: [...bench.bench.filter((p) => p !== on), { id: off.id, name: off.name, energy: off.energy, usable: true }],
    }
  }
  return { bench, lapsed }
}

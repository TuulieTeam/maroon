import { POSITION_META, STARTING_POSITIONS } from '../data/positions'
import type { Player } from '../data/types'
import type { MatchResult, PriorRecord, SelectedTeam } from '../engine'

/**
 * The Maroons' book: what every man you've picked did in your colours. It starts empty for everyone,
 * because it's your book: a man's real caps are his own business and never get a number here.
 * Pure and framework-free. Names and tallies only, never ratings, so no rebalance can rewrite it.
 */
export interface ManRecord {
  id: string
  name: string
  /** Where he played, in words: "Halfback". */
  position: string
  games: number
  wins: number
  tries: number
  /** Man-of-the-match awards. */
  best: number
  shields: number
  firstYear: number
  lastYear: number
  /** The year he gave it away. Absent while he's still going around. */
  retired?: number
  /** He's in bronze out the front. */
  statue?: boolean
}

export interface Book {
  schemaVersion: 1
  /** The first year this book saw from the opening whistle. Debuts are only claimed from here on. */
  since: number
  men: Record<string, ManRecord>
  /** The series being played: which of its games are already in, who took the field, and whether it's settled. */
  series: { seed: number; games: number[]; men: string[]; settled: boolean } | null
}

export const LEGEND = {
  /**
   * What a career is worth, and what it takes to be cast in bronze when it ends. Over simulated
   * ten-year runs this raised about three.
   */
  points: { game: 1, try: 1, best: 3, shield: 2 },
  statue: 40,
}

/** Never played Origin when the 2026 series kicked off. Everybody else has caps we don't count. */
const UNCAPPED_2026 = new Set(['jfifita', 'plath', 'walker'])

export function newBook(since: number): Book {
  return { schemaVersion: 1, since, men: {}, series: null }
}

export function legendPoints(m: ManRecord): number {
  const p = LEGEND.points
  return m.games * p.game + m.tries * p.try + m.best * p.best + m.shields * p.shield
}

/** Everyone who got on the field: the thirteen, plus whoever came off the bench. */
export function menUsed(team: SelectedTeam, result: MatchResult): Player[] {
  const on = new Set(result.events.flatMap((e) => (e.playerOn ? [e.playerOn.id] : [])))
  const starters = new Set(STARTING_POSITIONS.map((pos) => team.lineup[pos].id))
  return Object.values(team.lineup).filter((p) => starters.has(p.id) || on.has(p.id))
}

/** Is tonight honestly his first Origin? Only the uncapped men and the kids who came through since. */
export function isDebut(book: Book, player: Player, startYear: number): boolean {
  if (book.men[player.id]) return false
  const arrived = /^dyn-q-(\d+)-/.exec(player.id)
  if (arrived) return Number(arrived[1]) >= book.since
  return UNCAPPED_2026.has(player.id) && book.since === startYear
}

/** What the commentary box knows about each man before kick-off. */
export function priorRecords(book: Book, team: SelectedTeam, startYear: number): Record<string, PriorRecord> {
  return Object.fromEntries(
    Object.values(team.lineup).map((p) => {
      const m = book.men[p.id]
      return [p.id, { games: m?.games ?? 0, tries: m?.tries ?? 0, ...(isDebut(book, p, startYear) ? { debut: true } : {}) }]
    }),
  )
}

export interface GameEntry {
  /** The series' root seed, so the same game can never be written in twice. */
  seed: number
  game: number
  year: number
  team: SelectedTeam
  result: MatchResult
}

export function writeGame(book: Book, { seed, game, year, team, result }: GameEntry): Book {
  const series = book.series?.seed === seed ? book.series : { seed, games: [], men: [], settled: false }
  if (series.games.includes(game)) return book
  const men = { ...book.men }
  const used = menUsed(team, result)
  for (const p of used) {
    const m = men[p.id] ?? {
      id: p.id,
      name: p.name,
      position: POSITION_META[p.naturalPositions[0]].label,
      games: 0,
      wins: 0,
      tries: 0,
      best: 0,
      shields: 0,
      firstYear: year,
      lastYear: year,
    }
    men[p.id] = {
      ...m,
      games: m.games + 1,
      wins: m.wins + (result.winner === 'QLD' ? 1 : 0),
      tries: m.tries + (result.stats.players[p.id]?.tries ?? 0),
      best: m.best + (result.playerOfMatch.id === p.id ? 1 : 0),
      lastYear: year,
    }
  }
  return {
    ...book,
    men,
    series: { ...series, games: [...series.games, game], men: [...new Set([...series.men, ...used.map((p) => p.id)])] },
  }
}

/** The series is over. If the shield came home, everyone who played in it has a hand on it. */
export function settleSeries(book: Book, seed: number, won: boolean): Book {
  if (book.series?.seed !== seed || book.series.settled) return book
  const men = { ...book.men }
  if (won) for (const id of book.series.men) if (men[id]) men[id] = { ...men[id], shields: men[id].shields + 1 }
  return { ...book, men, series: { ...book.series, settled: true } }
}

/** Boots hung up. The great ones go straight to the foundry. */
export function retireMen(book: Book, ids: string[], year: number): Book {
  const men = { ...book.men }
  for (const id of ids) {
    const m = men[id]
    if (!m || m.retired) continue
    men[id] = { ...m, retired: year, ...(legendPoints(m) >= LEGEND.statue ? { statue: true } : {}) }
  }
  return { ...book, men }
}

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/** "12 games, 7 tries, best on ground twice". Noughts are left out: nobody needs to be told. */
export function recordLine(m: Pick<ManRecord, 'games' | 'tries' | 'best' | 'shields'>): string {
  return [
    count(m.games, 'game'),
    m.tries > 0 && count(m.tries, 'try', 'tries'),
    m.best > 0 && `best on ground ${m.best === 1 ? 'once' : m.best === 2 ? 'twice' : `${m.best} times`}`,
    m.shields > 0 && count(m.shields, 'shield'),
  ]
    .filter(Boolean)
    .join(', ')
}

/** In the order they went up. */
export function statues(book: Book): ManRecord[] {
  return Object.values(book.men)
    .filter((m) => m.statue)
    .sort((a, b) => a.retired! - b.retired! || a.name.localeCompare(b.name))
}

export function leaders(book: Book, by: 'games' | 'tries', limit = 5): ManRecord[] {
  return Object.values(book.men)
    .filter((m) => m[by] > 0)
    .sort((a, b) => b[by] - a[by] || legendPoints(b) - legendPoints(a) || a.name.localeCompare(b.name))
    .slice(0, limit)
}

export interface SquadMoment {
  id: string
  name: string
  jersey: number
  kind: 'debut' | 'milestone'
  line: string
}

/** Games worth stopping the captain's run for. */
const MILESTONES = new Set([10, 15, 20, 25, 30])

/**
 * Who's getting a moment in the sheds tonight, first jerseys first. A debutant is handed his by one of
 * your own retired greats once you have some, and he'd rather it was somebody who played where he does.
 * No old boy does two in a night, and only one man leads them out.
 */
export function shedMoments(book: Book, team: SelectedTeam, startYear: number): SquadMoment[] {
  const elders = Object.values(book.men)
    .filter((m) => m.retired && m.games >= 5)
    .sort((a, b) => legendPoints(b) - legendPoints(a))
  const debuts: SquadMoment[] = []
  const milestones: Array<SquadMoment & { game: number }> = []
  for (const [pos, p] of Object.entries(team.lineup) as Array<[keyof typeof POSITION_META, Player]>) {
    if (pos.startsWith('RES')) continue
    const { jersey } = POSITION_META[pos]
    if (isDebut(book, p, startYear)) {
      const role = POSITION_META[p.naturalPositions[0]].label
      const [elder] = elders.splice(Math.max(0, elders.findIndex((m) => m.position === role)), 1)
      debuts.push({
        id: p.id,
        name: p.name,
        jersey,
        kind: 'debut',
        line: elder
          ? `${elder.name} hands it over. ${recordLine(elder)}, and now it’s the kid’s turn.`
          : debuts.length > 0
            ? 'He’s had it on since breakfast.'
            : 'The whole squad’s on their feet when he pulls it on.',
      })
    } else if (MILESTONES.has((book.men[p.id]?.games ?? 0) + 1)) {
      const game = book.men[p.id].games + 1
      milestones.push({ id: p.id, name: p.name, jersey, kind: 'milestone', game, line: `Game ${game} for you.` })
    }
  }
  const [first, ...rest] = milestones.sort((a, b) => b.game - a.game)
  return [...debuts, ...(first ? [{ ...first, line: `${first.line} He leads them out.` }, ...rest] : [])]
}

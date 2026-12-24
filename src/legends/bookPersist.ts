import type { Book, ManRecord } from './book'
import { newBook } from './book'

const KEY = 'maroon.book.v1'

/** The saved book, or null if there isn't one that can be read. One bad page never costs the rest. */
export function loadBook(): Book | null {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Book> | null
    if (!raw || raw.schemaVersion !== 1 || typeof raw.since !== 'number' || !raw.men || typeof raw.men !== 'object') return null
    const men = Object.fromEntries(Object.entries(raw.men).filter(([id, m]) => isMan(m) && m.id === id))
    return { ...newBook(raw.since), men, series: isSeries(raw.series) ? raw.series : null }
  } catch {
    return null
  }
}

export function saveBook(book: Book): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(book))
  } catch {
    // Storage full or blocked: the book lasts as long as the tab does.
  }
}

const TALLIES = ['games', 'wins', 'tries', 'best', 'shields', 'firstYear', 'lastYear'] as const

function isMan(v: unknown): v is ManRecord {
  if (!v || typeof v !== 'object') return false
  const m = v as Record<string, unknown>
  if (typeof m.id !== 'string' || typeof m.name !== 'string' || typeof m.position !== 'string') return false
  if (!TALLIES.every((k) => Number.isFinite(m[k]))) return false
  return m.retired === undefined ? m.statue === undefined : Number.isFinite(m.retired)
}

function isSeries(v: unknown): v is NonNullable<Book['series']> {
  if (!v || typeof v !== 'object') return false
  const s = v as Record<string, unknown>
  return typeof s.seed === 'number' && Array.isArray(s.games) && Array.isArray(s.men) && typeof s.settled === 'boolean'
}

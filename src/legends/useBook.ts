import { useCallback, useRef, useState } from 'react'
import type { Book } from './book'
import { newBook } from './book'
import { loadBook, saveBook } from './bookPersist'

/** The book, and one way to write in it. `since` only matters the first time it's opened. */
export function useBook(since: number): { book: Book; write: (change: (book: Book) => Book) => Book } {
  const [book, setBook] = useState<Book>(() => loadBook() ?? newBook(since))
  const ref = useRef(book)
  const write = useCallback((change: (book: Book) => Book) => {
    ref.current = change(ref.current)
    saveBook(ref.current)
    setBook(ref.current)
    return ref.current
  }, [])
  return { book, write }
}

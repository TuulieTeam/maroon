import type { ReactNode } from 'react'
import { CutWord } from '../paper/Pic'
import './Wordmark.css'

/** The name of the game, in its own lettering, at the top of a page you read. */
export function Wordmark({ sub }: { sub?: ReactNode }) {
  return (
    <div className="wordmark">
      <span className="sr-only">Maroon</span>
      <CutWord word="MAROON" />
      {sub != null && <span className="wordmark-sub">{sub}</span>}
    </div>
  )
}

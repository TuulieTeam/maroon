import type { ReactNode } from 'react'
import type { Venue } from '../../engine'
import { useBackdrop } from '../paper/backdropContext'
import { Wordmark } from './Wordmark'
import './Leaf.css'

/** Something to read rather than play: one long sheet, laid on an empty ground. The only pages that scroll. */
export function Page({ venue, wet, back, children }: { venue: Venue; wet: boolean; back?: () => void; children: ReactNode }) {
  useBackdrop(venue, wet, { mode: 'empty' })
  return (
    <main className="app-shell">
      <div className="page leaf paper">
        <div className="page-top">
          <Wordmark />
          {back && <button type="button" className="btn" onClick={back}>Menu</button>}
        </div>
        {children}
      </div>
    </main>
  )
}

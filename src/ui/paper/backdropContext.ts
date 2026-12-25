import { createContext, useContext, useLayoutEffect } from 'react'
import type { RefObject } from 'react'
import type { Venue } from '../../engine'
import { blueCrowdAt } from '../crowd'
import type { Backdrop } from './Backdrop'
import type { Show } from './show'

/** Null where the browser won't draw at all. Everything still works without it: the words are all on the page. */
export const BackdropContext = createContext<Backdrop | null>(null)

const WHOLE = { current: null }

/**
 * Say what's printed behind this screen, and which bit of the page it's leaving clear for it. Off the
 * screen it's put away, so nothing's drawn behind a match.
 */
export function useBackdrop(venue: Venue | undefined, wet: boolean, show: Show | null, clear: RefObject<HTMLElement | null> = WHOLE): void {
  const backdrop = useContext(BackdropContext)
  const blueCrowd = blueCrowdAt(venue)
  const gulls = venue?.id === 'MCG'
  // Compared by what it says: every render makes a new one.
  const said = show && JSON.stringify(show)

  useLayoutEffect(() => {
    if (!backdrop) return
    const measure = () => {
      const r = clear.current?.getBoundingClientRect()
      backdrop.clear(r ? { x: r.left, y: r.top, w: r.width, h: r.height } : { x: 0, y: 0, w: window.innerWidth, h: window.innerHeight })
    }
    measure()
    const watch = new ResizeObserver(measure)
    if (clear.current) watch.observe(clear.current)
    watch.observe(document.documentElement)
    window.addEventListener('resize', measure)
    return () => {
      watch.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [backdrop, clear])
  useLayoutEffect(() => {
    if (!backdrop) return
    backdrop.dress({ blueCrowd, wet, gulls })
    backdrop.put(said ? (JSON.parse(said) as Show) : null)
  }, [backdrop, blueCrowd, wet, gulls, said])
  useLayoutEffect(() => () => backdrop?.put(null), [backdrop])
}

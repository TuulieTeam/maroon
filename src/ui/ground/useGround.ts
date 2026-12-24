import { createContext, useContext, useLayoutEffect } from 'react'
import type { RefObject } from 'react'
import type { Venue } from '../../engine'
import { blueCrowdAt } from '../crowd'
import type { Ground, Show } from './world'

/** The stadium behind everything, or null where the browser can't draw one. */
export const GroundContext = createContext<Ground | null>(null)

export const useGround = (): Ground | null => useContext(GroundContext)

/** Point the ground at tonight's venue and say what it's for. `null` leaves it to somebody else. */
export function useStage(venue: Venue | undefined, wet: boolean, show: Show | null): void {
  const ground = useGround()
  const id = venue?.id ?? 'SUNCORP'
  const blueCrowd = blueCrowdAt(venue)
  // Compared by what it says: every render makes a new one.
  const said = show && JSON.stringify(show)
  useLayoutEffect(() => {
    if (!ground || !said) return
    ground.dress({ venue: id, blueCrowd, wet })
    ground.show(JSON.parse(said) as Show)
  }, [ground, id, blueCrowd, wet, said])
}

/** Keep the action clear of panels at the side and along the bottom, however tall they turn out to be. */
export function useClear(side: RefObject<HTMLElement | null>, bottom: RefObject<HTMLElement | null>, key: string): void {
  const ground = useGround()
  useLayoutEffect(() => {
    if (!ground) return
    const measure = () => {
      const w = window.innerWidth
      const h = window.innerHeight
      let right = 0
      let low = 0
      const s = side.current?.getBoundingClientRect()
      // Beside the play on a wide screen; on a narrow one it comes up from the bottom instead.
      if (s && s.width > 0) {
        if (s.width < w * 0.7) right = w - s.left
        else low = h - s.top
      }
      const b = bottom.current?.getBoundingClientRect()
      if (b && b.height > 0) low = Math.max(low, h - b.top)
      ground.clear(right, Math.min(low, h * 0.62))
    }
    measure()
    const watch = new ResizeObserver(measure)
    for (const r of [side, bottom]) if (r.current) watch.observe(r.current)
    window.addEventListener('resize', measure)
    return () => {
      watch.disconnect()
      window.removeEventListener('resize', measure)
      ground.clear(0, 0)
    }
  }, [ground, side, bottom, key])
}

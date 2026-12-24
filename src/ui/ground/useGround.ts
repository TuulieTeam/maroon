import { createContext, useContext, useLayoutEffect, useRef } from 'react'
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

/** Room under a man's boots for his name. */
const TAG = 28

/**
 * Keep the action clear of whatever's in front of it: the drawer, tonight's call, and the strip along the
 * bottom. Panels can sit at the side or come up from below, so ask where they ended up.
 */
export function useClear(drawer: RefObject<HTMLElement | null>, card: RefObject<HTMLElement | null>, strip: RefObject<HTMLElement | null>, key: string): void {
  const ground = useGround()
  // The commentary runs to one line or three. Remember the most it's needed, or the camera nods along to it.
  const deepest = useRef(0)
  useLayoutEffect(() => {
    if (!ground) return
    const measure = () => {
      const w = window.innerWidth
      const h = window.innerHeight
      let right = 0
      let low = 0
      for (const panel of [drawer.current, card.current]) {
        const r = panel?.getBoundingClientRect()
        if (!r || !r.width || !r.height) continue
        if (r.left > w * 0.25 && r.right > w * 0.9) right = Math.max(right, w - r.left)
        else low = Math.max(low, h - r.top + TAG)
      }
      const r = strip.current?.getBoundingClientRect()
      // Nothing to it means it's put away, not that it's covering the lot.
      if (r?.width) deepest.current = Math.max(deepest.current, h - r.top)
      ground.clear(right, Math.min(Math.max(low, deepest.current), h * 0.62))
    }
    const turned = () => {
      deepest.current = 0
      measure()
    }
    measure()
    const watch = new ResizeObserver(measure)
    for (const r of [drawer, card, strip]) if (r.current) watch.observe(r.current)
    window.addEventListener('resize', turned)
    return () => {
      watch.disconnect()
      window.removeEventListener('resize', turned)
      ground.clear(0, 0)
    }
  }, [ground, drawer, card, strip, key])
}

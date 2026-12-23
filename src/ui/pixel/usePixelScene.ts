import { useEffect, useRef } from 'react'
import type { RefObject } from 'react'
import { H } from './stadium'

/**
 * Runs a pixel scene on a canvas that is H pixels tall and as wide as its box allows. `paint` gets
 * now = 0 when the viewer has asked for less motion, and must draw a good still for it. Pass a
 * function defined outside the component.
 */
export function usePixelScene(
  paint: (ctx: CanvasRenderingContext2D, width: number, now: number) => void,
): RefObject<HTMLCanvasElement | null> {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    // Wide screens get a wider ground, not a cropped one.
    const fit = () => {
      canvas.width = Math.max(200, Math.round((canvas.clientWidth / canvas.clientHeight) * H))
      ctx.imageSmoothingEnabled = false
      last = -1000
    }
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let raf = 0
    let last = -1000
    fit()
    window.addEventListener('resize', fit)
    const frame = (now: number) => {
      // Twelve frames a second is plenty for a crowd, and kind to a phone battery.
      if (now - last > 80) {
        last = now
        paint(ctx, canvas.width, still ? 0 : now)
      }
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', fit)
    }
  }, [paint])

  return canvasRef
}

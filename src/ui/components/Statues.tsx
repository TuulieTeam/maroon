import { useEffect, useRef } from 'react'
import { canvas2d, poly } from '../paper/cut'
import { INK } from '../paper/ink'
import { man } from '../paper/men'
import { Visitor } from '../paper/props'

const SIZE = { w: 104, h: 172 }

/** One of the greats up close, plinth and all. `order` is his place in the line. */
export function Statue({ order, bird }: { order: number; bird?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const dpr = Math.min(3, window.devicePixelRatio || 1)
    el.width = SIZE.w * dpr
    el.height = SIZE.h * dpr
    const c = canvas2d(el)
    c.setTransform(dpr, 0, 0, dpr, 0, 0)
    c.fillStyle = INK.ink
    poly(c, 27, 133, 85, 133, 90, 172, 24, 172)
    c.fill()
    c.fillStyle = INK.maroon
    poly(c, 24, 130, 81, 129, 86, 169, 19, 170)
    c.fill()
    const pose = (['joy', 'stand', 'kick'] as const)[order % 3]
    man(
      c,
      { side: 'QLD', slot: [6, 1, 8, 11, 0, 12][order % 6], number: order + 1, name: '', x: 0, z: 0, speed: 0, heading: Math.PI / 2 + 0.2, pose, hasBall: false, stride: 0, sx: 0, sy: 0, tired: false },
      SIZE.w / 2,
      131,
      98,
      0,
      { up: false, defending: false, bronze: true },
    )
    if (!bird) return
    c.translate(SIZE.w / 2, 35)
    c.scale(0.62, 0.62)
    new Visitor(false).ibis(c, 0, false)
  }, [order, bird])
  return <canvas ref={ref} className="statue" aria-hidden="true" />
}

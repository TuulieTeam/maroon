import { useEffect, useRef } from 'react'
import { STATUE, paintStatue, poseOf } from '../pixel/statue'

/** One of the greats up close, plinth and all. `order` is his place in the line. */
export function Statue({ order, bird }: { order: number; bird?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const ctx = ref.current?.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, STATUE.w, STATUE.h + 1)
    paintStatue(ctx, 11, STATUE.h, poseOf(order), bird)
  }, [order, bird])
  return <canvas ref={ref} width={STATUE.w} height={STATUE.h + 1} className="statue" aria-hidden="true" />
}

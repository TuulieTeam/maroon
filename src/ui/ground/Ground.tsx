import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { GroundContext } from './useGround'
import { Ground } from './world'
import type { Tag } from './world'
import './Ground.css'

/** The most names on screen at once: the man through, and the man to beat. */
const TAGS = 2

/**
 * The ground is always there. Every screen in the game sits in front of this one canvas, so going from
 * the front gate to kick-off to the sheds is a camera move and never a new page. If the browser can't
 * draw it, `useGround` hands out null and each screen falls back to its own flat picture.
 */
export function GroundProvider({ children }: { children: ReactNode }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const tagRefs = useRef<Array<HTMLSpanElement | null>>([])
  const [ground, setGround] = useState<Ground | null>(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    // Moved by hand, sixty times a second: far too often to bother React with.
    const half = Array<number>(TAGS).fill(0)
    const move = (tags: Tag[]) => {
      for (let i = 0; i < TAGS; i++) {
        const el = tagRefs.current[i]
        if (!el) continue
        const tag = tags[i]
        el.hidden = !tag
        if (!tag) continue
        if (el.textContent !== tag.text) {
          el.textContent = tag.text
          half[i] = el.offsetWidth / 2
        }
        el.className = `ground-tag ${tag.side === 'QLD' ? 'qld' : 'nsw'} ${tag.below ? 'below' : ''}`
        // Out on the wing the name stops at the edge of the screen, so it can always be read.
        const wide = canvas.clientWidth
        const x = Math.min(Math.max(tag.x * wide, half[i]), wide - half[i])
        el.style.transform = `translate(${x.toFixed(1)}px, ${(tag.y * canvas.clientHeight).toFixed(1)}px)`
      }
    }
    let made: Ground | null = null
    try {
      made = new Ground(canvas, move)
    } catch {
      // No WebGL2 here. The flat pictures still work.
    }
    setGround(made)
    setReady(true)
    return () => made?.destroy()
  }, [])

  return (
    <GroundContext value={ground}>
      <canvas ref={canvasRef} className="ground" data-match="" hidden={ready && !ground} aria-hidden="true" />
      <div className="ground-tags" aria-hidden="true">
        {Array.from({ length: TAGS }, (_, i) => (
          <span key={i} ref={(el) => { tagRefs.current[i] = el }} className="ground-tag" hidden />
        ))}
      </div>
      {ready && children}
    </GroundContext>
  )
}

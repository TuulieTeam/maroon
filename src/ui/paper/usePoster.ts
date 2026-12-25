import { useLayoutEffect, useRef, useState } from 'react'
import { Poster } from './Poster'
import type { Night } from './Poster'

/** Print tonight's poster behind the words. `broke` if this browser won't draw at all. */
export function usePoster({ blueCrowd, wet, gulls }: Night) {
  const root = useRef<HTMLElement>(null)
  const back = useRef<HTMLCanvasElement>(null)
  const front = useRef<HTMLCanvasElement>(null)
  const [poster, setPoster] = useState<Poster | null>(null)
  const [broke, setBroke] = useState(false)

  useLayoutEffect(() => {
    let made: Poster | null = null
    try {
      made = new Poster(root.current!, back.current!, front.current!, { blueCrowd, wet, gulls })
    } catch (e) {
      console.error(e)
    }
    setPoster(made)
    setBroke(!made)
    return () => made?.destroy()
  }, [blueCrowd, wet, gulls])

  return { root, back, front, poster, broke }
}

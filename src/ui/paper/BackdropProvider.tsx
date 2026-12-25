import { useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Backdrop } from './Backdrop'
import { BackdropContext } from './backdropContext'
import './backdrop.css'

/** The sheet of paper the whole game's printed on. */
export function BackdropProvider({ children }: { children: ReactNode }) {
  const back = useRef<HTMLCanvasElement>(null)
  const front = useRef<HTMLCanvasElement>(null)
  const [backdrop, setBackdrop] = useState<Backdrop | null>(null)
  useLayoutEffect(() => {
    let made: Backdrop | null = null
    try {
      made = new Backdrop(back.current!, front.current!)
    } catch (e) {
      console.error(e)
    }
    setBackdrop(made)
    return () => made?.destroy()
  }, [])
  return (
    <BackdropContext value={backdrop}>
      <canvas ref={back} className="backdrop" aria-hidden="true" />
      <canvas ref={front} className="backdrop" aria-hidden="true" />
      {children}
    </BackdropContext>
  )
}

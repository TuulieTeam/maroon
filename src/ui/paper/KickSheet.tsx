import { useCallback, useEffect, useRef, useState } from 'react'
import type { Decision, Strike } from '../../engine'
import { KICKING, aimAt, aimFor, strikeAt } from '../../match/kicking'
import { verdictOf } from './Poster'
import type { Poster } from './Poster'
import { Sheet } from './Sheet'

/** Boot to posts, in ms. */
const FLIGHT = 950
/** A tap left over from the last button must not take the kick. */
const SETTLE = 450

interface Flight {
  strike: Strike
  made: boolean
  aim: number
  at: number
}

interface KickSheetProps {
  poster: Poster | null
  decision: Decision
  /** Who he is to Queensland: Tino, not Tino Fa’asuamaleaui. */
  kicker: string
  /** Decides the outcome of a strike. Called once, the moment boot meets ball. */
  onStrike: (strike: Strike) => boolean
  /** The ball has got there: let the match know. */
  onLanded: () => void
}

/** A shot at goal, taken on the same grass. The aim is judged on the frame you saw. */
export function KickSheet({ poster, decision, kicker, onStrike, onLanded }: KickSheetProps) {
  const shot = decision.shot!
  const strikeRef = useRef<HTMLButtonElement>(null)
  const [aim] = useState(() => aimFor(shot))
  // A different swing every time, so it's read and not memorised.
  const [start] = useState(() => Math.random() * Math.PI * 2)
  const [bornAt] = useState(() => performance.now())
  const pointed = useRef(0)
  const flight = useRef<Flight | null>(null)
  const [struck, setStruck] = useState<Flight | null>(null)
  const [there, setThere] = useState(false)
  const landed = useRef(onLanded)
  useEffect(() => {
    landed.current = onLanded
  }, [onLanded])

  const launch = useCallback(
    (own: boolean) => {
      if (flight.current || performance.now() - bornAt < SETTLE) return
      // Judged on what was on the screen, not on where the maths had got to since.
      const strike: Strike = own ? strikeAt(aim, pointed.current) : 'KICKER'
      const made = onStrike(strike)
      const his = aim.posts + (made ? 0.35 : 1.8) * aim.half * (start > Math.PI ? 1 : -1)
      flight.current = { strike, made, aim: own ? pointed.current : his, at: performance.now() }
      setStruck(flight.current)
    },
    [aim, bornAt, onStrike, start],
  )

  useEffect(() => {
    if (!struck) return
    const t = window.setTimeout(() => {
      setThere(true)
      landed.current()
    }, FLIGHT)
    return () => window.clearTimeout(t)
  }, [struck])

  useEffect(() => {
    strikeRef.current?.focus({ preventScroll: true })
  }, [])

  useEffect(() => {
    if (!poster) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== ' ' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
      if (e.target instanceof HTMLElement && e.target !== strikeRef.current && e.target.closest('button, input')) return
      e.preventDefault()
      launch(true)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [launch, poster])

  useEffect(() => {
    if (!poster) return
    poster.lineUp({
      kicker: shot.kicker,
      metresOut: shot.metresOut,
      from: shot.from,
      conversion: shot.kind === 'CONVERSION',
      posts: aim.posts,
      half: aim.half,
      paint: KICKING.paint,
      read: (now) => {
        const f = flight.current
        if (!f) pointed.current = aimAt(aim, now - bornAt, start)
        return { aim: pointed.current, flight: f && { aim: f.aim, strike: f.strike, made: f.made, t: Math.min(1, Math.max(0, (now - f.at) / FLIGHT)) } }
      },
    })
    return () => poster.lineUp(null)
  }, [poster, shot, aim, bornAt, start])

  // The paper stays put until it gets there, so the ground doesn't move while everybody's watching the ball.
  if (struck && there) return <p className="sr-only" role="status">{verdictOf(struck.strike, struck.made)}.</p>
  return (
    <Sheet kind="kick" label={`${decision.title}. ${decision.situation}`}>
      <h2>{decision.title}</h2>
      <p className="sit">{decision.situation}</p>
      <p className="boot"><b>{Math.round(shot.odds * 100)}</b><span>in 100, if you leave it to him.</span></p>
      <div className="row">
        {/* Nothing to aim at if the picture didn't print, so he takes them. */}
        {poster && (
          <button ref={strikeRef} type="button" className="b go" disabled={!!struck} onPointerDown={() => launch(true)} onClick={() => launch(true)}>
            Strike it<small className="w-only">Space</small>
          </button>
        )}
        <button type="button" className="b alt" disabled={!!struck} onClick={() => launch(false)}>Leave it to {kicker}</button>
      </div>
    </Sheet>
  )
}

import { useContext, useEffect, useRef, useState } from 'react'
import type { ManRecord } from '../../legends'
import { useIbis } from '../hooks/useIbis'
import { Pic } from '../paper/Pic'
import { BackdropContext, useBackdrop } from '../paper/backdropContext'
import '../components/Leaf.css'
import './TitleScreen.css'

export interface TitleItem {
  label: string
  detail: string
  onClick: () => void
}

interface TitleScreenProps {
  /** The one thing to do next. */
  main: TitleItem
  items: TitleItem[]
  /** Your greats, oldest first. They stand on top of the name for good. */
  bronze: ManRecord[]
}

/** The front gate: the name of the game as big as it'll go, and the side lined up in front of it for the anthem. */
export function TitleScreen({ main, items, bronze }: TitleScreenProps) {
  const ibis = useIbis(bronze.length)
  const view = useRef<HTMLDivElement>(null)
  const drawn = useContext(BackdropContext) !== null
  useBackdrop(undefined, false, { mode: 'gate', bronze: bronze.length, ibis }, view)
  const [help, setHelp] = useState(false)
  const helpRef = useRef<HTMLElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const show = (on: boolean) => {
    setHelp(on)
    window.requestAnimationFrame(() => (on ? helpRef : buttonRef).current?.focus({ preventScroll: true }))
  }
  useEffect(() => {
    if (!help) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') show(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [help])

  return (
    <main className="gate">
      <div ref={view} className="gate-view" />
      <div className="gate-band">
        <h1 className={drawn ? 'sr-only' : 'gate-name'}>Maroon</h1>
        <p className="gate-line">Pick the side. Make the calls. Win Queensland the shield.</p>
        <nav className="gate-menu" aria-label="Main menu">
          <button type="button" className="btn go gate-main" onClick={main.onClick}>
            <span>{main.label}</span>
            <small>{main.detail}</small>
          </button>
          {items.map((item) => (
            <button key={item.label} type="button" className="btn" onClick={item.onClick}>
              <span>{item.label}</span>
              <small>{item.detail}</small>
            </button>
          ))}
          <button ref={buttonRef} type="button" className="btn" aria-expanded={help} onClick={() => show(!help)}>
            <span>How to play</span>
            <small>Seven things to know</small>
          </button>
        </nav>
      </div>
      {help && (
        <section ref={helpRef} className="gate-help drawer leaf paper" aria-labelledby="help-title" tabIndex={-1}>
          <div className="drawer-head">
            <h2 id="help-title">How to play</h2>
            <button type="button" className="btn pic" aria-label="Close" onClick={() => show(false)}><Pic name="close" /></button>
          </div>
          <ol className="drawer-body">
            <li>
              <strong>Pick 19 and two reserves.</strong> Play men where they play. In a hurry? “Straight to kick-off” names the side for you.
            </li>
            <li>
              <strong>Read the scouting line.</strong> It says where the Blues are soft and how they defend. Set your plan to suit.
            </li>
            <li>
              <strong>Coach it live.</strong> The match stops for the big calls: last tackle, penalties, a man in the clear, the captain’s challenge, half time. Change the plan or the bench whenever you like.
            </li>
            <li>
              <strong>Read the clue.</strong> Most calls come with something you’ve spotted. Work out what it means and the odds swing your way.
            </li>
            <li>
              <strong>Kick the goals.</strong> The aim swings across the posts. Strike it when it’s between them. A better kicker gives you longer.
            </li>
            <li>
              <strong>Call it once.</strong> “Queenslander!” lifts the whole side for eight minutes, then their legs go. It bites hardest with their backs to the wall.
            </li>
            <li>
              <strong>See what it cost you.</strong> After full time, Sliding Doors replays the game with your biggest calls changed.
            </li>
          </ol>
        </section>
      )}
    </main>
  )
}

import { useCallback, useEffect, useId, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useClear, useGround } from '../ground/useGround'
import { Icon } from './Icon'
import '../screens/LiveMatchScreen.css'
import './Scene.css'

export interface SceneTab {
  id: string
  label: string
  body: ReactNode
  /** More than a side panel's worth, so it gets the whole window, in columns. */
  wide?: boolean
}

interface SceneProps {
  name: string
  header: ReactNode
  /** Stands on the grass, just above the bottom row. */
  children?: ReactNode
  /** One line, lower third. */
  caption?: ReactNode
  tabs: SceneTab[]
  /** The tab that's open when you get here, if any. */
  start?: string
  /** What to do next. */
  actions: ReactNode
  /** The picture for browsers that can't draw the ground. */
  flat: ReactNode
  /** Something's playing out on the ground: everything else gets out of its way till it's done. */
  playing?: ReactNode
}

/** Nothing here ever moves the camera. */
const NOWHERE = { current: null }

/**
 * The time either side of a match, spent at the ground. The grass says what matters, one line says the
 * rest, and everything you might want to read is one press away in the box. The window never scrolls.
 */
export function Scene({ name, header, children, caption, tabs, start, actions, flat, playing }: SceneProps) {
  const ground = useGround()
  const [open, setOpen] = useState<string | null>(start ?? null)
  const [last, setLast] = useState(start ?? tabs[0]?.id)
  const drawerRef = useRef<HTMLElement>(null)
  const lowerRef = useRef<HTMLDivElement>(null)
  const tabsRef = useRef<HTMLDivElement>(null)
  const id = useId()
  const now = playing ? null : (tabs.find((t) => t.id === open) ?? null)
  useClear(now && !now.wide ? drawerRef : NOWHERE, NOWHERE, lowerRef, `${now?.id}-${!!playing}`)

  const goTo = useCallback((next: string | null, from?: string) => {
    setOpen(next)
    if (next) setLast(next)
    window.requestAnimationFrame(() => (next ? drawerRef.current : tabsRef.current?.querySelector<HTMLElement>(`[data-tab="${from}"]`))?.focus({ preventScroll: true }))
  }, [])

  useEffect(() => {
    if (playing) return
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      if (e.key === 'Escape' && open) goTo(null, open)
      else if (e.key.toLowerCase() === 'b' && last) goTo(open ? null : last, open ?? undefined)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, last, playing, goTo])

  return (
    <main className={`scene ${name} ${now ? (now.wide ? 'scene-wide' : 'scene-open') : ''} ${ground ? '' : 'flat'}`}>
      {!ground && <div className="scene-flat">{flat}</div>}
      {playing}
      <div className="scene-upper" hidden={!!playing}>
        <header className="scene-top">{header}</header>
        <div ref={lowerRef} className="scene-lower">
          {children}
          {caption && <div className="scene-caption">{caption}</div>}
        </div>
        {/* Stays put while it's shut, so whatever's in there keeps working on it. */}
        <section ref={drawerRef} id={id} className={`live-drawer scene-drawer ${now?.wide ? 'wide' : ''}`} aria-label={now?.label ?? 'The box'} tabIndex={-1} hidden={!now}>
          <div className="scene-drawer-head">
            <span aria-hidden="true">{now?.label}</span>
            <button type="button" className="hud-btn drawer-close" aria-label="Close" onClick={() => goTo(null, open ?? undefined)}>
              <Icon name="close" />
            </button>
          </div>
          {tabs.map((t) => (
            <div key={t.id} className="drawer-body" hidden={now?.id !== t.id}>
              {t.wide ? <div className="drawer-cols">{t.body}</div> : t.body}
            </div>
          ))}
        </section>
      </div>
      <footer className="scene-row" hidden={!!playing}>
        <div ref={tabsRef} className="scene-tabs" role="group" aria-label="In the box">
          {tabs.map((t) => (
            <button key={t.id} type="button" className="hud-btn" data-tab={t.id} aria-expanded={now?.id === t.id} aria-controls={id} onClick={() => goTo(now?.id === t.id ? null : t.id, t.id)}>
              {t.label}
            </button>
          ))}
        </div>
        <div className="scene-actions">{actions}</div>
      </footer>
    </main>
  )
}

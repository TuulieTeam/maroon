import { useCallback, useEffect, useId, useRef, useState } from 'react'
import type { ReactNode, RefObject } from 'react'
import { Pic } from '../paper/Pic'
import './Leaf.css'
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
  /** The bit of the window the picture's printed in. */
  view: RefObject<HTMLDivElement | null>
  header: ReactNode
  /** Something to fill in, on a sheet beside the picture. */
  children?: ReactNode
  /** Laid over the picture. */
  over?: ReactNode
  /** One line, under the picture. */
  caption?: ReactNode
  tabs: SceneTab[]
  /** The tab that's open when you get here, if any. */
  start?: string
  /** What to do next. */
  actions: ReactNode
  /** Something's being played back: it gets the whole window till it's done. */
  playing?: ReactNode
}

/**
 * The time either side of a match. The picture says what matters, one line says the rest, and everything
 * you might want to read is one press away in the box. The window never scrolls.
 */
export function Scene({ name, view, header, children, over, caption, tabs, start, actions, playing }: SceneProps) {
  const [open, setOpen] = useState<string | null>(start ?? null)
  const [last, setLast] = useState(start ?? tabs[0]?.id)
  const drawerRef = useRef<HTMLElement>(null)
  const tabsRef = useRef<HTMLDivElement>(null)
  const id = useId()
  const now = playing ? null : (tabs.find((t) => t.id === open) ?? null)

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
    <main className={`scene ${name} ${now ? (now.wide ? 'scene-wide' : 'scene-open') : ''}`}>
      {playing}
      <header className="scene-top" hidden={!!playing}>{header}</header>
      {children && <div className="scene-side" hidden={!!playing}>{children}</div>}
      <div ref={view} className="scene-view">{!playing && over}</div>
      <footer className="scene-band" hidden={!!playing}>
        {caption && <div className="scene-caption">{caption}</div>}
        <div ref={tabsRef} className="scene-tabs" role="group" aria-label="In the box">
          {tabs.map((t) => (
            <button key={t.id} type="button" className="btn" data-tab={t.id} aria-expanded={now?.id === t.id} aria-controls={id} onClick={() => goTo(now?.id === t.id ? null : t.id, t.id)}>
              {t.label}
            </button>
          ))}
        </div>
        <div className="scene-actions">{actions}</div>
      </footer>
      {/* Stays put while it's shut, so whatever's in there keeps working on it. */}
      <section ref={drawerRef} id={id} className="scene-drawer drawer leaf paper" aria-label={now?.label ?? 'The box'} tabIndex={-1} hidden={!now}>
        <div className="drawer-head">
          <h2 aria-hidden="true">{now?.label}</h2>
          <button type="button" className="btn pic" aria-label="Close" onClick={() => goTo(null, open ?? undefined)}>
            <Pic name="close" />
          </button>
        </div>
        {tabs.map((t) => (
          <div key={t.id} className="drawer-body" hidden={now?.id !== t.id}>
            {t.wide ? <div className="drawer-cols">{t.body}</div> : t.body}
          </div>
        ))}
      </section>
    </main>
  )
}

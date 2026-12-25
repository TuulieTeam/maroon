import type { ReactNode, Ref } from 'react'
import type { SheetKind } from './Poster'

interface SheetProps {
  kind: SheetKind
  /** What a screen reader says when it lands here. */
  label: string
  modal?: boolean
  ref?: Ref<HTMLElement>
  children: ReactNode
}

/** A sheet of paper laid on the poster. `Poster` decides where, so nobody in the play is under it. */
export function Sheet({ kind, label, modal, ref, children }: SheetProps) {
  return (
    <section ref={ref} className={`sheet ${kind}`} role={modal ? 'dialog' : 'group'} aria-modal={modal} aria-label={label} tabIndex={-1}>
      <div className="cut" />
      <div className="in">{children}</div>
    </section>
  )
}

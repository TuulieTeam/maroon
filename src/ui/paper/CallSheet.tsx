import { useCallback, useEffect, useRef } from 'react'
import type { Decision, Score } from '../../engine'
import { tipHeard } from '../tips'
import { CutWord } from './Pic'
import { Sheet } from './Sheet'
import { VIGNETTES } from './vignettes'

interface CallSheetProps {
  decision: Decision
  score: Score
  tip: string | undefined
  onChoose: (id: string) => void
}

/** The match has stopped and everyone is looking at the box. Number keys work too. */
export function CallSheet({ decision, score, tip, onChoose: choose }: CallSheetProps) {
  const ref = useRef<HTMLElement>(null)
  const { title, situation, read, options, kind } = decision
  const onChoose = useCallback(
    (id: string) => {
      tipHeard(kind)
      choose(id)
    },
    [choose, kind],
  )

  useEffect(() => {
    ref.current?.focus({ preventScroll: true })
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // A held key must not answer the next question too.
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
      const option = options[Number(e.key) - 1]
      if (option) onChoose(option.id)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [options, onChoose])

  // Some calls already say the score. The rest need it: it's half the answer.
  const says = /QLD \d+ \S \d+ NSW\.?/.exec(situation)?.[0]
  const [before, after] = says ? situation.split(says) : [situation, '']
  return (
    <Sheet ref={ref} kind="call" label={[title, situation, read, tip].filter(Boolean).join(' ')}>
      <div className="words">
        <h2>{title}</h2>
        <p className="sit">
          {before}
          {says ? <span className="whole">{says}</span> : ` Queensland\u00a0${score.qld}, Blues\u00a0${score.nsw}.`}
          {after}
        </p>
        {read ? (
          <div className="clue">
            <Glasses />
            <p>{read}</p>
          </div>
        ) : (
          <div className="nogap" />
        )}
        {tip && <p className="tip w-only">{tip}</p>}
      </div>
      <div className={`opts ${options.length > 3 ? 'four' : ''}`}>
        {options.map((o, i) => (
          <button key={o.id} type="button" className="o" onClick={() => onChoose(o.id)}>
            <span className="n" aria-hidden="true"><CutWord word={String(i + 1)} /></span>
            <svg className="v" viewBox="0 0 74 50" aria-hidden="true" dangerouslySetInnerHTML={{ __html: VIGNETTES[o.id] ?? '' }} />
            <span>
              <strong>{o.label}</strong>
              <em>{o.detail}</em>
            </span>
            {o.odds !== undefined && <span className="odds">{o.odds}<small>in 100</small></span>}
          </button>
        ))}
      </div>
    </Sheet>
  )
}

/** What the box has spotted, through the box's own glasses. */
function Glasses() {
  return (
    <svg viewBox="0 0 60 40" aria-hidden="true">
      <g fill="#2B1420">
        <path d="M8 4h14l5 12v8H3zM38 4h14l5 20H33v-8z" />
        <path d="M25 12h10v10H25z" />
        <circle cx="15" cy="26" r="13" />
        <circle cx="45" cy="26" r="13" />
      </g>
      <circle cx="15" cy="26" r="8.6" fill="#74893A" />
      <circle cx="45" cy="26" r="8.6" fill="#74893A" />
      <path d="M15 17.4v17.2M45 17.4v17.2" stroke="#F5E9CF" strokeWidth="1.8" />
      <circle cx="19" cy="23" r="2.6" fill="#EDAA25" />
      <circle cx="49" cy="23" r="2.6" fill="#EDAA25" />
    </svg>
  )
}

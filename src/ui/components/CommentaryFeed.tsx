import { useLayoutEffect, useRef, useState } from 'react'
import type { MatchEvent } from '../../engine'
import './CommentaryFeed.css'

interface CommentaryFeedProps {
  events: MatchEvent[]
  /** Show your calls in the log (they're noise when the assistant is making them). */
  showCalls: boolean
}

/** How close to the bottom (px) still counts as "watching live" and keeps the feed auto-scrolling. */
const STICK_THRESHOLD = 48

const MAJOR = new Set(['HALF_TIME', 'FULL_TIME', 'GOLDEN_POINT', 'RALLY', 'FIELD_GOAL', 'PENALTY_GOAL', 'CHALLENGE_WON', 'CHALLENGE_LOST'])

/** A call reads as what you decided, not as the question all over again. */
function lineText(event: MatchEvent): string {
  if (event.type !== 'DECISION') return event.commentary
  const chosen = event.decision?.options.find((o) => o.id === event.chosen)
  return `${event.decision?.title.replace(/[?.!]?$/, (m) => m || '.')} Your call: ${chosen?.label.toLowerCase()}.`
}

function lineClass(event: MatchEvent): string {
  const classes = ['commentary-line']
  if (event.type === 'COLOR') classes.push('color')
  if (event.type === 'TRY') classes.push(event.side === 'QLD' ? 'try-qld' : 'try-nsw')
  if (event.type === 'PENALTY') classes.push('penalty')
  if (event.type === 'INTERCHANGE') classes.push('interchange')
  if (event.type === 'LINE_BREAK' || event.type === 'HALF_BREAK') classes.push('break')
  if (event.type === 'TACTICS' || event.type === 'DECISION') classes.push(event.side === 'QLD' ? 'box' : 'box blues')
  if (MAJOR.has(event.type)) classes.push('major')
  return classes.join(' ')
}

/**
 * A scrollable live feed: the FULL call log is kept (newest at the bottom) and the view auto-sticks to
 * the live edge as calls arrive. Scroll up to read what flew by and the feed stops chasing the bottom;
 * a "Jump to live" pill returns you to the action. Only this region scrolls when the pointer is over
 * it, so the page still scrolls normally elsewhere.
 */
export function CommentaryFeed({ events: all, showCalls }: CommentaryFeedProps) {
  // A shot at goal speaks for itself, and so does a break nobody made a call on: the next line says how it went.
  const events = all.filter((e) => e.type !== 'DECISION' || (showCalls && e.decision?.kind !== 'STRIKE' && e.chosen !== 'PLAY_ON'))
  const scrollRef = useRef<HTMLDivElement>(null)
  const stick = useRef(true)
  const lastTop = useRef(0)
  const [showJump, setShowJump] = useState(false)

  // Chase the live edge when a new call arrives — but only while the viewer is parked at the bottom.
  useLayoutEffect(() => {
    const el = scrollRef.current
    if (el && stick.current) el.scrollTop = el.scrollHeight
  }, [events.length])

  const handleScroll = () => {
    const el = scrollRef.current
    if (!el) return
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < STICK_THRESHOLD
    // Only a scroll UP is the viewer's doing. At 4x the next line can land before the browser reports
    // our own scroll, which then looks short of the bottom and used to strand the feed for good.
    if (atBottom) stick.current = true
    else if (el.scrollTop < lastTop.current) stick.current = false
    lastTop.current = el.scrollTop
    setShowJump(!stick.current)
  }

  const jumpToLive = () => {
    const el = scrollRef.current
    // Instant, not smooth: a smooth animation fires intermediate scroll events that would re-trigger
    // handleScroll mid-flight (seeing "not at bottom") and cancel the re-stick during fast playback.
    if (el) el.scrollTop = el.scrollHeight
    stick.current = true
    setShowJump(false)
  }

  // The single newest call, announced via a tiny isolated live region — NOT the whole scrollable
  // backlog, which would make a screen reader re-read history on every tick during fast playback.
  const latest = events[events.length - 1]

  return (
    <div className="commentary-feed-wrap">
      <div className="commentary-feed" ref={scrollRef} onScroll={handleScroll}>
        {events.map((event, i) => {
          // Name the speaker only when it CHANGES from the line before — reads like a broadcast
          // transcript (the caller's name on a hand-off, clean otherwise) rather than a per-line tag.
          const showSpeaker = event.persona && event.persona !== events[i - 1]?.persona
          const speakerClass = event.personaRole === 'Caller' ? 'commentary-caller' : 'commentary-analyst'
          return (
            <div className={lineClass(event)} key={event.seq}>
              <span className="commentary-minute">{event.minute}&apos;</span>
              <span className="commentary-text">
                {showSpeaker && <span className={speakerClass}>{event.persona}</span>}
                {lineText(event)}
              </span>
            </div>
          )
        })}
      </div>
      {showJump && (
        <button type="button" className="commentary-jump" onClick={jumpToLive}>
          ↓ Jump to live
        </button>
      )}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {latest ? `${latest.minute}' ${latest.commentary}` : ''}
      </div>
    </div>
  )
}

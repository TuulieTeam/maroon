import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { GamePlan, MatchEvent, MatchResult, Strike } from '../../engine'
import { benchNow } from '../../match/bench'
import type { CoachLog, Fixture } from '../../match/fixture'
import { readCount, readOf } from '../../match/reads'
import { ActiveTeamPanel } from '../components/ActiveTeamPanel'
import { BroadcastPanel } from '../components/BroadcastPanel'
import { CoachBox } from '../components/CoachBox'
import { CommentaryFeed } from '../components/CommentaryFeed'
import { DecisionCard } from '../components/DecisionCard'
import { KickView } from '../components/KickView'
import { LiveStatsPanel } from '../components/LiveStatsPanel'
import { PitchView } from '../components/PitchView'
import { RallyButton } from '../components/RallyButton'
import { Scoreboard } from '../components/Scoreboard'
import { Wordmark } from '../components/Wordmark'
import { useMatchPlayback } from '../hooks/useMatchPlayback'
import type { PlaybackSpeed } from '../hooks/useMatchPlayback'
import { blueCrowdAt } from '../crowd'
import { MatchSound, loadMuted, saveMuted } from '../sound'
import './LiveMatchScreen.css'

interface LiveMatchScreenProps {
  fixture: Fixture
  /** Match identity + stakes echoed from the hub so the tension carries into the broadcast. */
  gameLabel: string
  venueName: string
  stakesLabel: string
  /** The match as it was actually coached, plus the calls that made it so. */
  onComplete: (result: MatchResult, log: CoachLog) => void
}

const SPEEDS: PlaybackSpeed[] = [1, 2, 4]
const CALLS_KEY = 'maroon.takeCalls.v1'
const KICKS_KEY = 'maroon.takeKicks.v1'

function loadSwitch(key: string, usual: boolean): boolean {
  try {
    const saved = localStorage.getItem(key)
    return saved === null ? usual : saved !== '0'
  } catch {
    return usual
  }
}

function saveSwitch(key: string, on: boolean): void {
  try {
    localStorage.setItem(key, on ? '1' : '0')
  } catch {
    // The setting just won't be remembered.
  }
}

/** A swinging aim is all movement, so anyone who has asked for less of it opts in rather than out. */
const loadTakeKicks = () => loadSwitch(KICKS_KEY, !window.matchMedia('(prefers-reduced-motion: reduce)').matches)

export function LiveMatchScreen({ fixture, gameLabel, venueName, stakesLabel, onComplete }: LiveMatchScreenProps) {
  const [takeCalls, setTakeCalls] = useState(() => loadSwitch(CALLS_KEY, true))
  const [takeKicks, setTakeKicks] = useState(loadTakeKicks)
  const playback = useMatchPlayback(fixture, takeCalls, takeKicks)
  const { result, calls, revealed, current, done, paused, asking, setPaused, order, answer, foresee } = playback
  const [plan, setPlan] = useState<GamePlan>(fixture.plan)
  const [assistantRunsBench, setAssistantRunsBench] = useState(true)
  const [halfTimeSeen, setHalfTimeSeen] = useState(false)
  const [muted, setMuted] = useState(loadMuted)
  const blueCrowd = blueCrowdAt(fixture.setup.series?.venue)
  const wet = fixture.setup.wet === true
  const sound = useRef<MatchSound | null>(null)
  const resumeRef = useRef<HTMLButtonElement>(null)
  const pauseRef = useRef<HTMLButtonElement>(null)
  const pitchRef = useRef<HTMLDivElement>(null)
  /** A kick in the air: how it was struck, how it ends, and the event that says so. */
  const inFlight = useRef<{ strike: Strike; seq: number } | null>(null)
  /** The last kick to land, kept on screen until play moves on. */
  const [landed, setLanded] = useState<{ question: MatchEvent; until: number } | null>(null)

  const halfTimeOpen = !halfTimeSeen && current.type === 'HALF_TIME'
  const { bench, lapsed } = useMemo(
    () => benchNow(result.bench, result.events, calls, revealed.length),
    [result, calls, revealed.length],
  )
  const live = current.live

  // The verdict on the call just made hangs over the pitch for the next few plays, then gets out of the way.
  const lastCall = asking ? undefined : revealed.findLast((e) => e.type === 'DECISION' && e.decision?.kind !== 'STRIKE')
  const answered = lastCall && calls.some((c) => c.type === 'DECIDE' && c.atSeq === lastCall.seq)
  const read = answered && current.seq - lastCall.seq <= 4 ? readOf(lastCall) : undefined
  const tally = read ? readCount(revealed, calls) : null

  const lining = asking?.decision?.kind === 'STRIKE' ? asking : null
  const kick = lining ?? (landed && current.seq <= landed.until ? landed.question : null)
  const strike = useCallback(
    (how: Strike) => {
      const end = foresee(how)
      inFlight.current = { strike: how, seq: end.seq }
      sound.current?.boot()
      return end.made
    },
    [foresee],
  )
  const ballLanded = () => {
    if (!lining || !inFlight.current) return
    setLanded({ question: lining, until: inFlight.current.seq })
    answer(inFlight.current.strike, inFlight.current.seq)
  }

  const cry = revealed.find((e) => e.type === 'RALLY')
  const rally = useCallback(() => order((atSeq) => ({ type: 'RALLY', atSeq })), [order])

  const finish = useCallback(
    () => onComplete(result, { plan: fixture.plan, calls }),
    [onComplete, result, fixture.plan, calls],
  )

  // Sound lives and dies with this screen. The kick-off tap is the gesture browsers ask for.
  useEffect(() => {
    const s = new MatchSound(blueCrowd)
    s.start(loadMuted(), wet)
    sound.current = s
    return () => s.stop()
  }, [blueCrowd, wet])
  useEffect(() => {
    sound.current?.play(current)
  }, [current])
  useEffect(() => {
    if (lining) sound.current?.hush()
  }, [lining])

  // Someone's in the clear and half the clue is on the pitch, so frame it with the card.
  const away = asking?.decision?.away
  useEffect(() => {
    const pitch = pitchRef.current
    if (!away || !pitch) return
    const hidden = pitch.getBoundingClientRect().top < parseFloat(getComputedStyle(pitch).scrollMarginTop)
    const card = pitch.nextElementSibling
    if (hidden || (card && card.getBoundingClientRect().bottom > window.innerHeight)) pitch.scrollIntoView({ block: 'start' })
  }, [away])

  useEffect(() => {
    if (halfTimeOpen) setPaused(true)
  }, [halfTimeOpen, setPaused])

  const backOut = useCallback(() => {
    setHalfTimeSeen(true)
    setPaused(false)
  }, [setPaused])

  useEffect(() => {
    if (!halfTimeOpen) return
    resumeRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') backOut()
      // One button in here, so Tab has nowhere else to go.
      if (e.key === 'Tab') {
        e.preventDefault()
        resumeRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [halfTimeOpen, backOut])

  // Answering a call or leaving the sheds removes the button you were on. Land on Pause, not the top of the page.
  useEffect(() => {
    if (!asking && !halfTimeOpen && document.activeElement === document.body) pauseRef.current?.focus({ preventScroll: true })
  }, [asking, halfTimeOpen, kick])

  const changePlan = (next: GamePlan) => {
    setPlan(next)
    order((atSeq) => ({ type: 'PLAN', atSeq, plan: next }))
  }

  const toggleCalls = (on: boolean) => {
    setTakeCalls(on)
    saveSwitch(CALLS_KEY, on)
  }
  const toggleKicks = (on: boolean) => {
    setTakeKicks(on)
    saveSwitch(KICKS_KEY, on)
  }

  return (
    <div className="app-shell">
      {halfTimeOpen && (
        <div className="halftime-overlay" role="dialog" aria-modal="true" aria-label="Half time">
          <div className="halftime-modal">
            <BroadcastPanel slot="halfTime" segments={result.broadcast.halfTime} />
            <button ref={resumeRef} type="button" className="btn-primary halftime-resume" onClick={backOut}>
              {takeCalls ? 'Into the sheds' : 'Back to the match'}
            </button>
          </div>
        </div>
      )}

      <div className="live-strip">
        <Wordmark />
        <span className={`live-pill ${done ? 'is-fulltime' : ''}`}>{done ? 'FULL TIME' : 'LIVE'}</span>
        <span className="live-kicker">{gameLabel} · {venueName}</span>
        <span className="live-stakes">{stakesLabel}</span>
      </div>

      <Scoreboard
        current={current}
        tackleCount={live?.tackle ?? null}
        possession={live?.possession ?? null}
        momentum={live?.momentum ?? 0}
      />

      <div className="live-main">
        <div className="live-play">
          <div className="live-pitch" ref={pitchRef}>
            <PitchView event={current} speed={playback.speed} venueName={venueName} blueCrowd={blueCrowd} wet={wet} />
            {kick?.decision && (
              <KickView key={kick.seq} decision={kick.decision} blueCrowd={blueCrowd} wet={wet} onStrike={strike} onLanded={ballLanded} />
            )}
            <p className="live-verdict-slot" role="status">
              {read && tally && (
                <span key={lastCall?.seq} className={`live-verdict ${read.right ? 'right' : ''}`}>
                  {read.verdict} <small>{tally.right} of {tally.total}</small>
                </span>
              )}
            </p>
          </div>

          {asking?.decision && !lining && <DecisionCard key={asking.seq} decision={asking.decision} onChoose={answer} />}

          {!done && (
            <RallyButton
              momentum={live?.momentum ?? 0}
              calledAt={cry?.minute ?? null}
              sent={calls.some((c) => c.type === 'RALLY')}
              disabled={halfTimeOpen}
              onRally={rally}
            />
          )}

          <div className="live-controls">
            {done ? (
              <button type="button" className="btn-primary live-finish" onClick={finish}>
                See the result
              </button>
            ) : (
              <>
                <button ref={pauseRef} type="button" className="speed-btn" disabled={!!asking} onClick={() => setPaused(!paused)}>
                  {paused ? 'Play' : 'Pause'}
                </button>
                <div className="speed-group" role="group" aria-label="Playback speed">
                  {SPEEDS.map((s) => (
                    <button
                      key={s}
                      type="button"
                      className={`speed-btn ${playback.speed === s ? 'active' : ''}`}
                      aria-pressed={playback.speed === s}
                      onClick={() => playback.setSpeed(s)}
                    >
                      {s}×
                    </button>
                  ))}
                </div>
                <button type="button" className="speed-btn" disabled={!!asking} onClick={playback.jumpAhead}>
                  Next big moment
                </button>
                <button type="button" className="speed-btn" disabled={!!asking} onClick={playback.skipToEnd}>
                  Full time
                </button>
              </>
            )}
            <button
              type="button"
              className="speed-btn live-sound"
              aria-pressed={!muted}
              onClick={() => {
                const next = !muted
                setMuted(next)
                saveMuted(next)
                sound.current?.setMuted(next)
              }}
            >
              Sound {muted ? 'off' : 'on'}
            </button>
          </div>

          <CommentaryFeed events={revealed} showCalls={takeCalls} />
        </div>

        <aside className="live-side">
          <CoachBox
            plan={plan}
            onPlan={changePlan}
            bench={bench}
            lapsed={lapsed}
            onSub={(offId, onId) => order((atSeq) => ({ type: 'SUB', atSeq, offId, onId }))}
            assistantRunsBench={assistantRunsBench}
            onAssistantBench={(auto) => {
              setAssistantRunsBench(auto)
              order((atSeq) => ({ type: 'BENCH', atSeq, auto }))
            }}
            disabled={done}
          />
          <label className="live-takecalls">
            <input type="checkbox" checked={takeCalls} onChange={(e) => toggleCalls(e.target.checked)} />
            Stop play for the big calls
          </label>
          <label className="live-takecalls">
            <input type="checkbox" checked={takeKicks} onChange={(e) => toggleKicks(e.target.checked)} />
            Take the shots at goal yourself
          </label>
          <LiveStatsPanel revealed={revealed} />
          <ActiveTeamPanel revealed={revealed} startingLineups={{ QLD: fixture.setup.qld.lineup, NSW: fixture.setup.nsw.lineup }} />
        </aside>
      </div>
    </div>
  )
}

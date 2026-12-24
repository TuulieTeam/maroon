import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { GamePlan, MatchEvent, MatchResult, Strike } from '../../engine'
import { benchNow } from '../../match/bench'
import type { CoachLog, Fixture } from '../../match/fixture'
import { readCount, readOf } from '../../match/reads'
import { ActiveTeamPanel } from '../components/ActiveTeamPanel'
import { BroadcastPanel } from '../components/BroadcastPanel'
import { CoachBox } from '../components/CoachBox'
import { CommentaryFeed } from '../components/CommentaryFeed'
import { DecisionCard } from '../components/DecisionCard'
import { Icon } from '../components/Icon'
import { KickView } from '../components/KickView'
import { LiveStatsPanel } from '../components/LiveStatsPanel'
import { PitchView } from '../components/PitchView'
import { RallyButton } from '../components/RallyButton'
import { Scoreboard } from '../components/Scoreboard'
import { applyChange, numbersOf, startersOf } from '../ground/play'
import { useClear, useGround, useStage } from '../ground/useGround'
import { useMatchPlayback } from '../hooks/useMatchPlayback'
import type { PlaybackSpeed } from '../hooks/useMatchPlayback'
import { blueCrowdAt } from '../crowd'
import { lineText } from '../lineText'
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

type Tab = 'coach' | 'commentary' | 'stats'
const TABS: Array<[Tab, string]> = [['coach', 'Coach'], ['commentary', 'Commentary'], ['stats', 'Stats']]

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

/**
 * The match fills the window. Over it: the score, the last thing said, and the few things a coach
 * reaches for. Everything he'd turn around and look up is in the box, one key away.
 */
export function LiveMatchScreen({ fixture, gameLabel, venueName, stakesLabel, onComplete }: LiveMatchScreenProps) {
  const [takeCalls, setTakeCalls] = useState(() => loadSwitch(CALLS_KEY, true))
  const [takeKicks, setTakeKicks] = useState(loadTakeKicks)
  const playback = useMatchPlayback(fixture, takeCalls, takeKicks)
  const { result, calls, revealed, current, done, paused, asking, speed, setPaused, order, answer, foresee } = playback
  const [plan, setPlan] = useState<GamePlan>(fixture.plan)
  const [assistantRunsBench, setAssistantRunsBench] = useState(true)
  const [halfTimeSeen, setHalfTimeSeen] = useState(false)
  const [muted, setMuted] = useState(loadMuted)
  const [box, setBox] = useState(false)
  const [tab, setTab] = useState<Tab>('coach')
  const venue = fixture.setup.series?.venue
  const blueCrowd = blueCrowdAt(venue)
  const wet = fixture.setup.wet === true
  const sound = useRef<MatchSound | null>(null)
  const resumeRef = useRef<HTMLButtonElement>(null)
  const mainRef = useRef<HTMLButtonElement>(null)
  const boxButtonRef = useRef<HTMLButtonElement>(null)
  const drawerRef = useRef<HTMLElement>(null)
  const cardRef = useRef<HTMLDivElement>(null)
  const stripRef = useRef<HTMLDivElement>(null)
  /** A kick in the air: how it was struck, how it ends, and the event that says so. */
  const inFlight = useRef<{ strike: Strike; seq: number } | null>(null)
  /** The last kick to land, kept on screen until play moves on. */
  const [landed, setLanded] = useState<{ question: MatchEvent; until: number } | null>(null)

  const halfTimeOpen = !halfTimeSeen && current.type === 'HALF_TIME'
  const { bench, lapsed } = useMemo(
    () => benchNow(result.bench, result.events, calls, revealed.length),
    [result, calls, revealed.length],
  )

  // The verdict on the call just made hangs under the score for the next few plays, then gets out of the way.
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

  // The ground. Who's wearing what follows the interchanges, so the number on his back is his.
  const ground = useGround()
  useStage(venue, wet, { mode: 'match' })
  useClear(drawerRef, cardRef, stripRef, `${box}-${asking?.seq ?? kick?.seq ?? ''}`)
  const numbers = useMemo(
    () => ({ QLD: numbersOf(fixture.setup.qld), NSW: numbersOf(fixture.setup.nsw) }),
    [fixture],
  )
  const onField = useMemo(
    () => revealed.reduce((on, e) => applyChange(on, e, numbers), startersOf(fixture.setup.qld, fixture.setup.nsw)),
    [revealed, numbers, fixture],
  )
  useLayoutEffect(() => {
    ground?.play(current, onField, speed)
  }, [ground, current, onField, speed])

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

  const toggleBox = useCallback((open: boolean) => {
    setBox(open)
    // Into the box, or back to the button that opened it.
    window.requestAnimationFrame(() => (open ? drawerRef.current : boxButtonRef.current)?.focus({ preventScroll: true }))
  }, [])

  useEffect(() => {
    if (halfTimeOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
      if (e.key.toLowerCase() === 'b') toggleBox(!box)
      else if (e.key === 'Escape' && box) toggleBox(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [box, halfTimeOpen, toggleBox])

  // Answering a call or leaving the sheds removes the button you were on. Land on Pause, not nowhere.
  useEffect(() => {
    if (!asking && !halfTimeOpen && document.activeElement === document.body) mainRef.current?.focus({ preventScroll: true })
  }, [asking, halfTimeOpen, kick, cry, done])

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

  // A question that's been dealt with has nothing to say for itself: leave the last thing said up.
  const said = current.type === 'DECISION' ? revealed.findLast((e) => e.type !== 'DECISION') : current
  const opening = current.type === 'KICKOFF' || (paused && !halfTimeOpen)

  // Two you press once a night. On a phone they wait in the box, and the play gets their room.
  const skip = (
    <button type="button" className="hud-btn rare" aria-label="Full time" title="Skip to full time" disabled={!!asking || done} onClick={playback.skipToEnd}>
      <Icon name="end" />
    </button>
  )
  const mute = (
    <button
      type="button"
      className="hud-btn rare"
      aria-label="Sound"
      title={muted ? 'Sound off' : 'Sound on'}
      aria-pressed={!muted}
      onClick={() => {
        const next = !muted
        setMuted(next)
        saveMuted(next)
        sound.current?.setMuted(next)
      }}
    >
      <Icon name={muted ? 'mute' : 'loud'} />
    </button>
  )

  return (
    <main className={`live-screen ${box ? 'box-open' : ''} ${asking ? 'asking' : ''} ${ground ? '' : 'flat'}`}>
      {!ground && !kick && (
        <div className="live-flat">
          <PitchView event={current} speed={speed} venueName={venueName} blueCrowd={blueCrowd} wet={wet} />
        </div>
      )}
      <h1 className="sr-only">{gameLabel}, {venueName}. {stakesLabel}</h1>

      <header className="live-top">
        <Scoreboard current={current} />
        {opening && <p className="live-billing">{gameLabel} · {venueName}<br />{stakesLabel}</p>}
        <p className="live-verdict-slot" role="status">
          {read && tally && !kick && (
            <span key={lastCall?.seq} className={`live-verdict ${read.right ? 'right' : ''}`}>
              {read.verdict} <small>{tally.right} of {tally.total}</small>
            </span>
          )}
        </p>
      </header>

      <div className="live-bottom">
        <div ref={cardRef} className="live-card">
          {kick?.decision && (
            <KickView key={kick.seq} decision={kick.decision} blueCrowd={blueCrowd} wet={wet} onStrike={strike} onLanded={ballLanded} />
          )}
          {asking?.decision && !lining && <DecisionCard key={asking.seq} decision={asking.decision} onChoose={answer} />}
        </div>

        <div ref={stripRef} className="live-dock">
          {!asking && !kick && said && (
            <p key={said.seq} className={`live-caption ${said.type === 'TRY' ? 'try' : ''} ${said.side === 'NSW' ? 'nsw' : 'qld'}`} aria-hidden="true">
              {lineText(said)}
            </p>
          )}
          <div className="live-controls">
            {!done && (
              <RallyButton
                momentum={current.live?.momentum ?? 0}
                calledAt={cry?.minute ?? null}
                sent={calls.some((c) => c.type === 'RALLY')}
                disabled={halfTimeOpen}
                onRally={rally}
              />
            )}
            {done ? (
              <button ref={mainRef} type="button" className="btn-primary live-finish" onClick={finish}>
                See the result
              </button>
            ) : (
              <>
                <button ref={mainRef} type="button" className="hud-btn" aria-label={paused ? 'Play' : 'Pause'} title={paused ? 'Play' : 'Pause'} disabled={!!asking} onClick={() => setPaused(!paused)}>
                  <Icon name={paused ? 'play' : 'pause'} />
                </button>
                <button
                  type="button"
                  className="hud-btn live-speed"
                  aria-label={`Speed ${speed}×. Change it`}
                  title="Playback speed"
                  onClick={() => playback.setSpeed(SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length])}
                >
                  {speed}×
                </button>
                <button type="button" className="hud-btn" aria-label="Next big moment" title="Next big moment" disabled={!!asking} onClick={playback.jumpAhead}>
                  <Icon name="next" />
                </button>
                {skip}
              </>
            )}
            {mute}
            <button ref={boxButtonRef} type="button" className="hud-btn live-box" aria-expanded={box} title="The coach’s box (B)" onClick={() => toggleBox(!box)}>
              Box
            </button>
          </div>
        </div>
      </div>

      {box && (
        <section ref={drawerRef} className="live-drawer" aria-label="The coach’s box" tabIndex={-1}>
          <div className="drawer-tabs" role="group" aria-label="In the box">
            {TABS.map(([id, label]) => (
              <button key={id} type="button" aria-pressed={tab === id} onClick={() => setTab(id)}>
                {label}
              </button>
            ))}
            <button type="button" className="drawer-close" aria-label="Close the box" onClick={() => toggleBox(false)}>
              <Icon name="close" />
            </button>
          </div>
          <div className="drawer-body">
            {tab === 'coach' && (
              <>
                <div className="drawer-rare">
                  {mute}<span>Sound</span>
                  <span>Skip to full time</span>{skip}
                </div>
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
              </>
            )}
            {tab === 'commentary' && <CommentaryFeed events={revealed} showCalls={takeCalls} />}
            {tab === 'stats' && (
              <>
                <LiveStatsPanel revealed={revealed} />
                <ActiveTeamPanel revealed={revealed} startingLineups={{ QLD: fixture.setup.qld.lineup, NSW: fixture.setup.nsw.lineup }} />
              </>
            )}
          </div>
        </section>
      )}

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

      {/* The single newest call, said once. */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {said ? `${said.minute}' ${lineText(said)}` : ''}
      </div>
    </main>
  )
}

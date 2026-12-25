import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { GamePlan, MatchEvent, MatchResult, SeriesContext, Strike } from '../../engine'
import { benchNow } from '../../match/bench'
import type { CoachLog, Fixture } from '../../match/fixture'
import { readCount, readOf } from '../../match/reads'
import { STARTING_POSITIONS } from '../../data/positions'
import { ActiveTeamPanel } from '../components/ActiveTeamPanel'
import { LiveStatsPanel } from '../components/LiveStatsPanel'
import { blueCrowdAt } from '../crowd'
import { applyChange, numbersOf, startersOf } from '../ground/play'
import { useMatchPlayback } from '../hooks/useMatchPlayback'
import type { PlaybackSpeed } from '../hooks/useMatchPlayback'
import { lineText } from '../lineText'
import { BoxSheet } from '../paper/BoxSheet'
import type { BoxTab } from '../paper/BoxSheet'
import { CallSheet } from '../paper/CallSheet'
import { CryButton } from '../paper/CryButton'
import { HalfTimeSheet } from '../paper/HalfTimeSheet'
import { KickSheet } from '../paper/KickSheet'
import { CutWord, Pic } from '../paper/Pic'
import type { SheetKind } from '../paper/Poster'
import { usePoster } from '../paper/usePoster'
import '../paper/paper.css'
import { MatchSound, loadMuted, saveMuted } from '../sound'
import { knownAs, surname } from '../squad'
import { tipFor } from '../tips'
// The match doesn't use these any more. The screens either side of it still do.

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

/** Would winning tonight win the series? Then the shield comes out. Not for a dead rubber, and not for a one-off. */
function shieldIsOn(series: SeriesContext | undefined): boolean {
  if (!series || series.oneOff) return false
  const { qld, nsw } = series.seriesScore
  return qld < 2 && qld + 1 > nsw && (qld === 1 || series.gameNumber === 3)
}

/** Labels from elsewhere lead with an emoji. The poster has its own pictures. */
const plain = (label: string) => label.replace(/^[^\p{L}\p{N}]+/u, '')

/**
 * The match is one printed poster: the whole field, all night, with the words on the backs of the near
 * stand. Calls, kicks and the box are sheets of paper laid over the half the play isn't in.
 */
export function LiveMatchScreen({ fixture, gameLabel, venueName, stakesLabel, onComplete }: LiveMatchScreenProps) {
  const [takeCalls, setTakeCalls] = useState(() => loadSwitch(CALLS_KEY, true))
  const [takeKicks, setTakeKicks] = useState(loadTakeKicks)
  const playback = useMatchPlayback(fixture, takeCalls, takeKicks)
  const { result, calls, revealed, current, done, paused, asking, speed, setPaused, order, answer, foresee, jumpAhead } = playback
  const [plan, setPlan] = useState<GamePlan>(fixture.plan)
  const [assistantRunsBench, setAssistantRunsBench] = useState(true)
  const [halfTimeSeen, setHalfTimeSeen] = useState(false)
  const [muted, setMuted] = useState(loadMuted)
  const [box, setBox] = useState(false)
  const [tab, setTab] = useState<BoxTab>('plan')
  /** Play was running when the box opened, so it runs again when it shuts. */
  const resume = useRef(false)
  const venue = fixture.setup.series?.venue
  const blueCrowd = blueCrowdAt(venue)
  const wet = fixture.setup.wet === true
  const sound = useRef<MatchSound | null>(null)
  const mainRef = useRef<HTMLButtonElement>(null)
  const boxButtonRef = useRef<HTMLButtonElement>(null)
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

  // The poster. Who's wearing what follows the interchanges, so the number on his back is his.
  const { root, back, front, poster, broke } = usePoster({ blueCrowd, wet, gulls: venue?.id === 'MCG' })
  const { qld, nsw } = fixture.setup
  const numbers = useMemo(() => ({ QLD: numbersOf(qld), NSW: numbersOf(nsw) }), [qld, nsw])
  const known = useMemo(() => new Map([...Object.values(qld.lineup), ...Object.values(nsw.lineup)].map((p) => [p.id, knownAs(p)])), [qld, nsw])
  const called = useCallback((id: string, name: string) => known.get(id) ?? surname(name), [known])
  const onField = useMemo(() => revealed.reduce((on, e) => applyChange(on, e, numbers), startersOf(qld, nsw)), [revealed, numbers, qld, nsw])
  useLayoutEffect(() => {
    poster?.play(current, onField, called, speed)
  }, [poster, current, onField, called, speed])
  useLayoutEffect(() => {
    poster?.tell({
      plan,
      cover: bench.bluesCover,
      planning: box && tab === 'plan',
      energy: STARTING_POSITIONS.map((p) => bench.onField.find((m) => m.slot === p)?.energy ?? 100),
      shield: shieldIsOn(fixture.setup.series),
    })
  }, [poster, plan, bench, box, tab, fixture])
  // Whatever paper is out, find it room. The words on it change size, so ask again every time.
  useLayoutEffect(() => {
    const el = root.current?.querySelector<HTMLElement>('.sheet') ?? null
    poster?.cover(el ? (el.classList[1] as SheetKind) : null, el)
  })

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

  const openBox = useCallback((at?: BoxTab) => {
    if (at) setTab(at)
    resume.current = !paused && !asking && !done
    if (resume.current) setPaused(true)
    setBox(true)
  }, [paused, asking, done, setPaused])
  const shutBox = useCallback(() => {
    if (resume.current) setPaused(false)
    resume.current = false
    setBox(false)
    // Back to the button that opened it.
    window.requestAnimationFrame(() => boxButtonRef.current?.focus({ preventScroll: true }))
  }, [setPaused])

  useEffect(() => {
    if (halfTimeOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
      const key = e.key.toLowerCase()
      const busy = e.target instanceof HTMLElement && e.target.closest('button, input')
      if (key === 'b') {
        if (box) shutBox()
        else openBox()
      } else if (key === 'escape' && box) shutBox()
      else if (asking || done || box) return
      else if (key === 'n') jumpAhead()
      else if (key === ' ' && !busy) {
        e.preventDefault()
        setPaused(!paused)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [box, halfTimeOpen, asking, done, paused, openBox, shutBox, jumpAhead, setPaused])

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
  const kickerName = (name: string) => {
    const him = Object.values(qld.lineup).find((p) => p.name === name)
    return him ? knownAs(him) : surname(name)
  }
  const live = current.live
  const { score } = current
  const words = said ? lineText(said) : ''
  const calling = !!asking && !box
  const tip = useMemo(() => (asking?.decision && !lining ? tipFor(asking.decision.kind) : undefined), [asking, lining])
  const opening = current.type === 'KICKOFF' || (paused && !halfTimeOpen)
  const stakes = plain(stakesLabel)

  // Two you press once a night. On a phone they wait in the box, and the play gets their room.
  const skip = (where: string) => (
    <button type="button" className={`b ${where}`} disabled={!!asking || done} onClick={playback.skipToEnd}>Full time</button>
  )
  const mute = (where: string) => (
    <button
      type="button"
      className={`b pic ${where}`}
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
      <Pic name={muted ? 'mute' : 'loud'} />
    </button>
  )

  return (
    <main ref={root} className="poster" data-mode="wide" data-calling={calling || undefined} data-long={words.length > 88 || undefined} data-vlong={words.length > 168 || undefined}>
      <canvas ref={back} aria-hidden="true" />
      <canvas ref={front} className="front" role="img" aria-label="The whole field from above. Queensland in dark maroon and white shorts, New South Wales in pale blue with a dark hoop." />
      {broke && <p className="broke">The picture didn’t print. Load the page again, or play on by the words.</p>}
      <h1 className="sr-only">{gameLabel}, {venueName}. {stakes}</h1>
      <p className="sr-only">Queensland {score.qld}, New South Wales {score.nsw}. {current.minute} minutes.</p>
      <div className="brand" aria-hidden="true"><CutWord word="MAROON" /></div>
      <p className="corner left" aria-hidden="true"><b>{gameLabel}</b>{stakes}</p>
      <p className="corner right" aria-hidden="true"><b>{venueName}</b>{venue?.city}</p>

      <div className="band">
        <div className="state" aria-hidden="true">
          <b className="tally">Queensland {score.qld}<i>, </i><span>Blues {score.nsw}</span></b>
          <b className="whose">{done ? 'Full time' : halfTimeOpen ? 'Half time' : live ? `${live.possession === 'QLD' ? 'Our' : 'Blues’'} ball, ${live.tackle >= 6 ? 'last tackle' : `tackle ${Math.max(1, live.tackle)}`}` : ''}</b>
          <span className="mom">{done || !live ? '' : live.momentum >= 8 ? 'Maroons on top' : live.momentum <= -8 ? 'Blues on top' : 'Even going'}</span>
        </div>
        <div className="linebox">
          <p className="say" aria-hidden="true">
            {tip ? <><span className="m-only">{tip}</span><span className="w-only">{words}</span></> : words}
          </p>
          <button type="button" className="earlier w-only" onClick={() => openBox('feed')} disabled={halfTimeOpen}>Earlier</button>
        </div>
        <div className="controls" role="group" aria-label="The match">
          {done ? (
            <button ref={mainRef} type="button" className="b go" onClick={finish}>See the result</button>
          ) : (
            <>
              <button ref={mainRef} type="button" className="b pic" aria-label={paused ? 'Play' : 'Pause'} title={paused ? 'Play' : 'Pause'} disabled={!!asking} onClick={() => (box ? shutBox() : setPaused(!paused))}>
                <Pic name={paused ? 'play' : 'pause'} />
              </button>
              <div className="speed w-only" role="group" aria-label="Speed">
                {SPEEDS.map((s) => (
                  <button key={s} type="button" className="b" aria-label={`Speed ${s}×`} aria-pressed={speed === s} onClick={() => playback.setSpeed(s)}>{s}×</button>
                ))}
              </div>
              <button type="button" className="b m-only" aria-label={`Speed ${speed}×. Change it`} onClick={() => playback.setSpeed(SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length])}>{speed}×</button>
              <button type="button" className="b" aria-label="Next big moment" title="Next big moment (N)" disabled={!!asking} onClick={() => { setBox(false); jumpAhead() }}>
                <span className="w-only">Next big moment</span><span className="m-only">Next</span>
              </button>
              {skip('w-only')}
            </>
          )}
          {mute('w-only')}
          <button ref={boxButtonRef} type="button" className="b" aria-expanded={box} title="The coach’s box (B)" disabled={halfTimeOpen} onClick={() => (box ? shutBox() : openBox())}>
            <span className="w-only">The box</span><span className="m-only">Box</span>
          </button>
        </div>
      </div>

      <CryButton
        momentum={live?.momentum ?? 0}
        calledAt={cry?.minute ?? null}
        sent={calls.some((c) => c.type === 'RALLY')}
        disabled={halfTimeOpen || done}
        onCry={rally}
      />

      {/* A slip of paper: how the last call read, or what's on tonight where there's no room to print it. */}
      <div className={`slip ${read || !opening ? '' : 'bill m-only'}`} role="status" data-off={calling || box || halfTimeOpen || (kick && landed) ? '' : undefined}>
        {read && tally && !kick ? <>{read.verdict}<span>{tally.right} of {tally.total} read right</span></> : opening && !kick ? `${gameLabel}, ${venueName}. ${stakes}` : null}
      </div>

      {kick?.decision && !box && (
        <KickSheet key={kick.seq} poster={poster} decision={kick.decision} kicker={kick.decision.shot ? kickerName(kick.decision.shot.kicker) : ''} onStrike={strike} onLanded={ballLanded} />
      )}
      {asking?.decision && !lining && !box && <CallSheet key={asking.seq} decision={asking.decision} score={score} tip={tip} onChoose={answer} />}

      {box && (
        <BoxSheet
          tab={tab}
          onTab={setTab}
          onClose={shutBox}
          plan={plan}
          onPlan={changePlan}
          bench={bench}
          who={(id, name) => ({ number: numbers.QLD.get(id), name: called(id, name) })}
          lapsed={lapsed}
          onSub={(offId, onId) => order((atSeq) => ({ type: 'SUB', atSeq, offId, onId }))}
          assistantRunsBench={assistantRunsBench}
          onAssistantBench={(auto) => {
            setAssistantRunsBench(auto)
            order((atSeq) => ({ type: 'BENCH', atSeq, auto }))
          }}
          disabled={done}
          events={revealed}
          showCalls={takeCalls}
          switches={
            <div className="switches">
              <label className="switch">
                <input type="checkbox" checked={takeCalls} onChange={(e) => toggleCalls(e.target.checked)} />
                Stop play for the big calls
              </label>
              <label className="switch">
                <input type="checkbox" checked={takeKicks} onChange={(e) => toggleKicks(e.target.checked)} />
                Take the shots at goal yourself
              </label>
              <div className="row m-only">{mute('')}{skip('')}</div>
            </div>
          }
          stats={
            <>
              <LiveStatsPanel revealed={revealed} />
              <ActiveTeamPanel revealed={revealed} startingLineups={{ QLD: qld.lineup, NSW: nsw.lineup }} />
            </>
          }
        />
      )}

      {halfTimeOpen && <HalfTimeSheet score={score} segments={result.broadcast.halfTime} button={takeCalls ? 'Into the sheds' : 'Back to the match'} onBack={backOut} />}

      {/* The single newest call, said once. */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {said ? `${said.minute}' ${words}` : ''}
      </div>
    </main>
  )
}

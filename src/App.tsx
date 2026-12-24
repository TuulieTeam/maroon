import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { BluesTeamSheet } from './data/bluesVariants'
import type { Position } from './data/types'
import { originLabel, simulateMatch } from './engine'
import type { GamePlan, MatchResult, MatchSetup, SelectedTeam } from './engine'
import { loadPlan, playFixture, savePlan } from './match/fixture'
import type { CoachLog, Fixture } from './match/fixture'
import { readCount } from './match/reads'
import { scoutingLine } from './match/scouting'
import { buildPressConference, deriveStorylines, postGameBackPage, preGameBackPage, pressureBand } from './coach'
import type { BackPage, BoardOutcome, PressExchange, Storyline } from './coach'
import { useCoach } from './coach/useCoach'
import { NEW_DUEL, challengeFromSeed, dailyKey, duelFromParams, duelQuery, firstGo, gauntletFromParam, goAt, nextLegSeed, recordDaily, summariseDaily } from './daily'
import type { DailyChallenge, Duel, Turn } from './daily'
import { useDaily } from './daily/useDaily'
import { dynastySeriesSeed, eraCardLine, shieldStreak } from './dynasty'
import type { OffseasonReport, StreakFacts } from './dynasty'
import { useDynasty } from './dynasty/useDynasty'
import { priorRecords, retireMen, settleSeries, shedMoments, statues, writeGame } from './legends'
import type { SquadMoment } from './legends'
import { useBook } from './legends/useBook'
import { isWet } from './match/weather'
import type { FeatMint, NearMiss } from './feats'
import { useFeats } from './feats/useFeats'
import { useStage } from './ui/ground/useGround'
import { buildScenarioSetup, scenarioChallenge } from './scenarios'
import type { ScenarioDef } from './scenarios'
import { useScenarios } from './scenarios/useScenarios'
import {
  applyGameResult,
  concludeSeries,
  conditionFormDelta,
  conditionSeed,
  decidingGame,
  fillBluesVacancies,
  gameSeed,
  loadCareer,
  nswDifficultyDelta,
  pickSeriesMvp,
  reinjuryMult,
  renderNewsWire,
  returningNemesis,
} from './series'
import type { SeriesState } from './series'
import { useSeries } from './series/useSeries'
import { SelectionScreen } from './ui/screens/SelectionScreen'
import { PreGameScreen } from './ui/screens/PreGameScreen'
import { LiveMatchScreen } from './ui/screens/LiveMatchScreen'
import { ResultScreen } from './ui/screens/ResultScreen'
import { TitleScreen } from './ui/screens/TitleScreen'
import { ScenarioBrowser } from './ui/components/ScenarioBrowser'
import { Wordmark } from './ui/components/Wordmark'
import { SeriesHubScreen } from './ui/screens/SeriesHubScreen'
import { DailySelectionScreen } from './ui/screens/DailySelectionScreen'
import { DailyResultScreen } from './ui/screens/DailyResultScreen'
import { OffseasonScreen } from './ui/screens/OffseasonScreen'
import { GauntletResultScreen } from './ui/screens/GauntletResultScreen'
import { ScenarioResultScreen } from './ui/screens/ScenarioResultScreen'
import { Highlights } from './ui/components/Highlights'
import { SlidingDoors } from './ui/components/SlidingDoors'
import { STAKES_SHORT } from './ui/seriesStakes'

type Phase =
  | 'title'
  | 'scenarios'
  | 'select'
  | 'pregame'
  | 'live'
  | 'result'
  | 'hub'
  | 'offseason'
  | 'daily-select'
  | 'daily-pregame'
  | 'daily-live'
  | 'daily-result'
  | 'gauntlet-select'
  | 'gauntlet-pregame'
  | 'gauntlet-live'
  | 'gauntlet-result'
  | 'scenario-select'
  | 'scenario-pregame'
  | 'scenario-live'
  | 'scenario-result'

function nswTeamFrom(blues: BluesTeamSheet): SelectedTeam {
  return {
    side: 'NSW',
    lineup: { ...blues.lineup },
    kickerId: blues.kickerId,
    edgeThreats: blues.edgeThreats,
    defence: blues.defence,
  }
}

function lineupIds(team: SelectedTeam): Record<Position, string> {
  const map = {} as Record<Position, string>
  for (const pos of Object.keys(team.lineup) as Position[]) {
    map[pos] = team.lineup[pos].id
  }
  return map
}

const LAP = { mode: 'lap' } as const

export default function App() {
  // The dynasty owns the calendar: it adopts the live series as year one on first run, resolves the
  // current year's roster, and hands the series layer its deterministic per-year seeds.
  const dynasty = useDynasty()
  const rootSeedFactory = useCallback(
    () => dynastySeriesSeed(dynasty.state.dynastySeed, dynasty.state.startYear, dynasty.state.currentYear),
    [dynasty.state.dynastySeed, dynasty.state.startYear, dynasty.state.currentYear],
  )
  const nswFor = useCallback(
    (opponentId: string) => Object.values(dynasty.blues(opponentId).lineup),
    [dynasty],
  )
  const { state, currentContext, careerSummary, recordResult, skipDeadRubber, setDifficulty, newSeries } =
    useSeries(rootSeedFactory, dynasty.roster, nswFor)

  // What your men have done for you. Opened part-way through a series, it can't vouch for who has
  // already debuted, so it starts claiming debuts from the next one.
  const { startYear, currentYear } = dynasty.state
  const { book, write } = useBook(state.games.length > 0 ? currentYear + 1 : currentYear)
  const bronze = useMemo(() => statues(book), [book])
  const [moments, setMoments] = useState<SquadMoment[]>([])

  // The Blues cop the fortnight too: their OUT/SUSPENDED men are re-seated off the drawn sheet
  // BEFORE anything downstream sees it — the scouting report, the matchup read, the engine's
  // lineup, and the live team panel all field the same re-seated side.
  const blues = useMemo(
    () => fillBluesVacancies(dynasty.blues(state.opponentId), state.playerConditions),
    [dynasty, state.opponentId, state.playerConditions],
  )

  // The Fortnight — the club round's stories, rendered from the persisted wire. The Blues-out
  // stories name the exact man the re-seated sheet promotes, so the news and the field agree.
  const wireLines = useMemo(() => {
    if (!state.newsWire) return []
    const replacements = new Map(blues.changes.map((c) => [c.outId, c.inName]))
    return renderNewsWire(state.newsWire, conditionSeed(state.rootSeed, state.newsWire.forGame), replacements)
  }, [state.newsWire, state.rootSeed, blues])

  // A mate's ?g= link jumps straight into the Gauntlet (browsing costs nothing — it's ephemeral).
  // Everyone else comes in through the front gate, which knows what they were up to.
  const [gauntlet, setGauntlet] = useState<DailyChallenge | null>(() =>
    gauntletFromParam(new URLSearchParams(window.location.search).get('g')),
  )
  const [duel, setDuel] = useState<Duel>(() => duelFromParams(new URLSearchParams(window.location.search)))
  const [myGo, setMyGo] = useState<Turn | null>(null)
  const [phase, setPhase] = useState<Phase>(() =>
    gauntlet ? 'gauntlet-select' : 'title',
  )

  // Every screen starts at its top. Without this, kicking off from the bottom of the build-up left
  // you looking at the footer while the match played out above.
  useLayoutEffect(() => {
    // Braces matter: newer browsers return a promise here, and React would treat it as a clean-up.
    window.scrollTo(0, 0)
  }, [phase])

  // The one match in play, whatever mode it belongs to, and how it ended up being coached.
  const [plan, setPlan] = useState<GamePlan>(loadPlan)
  const [match, setMatch] = useState<{ setup: MatchSetup; seed: number } | null>(null)
  const [coachLog, setCoachLog] = useState<CoachLog | null>(null)
  // The opening plan is frozen into the fixture at kick-off; changes after that are live calls.
  const [fixture, setFixture] = useState<Fixture | null>(null)
  const preview = useCallback((setup: MatchSetup, seed: number): MatchResult => {
    setMatch({ setup, seed })
    setCoachLog(null)
    return simulateMatch(setup, seed)
  }, [])
  const choosePlan = useCallback((next: GamePlan) => {
    setPlan(next)
    savePlan(next)
  }, [])
  /** Name the side for a match: into the build-up, or straight out of the tunnel. */
  const runOut = useCallback(
    (setup: MatchSetup, seed: number, buildUp: Phase, live: Phase, straight?: boolean): MatchResult => {
      if (straight) setFixture({ setup, seed, plan })
      setPhase(straight ? live : buildUp)
      return preview(setup, seed)
    },
    [preview, plan],
  )
  const kickOff = (live: Phase) => {
    if (!match) return
    setFixture({ ...match, plan })
    setPhase(live)
  }
  const played = useMemo(() => (coachLog && fixture ? playFixture(fixture, coachLog.calls) : null), [coachLog, fixture])
  // Once more with the tries, then what might have been.
  const doors =
    played && coachLog && fixture ? (
      <>
        <Highlights result={played} venue={fixture.setup.series?.venue} wet={fixture.setup.wet} />
        <SlidingDoors fixture={fixture} log={coachLog} />
      </>
    ) : null
  const preGame = match ? { plan, onPlan: choosePlan, scouting: scoutingLine(match.setup), wet: match.setup.wet } : null

  const [gauntletResult, setGauntletResult] = useState<MatchResult | null>(null)

  // Leaving the Gauntlet drops the ?g= param so a reload lands on the player's own game.
  const exitGauntlet = useCallback(() => {
    window.history.replaceState(null, '', window.location.pathname)
    setGauntletResult(null)
    setPhase('title')
  }, [])

  /** You go first in a match nobody has seen: a brand new duel, or the next leg of one. */
  const setTheMark = useCallback((seed: number, against: Duel) => {
    window.history.replaceState(null, '', window.location.pathname + duelQuery(seed, against))
    setGauntlet(challengeFromSeed(seed, 'gauntlet'))
    setDuel(against)
    setGauntletResult(null)
    setPhase('gauntlet-select')
  }, [])

  // Lock in a Gauntlet side — the same boundary composition as the Daily, nothing persisted.
  const handleGauntletKickOff = useCallback(
    (team: SelectedTeam, straight?: boolean) => {
      if (!gauntlet) return
      const { twist, opponent, venue, seed } = gauntlet
      const form: Record<string, number> = {}
      if (twist.nswFormDelta) for (const p of Object.values(opponent.lineup)) form[p.id] = twist.nswFormDelta
      if (twist.qldFormDelta) for (const p of Object.values(team.lineup)) form[p.id] = twist.qldFormDelta
      const setup: MatchSetup = {
        qld: team,
        nsw: nswTeamFrom(opponent),
        series: { gameNumber: 1, seriesScore: { qld: 0, nsw: 0 }, venue, stakes: 'OPENER', oneOff: true },
        form,
        wet: isWet(seed, venue.id),
      }
      setGauntletResult(runOut(setup, seed, 'gauntlet-pregame', 'gauntlet-live', straight))
    },
    [gauntlet, runOut],
  )
  // ---- This Day in Origin — authored, pinned, retryable scenarios. Nothing drawn, everything
  // authored; retries replay the IDENTICAL match, so the only variable is the picked 19. ----
  const scenarios = useScenarios()
  const [activeScenario, setActiveScenario] = useState<ScenarioDef | null>(null)
  const [scenarioResult, setScenarioResult] = useState<MatchResult | null>(null)
  const [scenarioTeam, setScenarioTeam] = useState<SelectedTeam | null>(null)
  const [scenarioOutcome, setScenarioOutcome] = useState<{ passed: boolean; detail?: string } | null>(null)
  // Guards against folding the same completed run into the ledger twice (mirror of recordedGameRef);
  // reset at every kickoff so a retry records again.
  const recordedScenarioRef = useRef(false)

  const openScenario = useCallback((def: ScenarioDef) => {
    setActiveScenario(def)
    setScenarioResult(null)
    setScenarioTeam(null)
    setScenarioOutcome(null)
    setPhase('scenario-select')
  }, [])

  const exitScenario = useCallback(() => {
    setActiveScenario(null)
    setScenarioResult(null)
    setScenarioTeam(null)
    setScenarioOutcome(null)
    setPhase('scenarios')
  }, [])

  const [lockedTeam, setLockedTeam] = useState<SelectedTeam | null>(null)
  const [result, setResult] = useState<MatchResult | null>(null)
  const [playingGame, setPlayingGame] = useState<1 | 2 | 3>(state.currentGame)
  // Everyone who has won a man of the match this series. Read off the saved games, so a reload keeps them.
  const potms = useMemo(() => state.games.flatMap((g) => g.playerOfMatch ?? []), [state.games])
  // Pre-match addresses already shown this series — fed back so a Gus speech never repeats.
  const usedSpeechTitles = useMemo(() => state.games.flatMap((g) => g.speechTitle ?? []), [state.games])
  // Guards against folding the same game into the series twice (e.g. the auto-advance + the button).
  const recordedGameRef = useRef<number | null>(null)

  // ---- The Daily Origin — a one-shot, date-seeded match alongside the series. ----
  // The key is read per render, so a session left open overnight rolls to the new day's challenge.
  const todayKey = dailyKey(new Date())
  const daily = useDaily(todayKey)
  const [dailyResult, setDailyResult] = useState<MatchResult | null>(null)
  // Guards against folding the same daily into the ledger twice (mirror of recordedGameRef).
  const recordedDailyRef = useRef<string | null>(null)

  // ---- Feats — judged at the App boundary the moment each result exists. ----
  const feats = useFeats(todayKey)
  // What THIS run has just earned: shown as toasts on the result screen and, for first earns,
  // bragged on the share card. Cleared at the next kickoff; a reload clears it too (the cabinet
  // remembers forever; the toast is a moment).
  const [recentMints, setRecentMints] = useState<FeatMint[]>([])
  // This run's "so close" lines — shown under the toasts, best-ever fold lives in the feats ledger.
  const [recentNearMisses, setRecentNearMisses] = useState<NearMiss[]>([])

  // ---- The Back Page — the media reacts to the coach's calls (series games only; the Daily is
  // arcade, the papers don't cover it). Derived at lock-in, settled at full time. ----
  const coach = useCoach()
  const [stories, setStories] = useState<Storyline[]>([])
  const [prePage, setPrePage] = useState<BackPage | null>(null)
  const [postPage, setPostPage] = useState<BackPage | null>(null)
  const [presser, setPresser] = useState<PressExchange[]>([])

  // The men the media put under fire this series (recalls, kept faith, blooded rookies, gambles) —
  // Faith Rewarded pays off when one of them takes the Player of the Series medal.
  const [underFireIds, setUnderFireIds] = useState<string[]>([])

  // Judge the series feats against a COMPLETED state. The reducers are pure, so callers compute the
  // post-fold state themselves — no effect, no double-judgement (one-shot feats no-op anyway).
  // The coach-chase feats read the siege AS IT STOOD (pressureNow, before the result cools it).
  const judgeCompletedSeries = useCallback(
    (completed: SeriesState, mvpId: string | null) => {
      if (completed.status !== 'complete' || !completed.seriesWinner) return
      write((b) => settleSeries(b, completed.rootSeed, completed.seriesWinner === 'QLD'))
      const { mints, misses } = feats.judge(
        {
          kind: 'series',
          completed,
          career: loadCareer(),
          coachPressure: coach.pressureNow(),
          mvpId,
          underFireIds,
          nswNames: Object.values(dynasty.blues(completed.opponentId).lineup).map((p) => p.name),
        },
        todayKey,
      )
      if (mints.length > 0) setRecentMints((prev) => [...prev, ...mints])
      if (misses.length > 0) setRecentNearMisses((prev) => [...prev, ...misses])
      coach.seriesHeat(completed)
    },
    [feats, todayKey, coach, underFireIds, dynasty, write],
  )

  // Lock in the picked XVII and simulate this game — series context drives venue/stakes commentary.
  const handleKickOff = useCallback(
    (team: SelectedTeam, straight?: boolean) => {
      const game = state.currentGame
      // Convert each player's persisted condition into the engine's form + re-injury maps.
      const form: Record<string, number> = {}
      const reinjury: Record<string, number> = {}
      for (const [id, cond] of Object.entries(state.playerConditions)) {
        const delta = conditionFormDelta(cond)
        if (delta !== 0) form[id] = delta
        const mult = reinjuryMult(cond)
        if (mult !== 1) reinjury[id] = mult
      }
      const nsw = nswTeamFrom(blues.sheet)
      // Difficulty dial: a uniform effective-attr nudge to the drawn Blues side, folded into the form
      // map (pure arithmetic, no rng — never perturbs the seeded play stream). Origin = 0 = unchanged.
      const diffDelta = nswDifficultyDelta(state.difficulty)
      if (diffDelta !== 0) {
        for (const p of Object.values(nsw.lineup)) form[p.id] = (form[p.id] ?? 0) + diffDelta
      }
      const setup: MatchSetup = {
        qld: team,
        nsw,
        series: { ...currentContext, usedSpeechTitles },
        form,
        reinjury,
        wet: isWet(gameSeed(state.rootSeed, game), currentContext.venue.id),
        records: priorRecords(book, team, startYear),
      }
      setMoments(shedMoments(book, team, startYear))
      setLockedTeam(team)
      setPlayingGame(game)
      recordedGameRef.current = null
      setRecentMints([])
      setRecentNearMisses([])
      // The papers react to the team sheet the moment it drops — the boldest call gets the splash.
      const seed = gameSeed(state.rootSeed, game)
      const derived = deriveStorylines({
        team,
        squad: dynasty.roster,
        conditions: state.playerConditions,
        priorLineup: state.games.at(-1)?.qldLineup,
      })
      setStories(derived)
      const boldKinds = new Set(['recalled-outcast', 'kept-faith', 'blooded-rookie', 'gamble-doubtful'])
      setUnderFireIds((prev) => [
        ...new Set([...prev, ...derived.filter((s) => boldKinds.has(s.kind)).map((s) => s.playerId)]),
      ])
      setPrePage(preGameBackPage(derived[0], seed, coach.coach))
      setPostPage(null)
      setPresser([])
      setResult(runOut(setup, seed, 'pregame', 'live', straight))
    },
    [
      state.currentGame,
      state.rootSeed,
      state.difficulty,
      state.playerConditions,
      state.games,
      currentContext,
      usedSpeechTitles,
      dynasty,
      coach,
      blues.sheet,
      runOut,
      book,
      startYear,
    ],
  )

  // Fold the finished game into the series exactly once, then show the result.
  const handleMatchComplete = useCallback((result: MatchResult, log: CoachLog) => {
    setResult(result)
    setCoachLog(log)
    if (lockedTeam && recordedGameRef.current !== playingGame) {
      recordedGameRef.current = playingGame
      const played = {
        qldLineup: lineupIds(lockedTeam),
        qldKickerId: lockedTeam.kickerId,
        finalScore: result.finalScore,
        winner: result.winner,
        events: result.events,
        stats: result.stats,
        iconicMoment: result.iconicMoment,
        playerOfMatch: result.playerOfMatch,
        speechTitle: result.broadcast.preMatchSpeech.title,
      }
      recordResult(played)
      write((b) => writeGame(b, { seed: state.rootSeed, game: playingGame, year: currentYear, team: lockedTeam, result }))
      // Judge the single-match feats while the stats + the locked 19 are in hand, then — because
      // applyGameResult is pure — fold the game locally to see if this one ended the series.
      const { mints, misses } = feats.judge(
        { kind: 'match', result, team: lockedTeam, difficulty: state.difficulty ?? 'origin' },
        todayKey,
      )
      if (mints.length > 0) setRecentMints((prev) => [...prev, ...mints])
      if (misses.length > 0) setRecentNearMisses((prev) => [...prev, ...misses])
      // The morning-after verdict: the paper's position, settled by the result — and the hot seat
      // moves with it. Series heat (if this game ended it) lands inside judgeCompletedSeries.
      if (prePage) {
        const won = result.winner === 'QLD'
        const seed = gameSeed(state.rootSeed, playingGame)
        setPostPage(postGameBackPage(stories[0], prePage.stance, result, seed, coach.coach))
        setPresser(buildPressConference(result, pressureBand(coach.state.pressure), stories[0], seed, coach.coach))
        coach.gameHeat(prePage.stance, won)
      }
      const mvpCandidate = pickSeriesMvp([...potms, result.playerOfMatch])
      judgeCompletedSeries(applyGameResult(state, played), mvpCandidate.id)
    }
    setPhase('result')
  }, [lockedTeam, playingGame, recordResult, feats, state, todayKey, judgeCompletedSeries, prePage, stories, coach, potms, write, currentYear])

  // Lock in the daily XVII and simulate — the twist composes at this boundary exactly like the
  // difficulty dial (uniform form-map deltas + a venue), so the engine never learns "daily".
  const handleDailyKickOff = useCallback(
    (team: SelectedTeam, straight?: boolean) => {
      const { twist, opponent, venue, seed } = daily.challenge
      const form: Record<string, number> = {}
      if (twist.nswFormDelta) for (const p of Object.values(opponent.lineup)) form[p.id] = twist.nswFormDelta
      if (twist.qldFormDelta) for (const p of Object.values(team.lineup)) form[p.id] = twist.qldFormDelta
      const setup: MatchSetup = {
        qld: team,
        nsw: nswTeamFrom(opponent),
        series: { gameNumber: 1, seriesScore: { qld: 0, nsw: 0 }, venue, stakes: 'OPENER', oneOff: true },
        form,
        wet: isWet(seed, venue.id),
      }
      recordedDailyRef.current = null
      setRecentMints([])
      setRecentNearMisses([])
      setDailyResult(runOut(setup, seed, 'daily-pregame', 'daily-live', straight))
    },
    [daily.challenge, runOut],
  )

  // Fold the finished daily into the ledger exactly once — this is the moment the attempt is spent.
  const handleDailyComplete = useCallback((dailyResult: MatchResult, log: CoachLog) => {
    setDailyResult(dailyResult)
    setCoachLog(log)
    if (recordedDailyRef.current !== daily.challenge.dateKey) {
      recordedDailyRef.current = daily.challenge.dateKey
      const record = {
        dateKey: daily.challenge.dateKey,
        twistId: daily.challenge.twist.id,
        opponentId: daily.challenge.opponent.id,
        venueId: daily.challenge.venue.id,
        finalScore: dailyResult.finalScore,
        winner: dailyResult.winner,
      }
      daily.record(record)
      // Judge the daily feats against the ledger AS IT WILL BE once the record lands (the hook's
      // state update is async, so fold it locally for the judgement).
      const nextLedger = recordDaily(daily.ledger, record)
      const { mints, misses } = feats.judge(
        { kind: 'daily', record, summary: summariseDaily(nextLedger, todayKey), ledger: nextLedger },
        record.dateKey,
      )
      if (mints.length > 0) setRecentMints((prev) => [...prev, ...mints])
      if (misses.length > 0) setRecentNearMisses((prev) => [...prev, ...misses])
    }
    setPhase('daily-result')
  }, [daily, feats, todayKey])

  // Lock in a scenario side — the shared builder guarantees the played match IS the tested match.
  const handleScenarioKickOff = useCallback(
    (team: SelectedTeam, straight?: boolean) => {
      if (!activeScenario) return
      setScenarioTeam(team)
      setScenarioOutcome(null)
      recordedScenarioRef.current = false
      setRecentMints([])
      setRecentNearMisses([])
      setScenarioResult(runOut(buildScenarioSetup(activeScenario, team), activeScenario.seed, 'scenario-pregame', 'scenario-live', straight))
    },
    [activeScenario, runOut],
  )

  // Judge the win condition and fold the completed run into the conquest ledger exactly once.
  const handleScenarioComplete = useCallback((scenarioResult: MatchResult, log: CoachLog) => {
    setScenarioResult(scenarioResult)
    setCoachLog(log)
    if (activeScenario && scenarioTeam && !recordedScenarioRef.current) {
      recordedScenarioRef.current = true
      const verdict = activeScenario.winCondition(scenarioResult, scenarioTeam)
      const passed = verdict !== false
      const detail = typeof verdict === 'string' ? verdict : undefined
      setScenarioOutcome({ passed, detail })
      // Judge the scenario feats against the ledger AS IT WILL BE once the run lands (the hook's
      // ref makes the fold synchronous — the handleDailyComplete pattern).
      const nextLedger = scenarios.record(activeScenario.id, passed, todayKey, detail)
      const { mints, misses } = feats.judge(
        { kind: 'scenario', scenarioId: activeScenario.id, passed, ledger: nextLedger },
        todayKey,
      )
      if (mints.length > 0) setRecentMints((prev) => [...prev, ...mints])
      if (misses.length > 0) setRecentNearMisses((prev) => [...prev, ...misses])
    }
    setPhase('scenario-result')
  }, [activeScenario, scenarioTeam, scenarios, feats, todayKey])

  // "Run it back" — the same pinned match, a different 19. The learnable-puzzle loop.
  const handleScenarioRetry = useCallback(() => {
    setScenarioResult(null)
    setScenarioTeam(null)
    setScenarioOutcome(null)
    setPhase('scenario-select')
  }, [])

  // Skipping the dead rubber concludes the series — judge the concluded state it will become.
  const handleSkipDeadRubber = useCallback(() => {
    judgeCompletedSeries(concludeSeries(state), potms.length > 0 ? pickSeriesMvp(potms).id : null)
    skipDeadRubber()
  }, [state, skipDeadRubber, judgeCompletedSeries, potms])

  // ---- The off-season: the completed year hardens into the dynasty, then the next campaign opens. ----
  const [offseasonReport, setOffseasonReport] = useState<OffseasonReport | null>(null)
  const [boardOutcome, setBoardOutcome] = useState<BoardOutcome | null>(null)

  // Set once this series is in the books. The off-season saves the new year straight away, so a reload
  // on that screen comes back here: the only way forward is the next campaign.
  const closedYear = dynasty.state.years.find((y) => y.seriesRootSeed === state.rootSeed)?.year

  const handleRunOffseason = useCallback(() => {
    const report = dynasty.runOffseasonFor(state)
    if (report) {
      // The board meets once the season is in the books — it may end the coaching era right here.
      setBoardOutcome(coach.review(state, report.endedYear))
      setOffseasonReport(report)
      write((b) => retireMen(b, report.retirements.map((r) => r.id), report.endedYear))
      setPhase('offseason')
    }
  }, [dynasty, state, coach, write])

  const handleBeginYear = useCallback(() => {
    // Archive the finished series (labelled with the year it WAS) and open the new year's campaign
    // with the freshly-aged roster, everyone starting level, on the year's deterministic seed.
    const seriesMvp = state.status === 'complete' && potms.length > 0 ? pickSeriesMvp(potms) : null
    // The career remembers ONE play per series: the shield-deciding game's crowned moment.
    const decider = decidingGame(state.games)
    const remembered = state.games.find((g) => g.gameNumber === decider)?.iconicMoment
    newSeries(seriesMvp, {
      rootSeed: dynasty.nextSeriesSeed(),
      roster: dynasty.roster,
      neutralStart: true,
      year: offseasonReport?.endedYear ?? closedYear,
      iconicMoment:
        remembered && decider !== null
          ? {
              playerId: remembered.playerId,
              playerName: remembered.playerName,
              side: remembered.side,
              gameNumber: decider,
              minute: remembered.minute,
              kind: remembered.kind,
              line: remembered.line,
            }
          : undefined,
    })
    setOffseasonReport(null)
    setBoardOutcome(null)
    setLockedTeam(null)
    setResult(null)
    setUnderFireIds([])
    recordedGameRef.current = null
    setPhase('select')
  }, [newSeries, state.status, state.games, potms, dynasty, offseasonReport, closedYear])

  // The prior game's XVII pre-fills the next selection (survives a reload via the saved series).
  const prior = state.games.at(-1)

  // The grudge callback: the most recent archived nemesis returning in this series' drawn Blues
  // sheet. Recomputed when the opponent (new series) or the career (a fresh archive) changes.
  const grudgeLine = useMemo(() => {
    void careerSummary // re-read the ledger when a series is archived
    return returningNemesis(loadCareer(), Object.values(dynasty.blues(state.opponentId).lineup))?.line ?? null
  }, [state.opponentId, careerSummary, dynasty])

  // The 8-in-a-row read: every archived season plus the live one once it's decided. Only outright
  // wins fill a square — the streak the hub shows is exactly the one the long-arc feats judge.
  const streak = useMemo(() => {
    void careerSummary // re-read the ledger when a series is archived
    const seasons: StreakFacts[] = [...loadCareer().entries]
    if (state.status === 'complete' && state.seriesWinner) seasons.push(state)
    return shieldStreak(seasons)
  }, [careerSummary, state])

  // The ground's always there, behind the paperwork too. The title and the match say what they need of it themselves.
  const oneOff = phase.startsWith('gauntlet') ? gauntlet : phase.startsWith('daily') ? daily.challenge : null
  const venue = phase.startsWith('scenario-') && activeScenario ? scenarioChallenge(activeScenario).venue : (oneOff?.venue ?? currentContext.venue)
  const wet = oneOff ? isWet(oneOff.seed, venue.id) : !phase.startsWith('scenario') && isWet(gameSeed(state.rootSeed, state.currentGame), venue.id)
  const lifting = phase === 'hub' && state.status === 'complete' && state.seriesWinner
  useStage(venue, wet, phase === 'title' || phase.endsWith('live') || phase.endsWith('select') ? null : lifting ? { mode: 'shield', winner: lifting } : LAP)

  if (phase === 'offseason' && offseasonReport) {
    return <OffseasonScreen report={offseasonReport} board={boardOutcome} book={book} onContinue={handleBeginYear} />
  }

  if (phase === 'gauntlet-select' && gauntlet) {
    return (
      <DailySelectionScreen
        challenge={gauntlet}
        wet={isWet(gauntlet.seed, gauntlet.venue.id)}
        key={gauntlet.seed}
        summary={daily.summary}
        mode="gauntlet"
        duel={duel}
        played={goAt(gauntlet.seed)}
        onKickOff={handleGauntletKickOff}
        onBack={exitGauntlet}
      />
    )
  }

  if (phase === 'gauntlet-pregame' && gauntlet && gauntletResult && preGame) {
    return (
      <PreGameScreen
        result={gauntletResult}
        gameLabel="Best of three"
        venueName={gauntlet.venue.stadium}
        stakesLabel={`⚡ ${gauntlet.twist.label}${duel.theirs ? ` · ${duel.rival ?? 'your mate'} finished ${duel.theirs.score.qld}–${duel.theirs.score.nsw}` : ''}`}
        {...preGame}
        onKickOff={() => kickOff('gauntlet-live')}
      />
    )
  }

  if (phase === 'gauntlet-live' && gauntlet && fixture) {
    return (
      <LiveMatchScreen
        key={`gauntlet-${gauntlet.seed}`}
        fixture={fixture}
        gameLabel="Best of three"
        venueName={gauntlet.venue.stadium}
        stakesLabel={`⚡ ${gauntlet.twist.label}`}
        onComplete={(final, log) => {
          setGauntletResult(final)
          setCoachLog(log)
          setMyGo(firstGo(gauntlet.seed, { score: final.finalScore, reads: readCount(final.events, log.calls) }))
          setPhase('gauntlet-result')
        }}
      />
    )
  }

  if (phase === 'gauntlet-result' && gauntlet && gauntletResult && myGo) {
    return (
      <GauntletResultScreen
        result={gauntletResult}
        doors={doors}
        challenge={gauntlet}
        duel={duel}
        mine={myGo}
        onNextLeg={(legs) => setTheMark(nextLegSeed(gauntlet.seed), { rival: duel.rival, legs })}
        onContinue={exitGauntlet}
      />
    )
  }

  if (phase === 'scenario-select' && activeScenario) {
    return (
      <DailySelectionScreen
        challenge={scenarioChallenge(activeScenario)}
        summary={daily.summary}
        mode="scenario"
        winLine={activeScenario.winLabel}
        onKickOff={handleScenarioKickOff}
        onBack={exitScenario}
      />
    )
  }

  if (phase === 'scenario-pregame' && activeScenario && scenarioResult && preGame) {
    return (
      <PreGameScreen
        result={scenarioResult}
        gameLabel="This Day in Origin"
        venueName={scenarioChallenge(activeScenario).venue.stadium}
        stakesLabel={`🎯 ${activeScenario.winLabel}`}
        {...preGame}
        onKickOff={() => kickOff('scenario-live')}
      />
    )
  }

  if (phase === 'scenario-live' && activeScenario && fixture) {
    return (
      <LiveMatchScreen
        key={`scenario-${activeScenario.id}-${scenarios.ledger.entries[activeScenario.id]?.attempts ?? 0}`}
        fixture={fixture}
        gameLabel="This Day in Origin"
        venueName={scenarioChallenge(activeScenario).venue.stadium}
        stakesLabel={`🎯 ${activeScenario.winLabel}`}
        onComplete={handleScenarioComplete}
      />
    )
  }

  if (phase === 'scenario-result' && activeScenario && scenarioResult && scenarioOutcome) {
    return (
      <ScenarioResultScreen
        result={scenarioResult}
        doors={doors}
        def={activeScenario}
        passed={scenarioOutcome.passed}
        detail={scenarioOutcome.detail}
        attempts={scenarios.ledger.entries[activeScenario.id]?.attempts ?? 1}
        featMints={recentMints}
        nearMisses={recentNearMisses}
        onRunBack={handleScenarioRetry}
        onContinue={exitScenario}
      />
    )
  }

  if (phase === 'daily-select') {
    return (
      <DailySelectionScreen
        challenge={daily.challenge}
        wet={isWet(daily.challenge.seed, daily.challenge.venue.id)}
        summary={daily.summary}
        onKickOff={handleDailyKickOff}
        onBack={() => setPhase('hub')}
      />
    )
  }

  if (phase === 'daily-pregame' && dailyResult && preGame) {
    return (
      <PreGameScreen
        result={dailyResult}
        gameLabel="The Daily Origin"
        venueName={daily.challenge.venue.stadium}
        stakesLabel={`⚡ ${daily.challenge.twist.label} · one attempt`}
        {...preGame}
        onKickOff={() => kickOff('daily-live')}
      />
    )
  }

  if (phase === 'daily-live' && fixture) {
    return (
      <LiveMatchScreen
        key={daily.challenge.dateKey}
        fixture={fixture}
        gameLabel="The Daily Origin"
        venueName={daily.challenge.venue.stadium}
        stakesLabel={`⚡ ${daily.challenge.twist.label}`}
        onComplete={handleDailyComplete}
      />
    )
  }

  if (phase === 'daily-result' && dailyResult && daily.todayRecord) {
    return (
      <DailyResultScreen
        result={dailyResult}
        doors={doors}
        record={daily.todayRecord}
        summary={daily.summary}
        featMints={recentMints}
        nearMisses={recentNearMisses}
        onContinue={() => setPhase('hub')}
      />
    )
  }

  if (phase === 'title') {
    const year = dynasty.state.currentYear
    const fresh = state.games.length === 0 && state.status === 'in-progress'
    const { qld, nsw } = state.seriesScore
    const standing = qld === nsw ? `Level at ${qld}-all` : qld > nsw ? `Queensland lead ${qld}–${nsw}` : `New South Wales lead ${nsw}–${qld}`
    return (
      <TitleScreen
        bronze={bronze}
        main={
          closedYear !== undefined
            ? { label: `Start the ${year} series`, detail: 'The off-season is done', onClick: handleBeginYear }
            : state.status === 'complete'
            ? { label: `The ${year} series is done`, detail: 'See the wrap and start the off-season', onClick: () => setPhase('hub') }
            : fresh
              ? { label: `Start the ${year} series`, detail: `${originLabel(1)} at ${currentContext.venue.stadium}`, onClick: () => setPhase('select') }
              : {
                  label: `Back to the ${year} series`,
                  detail: `${standing}. ${originLabel(currentContext.gameNumber)} at ${currentContext.venue.stadium}`,
                  onClick: () => setPhase('hub'),
                }
        }
        items={[
          {
            label: 'Daily Origin',
            detail: daily.todayRecord ? 'Played. Back tomorrow' : 'One match, one attempt',
            onClick: () => setPhase(daily.todayRecord ? 'hub' : 'daily-select'),
          },
          {
            label: 'Challenge a mate',
            detail: 'Best of three, by text message',
            onClick: () => setTheMark(Math.floor(Math.random() * 2 ** 32), NEW_DUEL),
          },
          { label: 'This Day in Origin', detail: 'Ten nights to win your way', onClick: () => setPhase('scenarios') },
          ...(fresh ? [{ label: 'The clubhouse', detail: 'Records, feats and the coach’s job', onClick: () => setPhase('hub') }] : []),
        ]}
      />
    )
  }

  if (phase === 'scenarios') {
    return (
      <div className="app-shell hub-screen">
        <button type="button" className="btn-ghost hub-menu" onClick={() => setPhase('title')}>
          Menu
        </button>
        <Wordmark sub="This Day in Origin" />
        <ScenarioBrowser ledger={scenarios.ledger} onPlay={openScenario} />
      </div>
    )
  }

  if (phase === 'select') {
    return (
      <SelectionScreen
        gameLabel={originLabel(state.currentGame)}
        venue={currentContext.venue}
        stakesLabel={STAKES_SHORT[currentContext.stakes]}
        seriesState={state}
        difficulty={state.difficulty ?? 'origin'}
        onSetDifficulty={setDifficulty}
        initialLineup={prior?.qldLineup}
        initialKickerId={prior?.qldKickerId}
        onKickOff={handleKickOff}
        onPlayDaily={daily.todayRecord ? undefined : () => setPhase('daily-select')}
        onMenu={() => setPhase('title')}
        squad={dynasty.roster}
        grudgeLine={grudgeLine}
        opponent={blues.sheet}
        wet={isWet(gameSeed(state.rootSeed, state.currentGame), currentContext.venue.id)}
        book={book}
      />
    )
  }

  if (phase === 'pregame' && result && preGame) {
    return (
      <PreGameScreen
        result={result}
        gameLabel={originLabel(playingGame)}
        venueName={currentContext.venue.stadium}
        stakesLabel={STAKES_SHORT[currentContext.stakes]}
        backPage={prePage}
        moments={moments}
        {...preGame}
        onKickOff={() => kickOff('live')}
      />
    )
  }

  if (phase === 'live' && fixture) {
    return (
      <LiveMatchScreen
        key={playingGame}
        fixture={fixture}
        gameLabel={originLabel(playingGame)}
        venueName={currentContext.venue.stadium}
        stakesLabel={STAKES_SHORT[currentContext.stakes]}
        onComplete={handleMatchComplete}
      />
    )
  }

  if (phase === 'result' && result) {
    return (
      <ResultScreen
        result={result}
        doors={doors}
        gameLabel={originLabel(playingGame)}
        seriesState={state}
        featMints={recentMints}
        nearMisses={recentNearMisses}
        backPage={postPage}
        pressConference={presser}
        coachSurname={coach.coach.surname}
        onContinue={() => setPhase('hub')}
      />
    )
  }

  return (
    <SeriesHubScreen
      state={state}
      currentContext={currentContext}
      careerSummary={careerSummary}
      seriesMvp={state.status === 'complete' && potms.length > 0 ? pickSeriesMvp(potms) : null}
      onMenu={() => setPhase('title')}
      onPick={() => setPhase('select')}
      onSkipDeadRubber={handleSkipDeadRubber}
      onRunOffseason={closedYear === undefined ? handleRunOffseason : handleBeginYear}
      seasonClosed={closedYear !== undefined}
      dynasty={dynasty.state}
      book={book}
      roster={dynasty.roster}
      daily={daily}
      onPlayDaily={() => setPhase('daily-select')}
      featsLedger={feats.ledger}
      scenarioLedger={scenarios.ledger}
      onPlayScenario={openScenario}
      newFeatNames={recentMints.filter((m) => m.isFirst).map((m) => m.def.name)}
      coachPressure={coach.state.pressure}
      coachName={coach.coach.name}
      coachEras={coach.state.eras}
      currentEraShields={coach.state.eraShields}
      grudgeLine={grudgeLine}
      wireLines={wireLines}
      streak={streak}
      eraLine={
        state.status === 'complete'
          ? eraCardLine(
              dynasty.state.years,
              state.seriesWinner === 'QLD',
              dynasty.state.currentYear - dynasty.state.startYear + 1,
              state.seriesWinner === 'QLD' && state.seriesScore.qld === state.seriesScore.nsw,
            )
          : null
      }
    />
  )
}

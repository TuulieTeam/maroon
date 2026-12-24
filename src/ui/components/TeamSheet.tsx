import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { Channel, Player, Position } from '../../data/types'
import { BENCH_POSITIONS, MATCHDAY_POSITIONS, POSITION_META, POSITION_ORDER, STARTING_POSITIONS } from '../../data/positions'
import { playerOverall } from '../../data/rating'
import type { BluesTeamSheet } from '../../data/bluesVariants'
import { matchupRead } from '../../engine'
import type { EdgeMatchup, SelectedTeam, Venue } from '../../engine'
import type { Book } from '../../legends'
import { useGround, useStage } from '../ground/useGround'
import type { Sheet } from '../ground/world'
import { useSquadSelection } from '../hooks/useSquadSelection'
import type { Lineup } from '../hooks/useSquadSelection'
import { Icon } from './Icon'
import { knownAs, spotName } from '../squad'
import { ManList } from './ManList'
import type { Conditions } from './ManList'
import { MatchupPanel } from './MatchupPanel'
import { OppositionPanel } from './OppositionPanel'
import '../screens/LiveMatchScreen.css'
import './TeamSheet.css'

interface TeamSheetProps {
  title: string
  /** Where, and what's riding on it. */
  place: string
  venue: Venue
  wet: boolean
  /** What the coach needs to know before the first name goes down. */
  opening: string
  /** The name of the box's first tab, and what's in it. */
  tonight: string
  brief: ReactNode
  /** How hard it is, while that can still be changed. */
  setting?: string
  squad: Player[]
  opponent: BluesTeamSheet
  grudgeLine?: string | null
  conditions?: Conditions
  formDeltas?: ReadonlyMap<string, number>
  ruledOutIds: ReadonlySet<string>
  book?: Book
  initialLineup?: Lineup
  initialKickerId?: string | null
  lockLabel: string
  backLabel: string
  onBack: () => void
  /** `straight` skips the build-up. */
  onKickOff: (team: SelectedTeam, straight?: boolean) => void
}

type Tab = 'tonight' | 'blues' | 'squad'
type Open = { at: 'spot'; position: Position } | { at: 'boot' } | { at: 'box'; tab: Tab }

const EDGE: Record<Channel, string> = { LEFT: 'Left edge', MIDDLE: 'Middle', RIGHT: 'Right edge' }
const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0')

/** -1 if they'll come for you there, 1 if you've got them covered both ways. */
function shape(edge: EdgeMatchup): number {
  const both = [edge.attack?.verdict, edge.defence?.verdict]
  if (both.includes('at-risk')) return -1
  return both.every((v) => v === 'advantage') ? 1 : 0
}

/**
 * Naming the side. There's a jersey on the grass for each man, one to twenty-one; tap it, tap a name,
 * and he runs on and puts it on. The spots are ordinary buttons in an ordinary grid, and the ground
 * stands the men wherever they land, so it fits any window and works with no ground at all.
 */
export function TeamSheet(props: TeamSheetProps) {
  const { title, place, venue, wet, opening, tonight, brief, setting, squad, opponent, grudgeLine, conditions, formDeltas, ruledOutIds, book, lockLabel, backLabel, onBack, onKickOff } = props
  const selection = useSquadSelection({ initialLineup: props.initialLineup, initialKickerId: props.initialKickerId, ruledOutIds, formDeltas, squad })
  const { lineup, kickerId, playerById, validation } = selection
  const [open, setOpen] = useState<Open | null>(null)
  const [tab, setTab] = useState<Tab>('tonight')
  /** The last thing that happened, till the next thing does. */
  const [news, setNews] = useState<string | null>(null)
  /** Nothing's been touched yet, so the news comes first, even with last game's side already standing there. */
  const [fresh, setFresh] = useState(true)
  const ground = useGround()
  const screenRef = useRef<HTMLElement>(null)
  const gridRef = useRef<HTMLDivElement>(null)
  const drawerRef = useRef<HTMLElement>(null)
  const boxRef = useRef<HTMLButtonElement>(null)
  const picking = open?.at === 'spot' ? open.position : null
  const named = POSITION_ORDER.filter((p) => lineup[p]).length

  const you = useMemo(() => {
    const men: Partial<Record<Position, Player>> = {}
    for (const p of POSITION_ORDER) {
      const man = lineup[p] && playerById.get(lineup[p])
      if (man) men[p] = man
    }
    return men
  }, [lineup, playerById])
  const edges = useMemo(() => matchupRead(you, opponent.lineup, formDeltas), [you, opponent, formDeltas])
  const rated = (spots: Position[]) => {
    const men = spots.flatMap((p) => you[p] ?? [])
    return men.length ? (men.reduce((n, p) => n + playerOverall(p), 0) / men.length).toFixed(1) : '–'
  }
  const wrong = (p: Position) => STARTING_POSITIONS.includes(p) && !!you[p] && !you[p].naturalPositions.includes(p)

  // ---- Where everything landed ----
  const [laid, setLaid] = useState<Pick<Sheet, 'spots' | 'top' | 'bottom' | 'man'> | null>(null)
  const [slide, setSlide] = useState<[number, number]>([0, 0])
  useEffect(() => {
    const grid = gridRef.current
    const screen = screenRef.current
    if (!grid || !screen) return
    const measure = () => {
      const spots = [...grid.querySelectorAll<HTMLElement>('.spot')]
      // Offsets, not rectangles: the grid may be part-way through sliding aside.
      const at = (el: HTMLElement) => ({ x: grid.offsetLeft + el.offsetLeft, y: grid.offsetTop + el.offsetTop, w: el.offsetWidth, h: el.offsetHeight })
      const boots = spots.map((s) => {
        const b = at(s)
        return [Math.round(b.x + b.w / 2), Math.round(b.y + b.h - (s.lastElementChild as HTMLElement).offsetHeight - 5)] as [number, number]
      })
      const ys = boots.map((b) => b[1])
      const next = { spots: boots, top: Math.min(...ys), bottom: Math.max(...ys), man: Math.round(Math.min(130, Math.max(22, spots[20].offsetHeight - 30))) }
      setLaid((was) => (JSON.stringify(was) === JSON.stringify(next) ? was : next))

      // Make room for the drawer: only as far as it takes to keep the jersey you're filling in view.
      const d = drawerRef.current
      let to: [number, number] = [0, 0]
      if (d) {
        const spot = grid.querySelector<HTMLElement>('.spot[aria-expanded="true"]')
        const b = spot && at(spot)
        if (d.offsetLeft > window.innerWidth * 0.25) {
          const room = d.offsetLeft - 8
          const right = grid.offsetLeft + grid.offsetWidth
          to = [grid.offsetWidth <= room ? Math.min(0, room - right) : b ? Math.min(0, room - b.x - b.w) : 0, 0]
        } else if (b) to = [0, Math.min(0, d.offsetTop - 10 - b.y - b.h)]
      }
      setSlide((was) => (was[0] === to[0] && was[1] === to[1] ? was : to))
    }
    const watch = new ResizeObserver(measure)
    watch.observe(grid)
    watch.observe(screen)
    if (drawerRef.current) watch.observe(drawerRef.current)
    return () => watch.disconnect()
  }, [open])

  const show: Sheet | null = laid && {
    mode: 'sheet',
    ...laid,
    who: POSITION_ORDER.map((p) => lineup[p] ?? ''),
    picking: picking ? POSITION_ORDER.indexOf(picking) : -1,
    kicker: validation.kickerChosen ? POSITION_ORDER.findIndex((p) => lineup[p] === kickerId) : -1,
    edges: edges.map(shape),
    slide,
  }
  useStage(venue, wet, show)

  // ---- Picking ----
  const spotButton = (p: Position) => gridRef.current?.querySelector<HTMLElement>(`[data-spot="${p}"]`)
  const goTo = useCallback((next: Open | null, back?: () => HTMLElement | null | undefined) => {
    setOpen(next)
    setFresh(false)
    if (next?.at === 'box') setTab(next.tab)
    window.requestAnimationFrame(() => (next ? drawerRef.current : back?.())?.focus({ preventScroll: true }))
  }, [])
  const close = useCallback(() => {
    const p = picking
    goTo(null, () => (p ? spotButton(p) : boxRef.current))
  }, [goTo, picking])

  const pick = (position: Position, id: string) => {
    const man = playerById.get(id)!
    const after: Lineup = { ...lineup }
    const from = POSITION_ORDER.find((p) => after[p] === id)
    const swapped = from && lineup[position]
    if (from) delete after[from]
    after[position] = id
    if (from && swapped) after[from] = swapped
    selection.assign(position, id)
    const odd = STARTING_POSITIONS.includes(position) && !man.naturalPositions.includes(position)
    setNews(swapped ? `${knownAs(man)} and ${knownAs(playerById.get(swapped)!)} swap jerseys.` : `${knownAs(man)} gets the ${POSITION_META[position].jersey}${odd ? ', out of position' : ''}.`)
    // One jersey after another till they're all gone, then somebody has to kick.
    const start = POSITION_ORDER.indexOf(position)
    const next = [...POSITION_ORDER.slice(start), ...POSITION_ORDER.slice(0, start)].find((p) => !after[p])
    const boot = kickerId !== null && MATCHDAY_POSITIONS.some((p) => after[p] === kickerId)
    if (!lineup[position] && next) goTo({ at: 'spot', position: next })
    else if (!next && !boot) goTo({ at: 'boot' })
    else goTo(null, () => spotButton(position))
  }
  const chooseKicker = (id: string) => {
    selection.setKickerId(id)
    setNews(`${knownAs(playerById.get(id)!)} has the boot.`)
    goTo(null, () => screenRef.current?.querySelector<HTMLElement>('.sheet-go'))
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
      if (e.key === 'Escape' && open) close()
      else if (e.key.toLowerCase() === 'b') {
        if (open?.at === 'box') close()
        else goTo({ at: 'box', tab })
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, tab, close, goTo])

  const strays = STARTING_POSITIONS.filter(wrong)
  const caption = () => {
    if (fresh) return opening
    if (validation.valid) {
      const odd = strays.length === 1 ? ` ${knownAs(you[strays[0]]!)} is out of position.` : strays.length ? ` ${strays.length} men out of position.` : ''
      return `That’s your side. Rated ${rated(STARTING_POSITIONS)} on the paddock, ${rated(BENCH_POSITIONS)} off the bench.${odd}`
    }
    if (validation.matchdayFilled && validation.reservesFilled) return 'Who’s kicking for goal?'
    return news ?? 'Tap a jersey.'
  }
  const here = picking && you[picking]
  const list = { squad, lineup, conditions, ruledOutIds, book, kickerId }

  return (
    <main ref={screenRef} className={`sheet-screen ${open ? 'sheet-open' : ''} ${ground ? '' : 'flat'}`}>
      <header className="sheet-top">
        <button type="button" className="hud-btn" onClick={onBack}>{backLabel}</button>
        <div className="sheet-title">
          <h1>{title}</h1>
          <p>{place}{wet && ' · Rain'}</p>
        </div>
        {setting && <button type="button" className="hud-btn sheet-setting" onClick={() => goTo({ at: 'box', tab: 'tonight' })}><small>Difficulty</small> {setting}</button>}
      </header>

      <div className="sheet-field" ref={gridRef} style={{ transform: `translate(${slide[0]}px, ${slide[1]}px)` }}>
        {edges.map((edge) => {
          const v = shape(edge)
          const done = edge.attack && edge.defence
          const watch = opponent.edgeThreats.find((t) => t.channel === edge.opponentChannel)?.dangerMen[0]
          return (
            <button key={edge.channel} type="button" className={`sheet-edge edge-${edge.channel.toLowerCase()} ${v < 0 ? 'risk' : v > 0 ? 'top' : ''}`} onClick={() => goTo({ at: 'box', tab: 'blues' })}>
              <span>{EDGE[edge.channel]}{v < 0 && <span className="sr-only">, at risk</span>}</span>
              {done ? <b><abbr title="Attack">Att</abbr> {signed(edge.attack!.diff)} <abbr title="Defence">Def</abbr> {signed(edge.defence!.diff)}</b> : watch && <b>Watch {watch.split(/\s+/).at(-1)}</b>}
            </button>
          )
        })}
        {POSITION_ORDER.map((p) => {
          const man = you[p]
          const { jersey, label } = POSITION_META[p]
          const kicks = !!man && man.id === kickerId
          return (
            <button
              key={p}
              type="button"
              data-spot={p}
              className={`spot spot-${p.toLowerCase()} ${man ? '' : 'empty'} ${wrong(p) ? 'wrong' : ''}`}
              aria-expanded={picking === p}
              aria-label={`${jersey}, ${label}: ${man ? `${man.name}${man.name.includes(knownAs(man)) ? '' : ` (${knownAs(man)})`}${kicks ? ', goal kicker' : ''}${wrong(p) ? ', out of position' : ''}` : 'nobody yet'}`}
              onClick={() => (picking === p ? close() : goTo({ at: 'spot', position: p }))}
            >
              {!ground && <b className="spot-number">{jersey}</b>}
              <span className={`spot-name ${man && knownAs(man).length > 9 ? 'long' : ''}`}>
                {kicks && <Icon name="ball" />}
                {wrong(p) && '! '}
                {man ? knownAs(man) : spotName(p)}
              </span>
            </button>
          )
        })}
      </div>

      <footer className="sheet-dock">
        <p className="sheet-caption" role="status">{caption()}</p>
        <div className="sheet-controls">
          <button ref={boxRef} type="button" className="hud-btn live-box" aria-expanded={open?.at === 'box'} onClick={() => (open?.at === 'box' ? close() : goTo({ at: 'box', tab }))}>Box</button>
          <button type="button" className="hud-btn sheet-straight" onClick={() => { const team = selection.readyTeam(); if (team) onKickOff(team, true) }}>Straight to kick-off</button>
          {validation.valid ? (
            <button type="button" className="btn-primary sheet-go" onClick={() => { const team = selection.buildTeam(); if (team) onKickOff(team) }}>{lockLabel}</button>
          ) : (
            <button type="button" className="btn-primary sheet-go" onClick={() => { selection.fillGaps(); setNews(null); goTo(null, () => screenRef.current?.querySelector<HTMLElement>('.sheet-go')) }}>
              {named === 0 ? 'PICK A SIDE FOR ME' : 'FILL THE GAPS'} · {named}/21
            </button>
          )}
        </div>
      </footer>

      {open && (
        <section ref={drawerRef} className="live-drawer sheet-drawer" tabIndex={-1} aria-label={picking ? `Number ${POSITION_META[picking].jersey}, ${POSITION_META[picking].label}` : open.at === 'boot' ? 'Goal kicker' : 'The coach’s box'}>
          {open.at === 'box' ? (
            <div className="drawer-tabs" role="group" aria-label="In the box">
              {([['tonight', tonight], ['blues', 'Blues'], ['squad', 'Squad']] as const).map(([key, label]) => (
                <button key={key} type="button" aria-pressed={tab === key} onClick={() => setTab(key)}>{label}</button>
              ))}
              <button type="button" className="drawer-close" aria-label="Close the box" onClick={close}><Icon name="close" /></button>
            </div>
          ) : (
            <div className="pick-head">
              {picking && <b>{POSITION_META[picking].jersey}</b>}
              <h2>{picking ? POSITION_META[picking].label : 'Who’s kicking for goal?'}</h2>
              <button type="button" className="drawer-close" aria-label="Close" onClick={close}><Icon name="close" /></button>
            </div>
          )}
          {/* A new jersey starts from the top of the list. */}
          <div className="drawer-body" key={picking ?? open.at}>
            {picking && (
              <>
                {here && (
                  <div className="pick-here">
                    <strong>{here.name}</strong>
                    {!picking.startsWith('RES') && here.id !== kickerId && (
                      <button type="button" className="btn-ghost" onClick={() => chooseKicker(here.id)}>Give him the boot · {here.goalKicking}</button>
                    )}
                    <button type="button" className="btn-ghost" onClick={() => { selection.assign(picking, null); setNews(`${knownAs(here)} is out of the side.`) }}>Leave him out</button>
                  </div>
                )}
                <ManList {...list} position={picking} onPick={(id) => pick(picking, id)} />
              </>
            )}
            {open.at === 'boot' && <ManList {...list} kicking onPick={chooseKicker} />}
            {open.at === 'box' && tab === 'tonight' && brief}
            {open.at === 'box' && tab === 'blues' && (
              <>
                <OppositionPanel opponentName={opponent.name} blurb={opponent.blurb} threats={opponent.edgeThreats} grudgeLine={grudgeLine} />
                <MatchupPanel you={you} opp={opponent.lineup} youForm={formDeltas} threats={opponent.edgeThreats} />
              </>
            )}
            {open.at === 'box' && tab === 'squad' && (
              <>
                <div className="pick-here">
                  <button type="button" className="btn-ghost" onClick={() => { selection.autoFill(); setNews(null) }}>Pick the best side</button>
                  <button type="button" className="btn-ghost" onClick={() => { selection.clear(); setNews('Clean sheet. Tap a jersey.') }}>Clear them all</button>
                </div>
                {validation.warnings.length > 0 && <p className="sheet-warnings">{validation.warnings.join('. ')}.</p>}
                <ManList {...list} />
              </>
            )}
          </div>
        </section>
      )}
    </main>
  )
}

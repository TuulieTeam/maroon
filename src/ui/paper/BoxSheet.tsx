import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { BenchSnapshot, GamePlan, MatchEvent } from '../../engine'
import { DEFENCE, FOCUS, STYLE, coverWord } from '../planWords'
import { lineText } from '../lineText'
import { Sheet } from './Sheet'

export type BoxTab = 'plan' | 'bench' | 'feed' | 'stats'
const TABS: Array<[BoxTab, string]> = [['plan', 'Plan'], ['bench', 'Bench'], ['feed', 'Earlier'], ['stats', 'Stats']]

interface BoxSheetProps {
  tab: BoxTab
  onTab: (tab: BoxTab) => void
  onClose: () => void
  plan: GamePlan
  onPlan: (plan: GamePlan) => void
  bench: BenchSnapshot
  /** What he wears and what he's called, by id. */
  who: (id: string, name: string) => { number: number | undefined; name: string }
  /** A sub that couldn't be made because the moment had passed. */
  lapsed: { off: string; on: string } | null
  onSub: (offId: string, onId: string) => void
  assistantRunsBench: boolean
  onAssistantBench: (auto: boolean) => void
  disabled: boolean
  events: MatchEvent[]
  /** Show your calls in the log. They're noise when the assistant is making them. */
  showCalls: boolean
  /** The switches, under the plan. */
  switches: ReactNode
  stats: ReactNode
}

/** Everything a coach would turn around and look up. */
export function BoxSheet(props: BoxSheetProps) {
  const { tab, onTab, onClose } = props
  const ref = useRef<HTMLElement>(null)
  useEffect(() => {
    ref.current?.focus({ preventScroll: true })
  }, [])
  return (
    <Sheet ref={ref} kind="box" label="The coach’s box">
      <div className="head">
        <h2>The box</h2>
        <button type="button" className="b alt" onClick={onClose}>Close</button>
      </div>
      <div className="tabs" role="group" aria-label="In the box">
        {TABS.map(([id, label]) => (
          <button key={id} type="button" className="b" aria-pressed={tab === id} onClick={() => onTab(id)}>{label}</button>
        ))}
      </div>
      {tab === 'plan' && <Plan {...props} />}
      {tab === 'bench' && <Bench {...props} />}
      {tab === 'feed' && <Feed {...props} />}
      {tab === 'stats' && props.stats}
    </Sheet>
  )
}

interface RowProps<T extends string> {
  label: string
  aside?: string
  options: ReadonlyArray<{ id: T; label: string }>
  value: T
  disabled: boolean
  onPick: (id: T) => void
  under?: (id: T) => string
}

function Row<T extends string>({ label, aside, options, value, disabled, onPick, under }: RowProps<T>) {
  return (
    <>
      <h3>{label} {aside && <span>{aside}</span>}</h3>
      <div className={`seg seg${options.length}`} role="group" aria-label={label}>
        {options.map((o) => (
          <button key={o.id} type="button" className="b" aria-pressed={value === o.id} disabled={disabled} onClick={() => onPick(o.id)}>
            {o.label}
            {under && <small>{under(o.id)}</small>}
          </button>
        ))}
      </div>
    </>
  )
}

function Plan({ plan, onPlan, bench, disabled, switches }: BoxSheetProps) {
  const { bluesCover } = bench
  return (
    <>
      <Row label="Attack" aside="and how the Blues are covering it" options={FOCUS} value={plan.focus} disabled={disabled}
        onPick={(focus) => onPlan({ ...plan, focus })} under={(id) => (id === 'BALANCED' ? 'all three' : coverWord(bluesCover[id]))} />
      <Row label="With the ball" options={STYLE} value={plan.style} disabled={disabled} onPick={(style) => onPlan({ ...plan, style })} />
      <p className="why">{STYLE.find((s) => s.id === plan.style)!.detail}</p>
      <Row label="Without it" options={DEFENCE} value={plan.defence} disabled={disabled} onPick={(defence) => onPlan({ ...plan, defence })} />
      <p className="why">{DEFENCE.find((d) => d.id === plan.defence)!.detail}</p>
      <p className="note">{bench.challengeLeft ? 'Captain’s challenge in hand.' : 'Captain’s challenge gone.'}</p>
      {switches}
    </>
  )
}

function Bench({ bench, who, lapsed, onSub, assistantRunsBench, onAssistantBench, disabled }: BoxSheetProps) {
  const [offId, setOffId] = useState<string | null>(null)
  const prompt = useRef<HTMLParagraphElement>(null)
  const off = bench.onField.find((m) => m.id === offId) ?? null
  const can = bench.interchangesLeft > 0 && !disabled
  const picking = off && can

  // The list swaps out under the button just pressed, so take the keyboard to the next instruction.
  const choose = (id: string | null) => {
    setOffId(id)
    prompt.current?.focus({ preventScroll: true })
  }
  const send = (onId: string) => {
    onSub(off!.id, onId)
    choose(null)
  }
  const left = bench.interchangesLeft
  return (
    <>
      <div className="seg seg2" role="group" aria-label="Who runs the bench">
        <button type="button" className="b" aria-pressed={assistantRunsBench} disabled={disabled} onClick={() => onAssistantBench(true)}>Assistant runs it</button>
        <button type="button" className="b" aria-pressed={!assistantRunsBench} disabled={disabled} onClick={() => onAssistantBench(false)}>I’ll run it</button>
      </div>
      {lapsed && <p className="note" role="status">{lapsed.on} never got on for {lapsed.off}. Things changed out there first.</p>}
      <p className="note" ref={prompt} tabIndex={-1}>
        {!can ? 'No interchanges left to make.'
          : off ? `${who(off.id, off.name).name} comes off. Who goes on?`
          : `${left} ${left === 1 ? 'interchange' : 'interchanges'} left. Pick the man coming off. The number is what’s left in his legs.`}
      </p>
      <ul className="men">
        {(picking ? bench.bench : bench.onField).map((m) => {
          const { number, name } = who(m.id, m.name)
          const energy = Math.round(m.energy)
          const out = 'usable' in m && !m.usable
          return (
            <li key={m.id}>
              <button type="button" className="b" disabled={!can || out} aria-label={`${m.name}, ${energy} in 100 left in him`} onClick={() => (picking ? send(m.id) : choose(m.id))}>
                <i>{number}</i>{name}<s>{energy}</s><u style={{ width: `${energy}%` }} />
              </button>
            </li>
          )
        })}
      </ul>
      {picking && <div className="row"><button type="button" className="b alt" onClick={() => choose(null)}>Leave him out there</button></div>}
    </>
  )
}

const LOUD = new Set<MatchEvent['type']>(['TRY', 'HALF_TIME', 'FULL_TIME', 'GOLDEN_POINT', 'RALLY', 'FIELD_GOAL', 'PENALTY_GOAL', 'CHALLENGE_WON', 'CHALLENGE_LOST', 'SIN_BIN', 'SEND_OFF'])

/** Everything that's been said, newest first. */
function Feed({ events, showCalls }: BoxSheetProps) {
  // A shot at goal speaks for itself, and so does a break nobody made a call on: the next line says how it went.
  const said = events.filter((e) => e.type !== 'DECISION' || (showCalls && e.decision?.kind !== 'STRIKE' && e.chosen !== 'PLAY_ON'))
  return (
    <ol className="feed">
      {said.map((e, i) => (
        // Name the speaker only when he changes, the way a broadcast does.
        <li key={e.seq} data-seq={e.seq} className={LOUD.has(e.type) ? 'loud' : undefined}>
          <b>{e.minute}</b>
          <span>{e.persona && e.persona !== said[i - 1]?.persona && <i>{e.persona}. </i>}{lineText(e)}</span>
        </li>
      )).reverse()}
    </ol>
  )
}

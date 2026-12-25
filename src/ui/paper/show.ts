import type { DefenceStyle, GamePlan, Side } from '../../engine'

/** Tonight's house: who's in, what it's doing outside, and which birds. */
export interface Night {
  blueCrowd: number
  wet: boolean
  gulls: boolean
}

/** The team sheet. The page lays the spots out, so they fit any window and any thumb; a man is stood under each. */
export interface Sheet {
  mode: 'sheet'
  /** Boots of each man, one to twenty-one, in pixels. */
  spots: Array<[x: number, y: number]>
  man: number
  /** Who's in each jersey. Empty if nobody is yet. */
  who: string[]
  picking: number
  kicker: number
  /** A sheet's been laid over some of it, so everything's moved along this far. */
  slide: [x: number, y: number]
}

/** What's printed behind the words, on every screen that isn't a match. */
export type Show =
  /** The front gate. `ibis` is which of the greats it's sitting on. */
  | { mode: 'gate'; bronze: number; ibis: number }
  /** Nobody here. The ground's having a night off too. */
  | { mode: 'empty' }
  | Sheet
  /** The plan, chalked out in front of the men who have to do it. `named` is whose night it is, by jersey. */
  | { mode: 'plan'; plan: GamePlan; theirs: DefenceStyle; named: Array<{ jersey: number; text: string }> }
  /** Full time. The best man out there is up on somebody's shoulders. */
  | { mode: 'after'; winner: Side | null; score: Record<Side, number>; star: { side: Side; jersey: number; text: string } }
  /** Between games: The Eight, and how many of them you've got. */
  | { mode: 'series'; held: number }
  | { mode: 'shield'; winner: Side }

/** The part of the window with nothing laid over it. */
export interface View {
  x: number
  y: number
  w: number
  h: number
}

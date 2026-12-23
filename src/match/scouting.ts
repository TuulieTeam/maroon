import type { Channel } from '../data/types'
import type { MatchSetup } from '../engine'
import { attackEdges } from '../engine'

const PLACE: Record<Channel, string> = { LEFT: 'left', MIDDLE: 'middle', RIGHT: 'right' }

const HABIT = {
  HOLD: 'They hold their line, so there’s no trick to it.',
  RUSH: 'They rush up in defence. Throw it wide and there’s grass out there; go one-out and you’ll wear it.',
  SLIDE: 'They slide and give up the middle. Safe hands will roll up the field on them; throw it around and you’re playing their game.',
}

/** Where you should go, and where they're coming, read off the same ratings the engine uses. */
export function scoutingLine(setup: MatchSetup): string {
  const yours = attackEdges(setup, 'QLD')
  const theirs = attackEdges(setup, 'NSW')
  const rank = (e: Record<Channel, number>) => (Object.keys(e) as Channel[]).sort((a, b) => e[b] - e[a])
  const [best, next] = rank(yours)
  const [danger] = rank(theirs)
  const attack =
    yours[best] - yours[next] < 1
      ? 'There’s no soft spot in their line, so keep them guessing.'
      : `Your best matchup is ${best === 'MIDDLE' ? 'up the middle' : `down your ${PLACE[best]} edge`}, and they’ll cover it if that’s all you do.`
  // Their left runs at your right, and the other way round.
  const target = danger === 'MIDDLE' ? 'middle' : danger === 'LEFT' ? 'right edge' : 'left edge'
  return `${attack} ${HABIT[setup.nsw.defence ?? 'HOLD']} They’ll come hardest at your ${target}.`
}

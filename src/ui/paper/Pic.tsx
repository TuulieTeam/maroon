import { wordPath } from './letters'

/** Cut from the same paper as everything else, so they sit with the type. */
const SHAPES = {
  play: 'M3 1l15 9-15 9z',
  pause: 'M2 1h6v18H2zM12 1h6v18h-6z',
  loud: 'M1 7h4l6-5v16l-6-5H1zM13 6l2-1q3 5 0 10l-2-1q2-4 0-8zM16.4 3.4l1.7-1.2q4 7.8 0 15.6l-1.7-1.2q3-6.6 0-13.2z',
  close: 'M4.2 1.4L10 7.3l6-5.8 2.6 2.7L12.7 10l5.9 5.9-2.7 2.7L10 12.8l-6 5.8-2.6-2.7L7.3 10 1.4 4z',
  next: 'M1 2l8 6.3V2l10 8-10 8v-6.3L1 18z',
  ball: 'M10 1q8 9 0 18-8-9 0-18z',
  more: 'M8 2h4v4H8zM8 8.4h4V18H8z',
  mute: 'M1 7h4l6-5v16l-6-5H1zM13 7.4l1.4-1.4L20 11.6 18.6 13zM18.6 6L20 7.4 14.4 13 13 11.6z',
}

export function Pic({ name }: { name: keyof typeof SHAPES }) {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true">
      <path d={SHAPES[name]} />
    </svg>
  )
}

/** A word or a number in the poster's own lettering. */
export function CutWord({ word }: { word: string }) {
  const { d, width } = wordPath(word)
  return (
    <svg viewBox={`0 0 ${width} 140`} aria-hidden="true">
      <path d={d} fillRule="evenodd" />
    </svg>
  )
}

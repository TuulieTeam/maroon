/** A small cut-paper picture of each thing you can call. m is maroon, u blue, y gold, k ink, g grass, d a dotted path. */
const bl = (x: number, y: number, r = -20) => `<path class="k" transform="translate(${x} ${y}) rotate(${r})" d="M-8 0Q0-9 8 0Q0 9-8 0Z"/>`
const mn = (x: number, y: number, c: string, a = 0) =>
  `<g class="${c}" transform="translate(${x} ${y}) rotate(${a})"><path d="M-8-15H8L4 2H-4Z"/><path d="M-4 1H-1L-3 12H-6ZM4 1H1L3 12H6Z"/><circle cy="-20" r="4"/></g>`
const gp = (x: number, y: number, s = 1) => `<path class="k" transform="translate(${x} ${y}) scale(${s})" d="M-12-34h4v18h16v-18h4v34H8v-12H-8V0h-4z"/>`
export const VIGNETTES: Record<string, string> = {
  GRUBBER: `<path class="g" d="M0 42h74v8H0z"/>${mn(38, 30, 'u')}<path class="d" d="M6 38q8-11 16 0q8-11 16 0q8-9 14 0"/>${bl(62, 36, 10)}`,
  CROSS_FIELD: `<path class="g" d="M0 42h74v8H0z"/><path class="d" d="M6 40Q30-14 56 26"/>${bl(58, 28, 50)}<path class="k" d="M67 18h2v25h-2z"/><path class="y" d="M67 18l-13 5 13 6z"/>`,
  BOMB: `<path class="g" d="M0 42h74v8H0z"/><path class="d" d="M12 40Q30-22 46 14"/>${bl(33, 7, 80)}${mn(56, 31, 'u')}`,
  RUN: `<path class="g" d="M0 42h74v8H0z"/><path class="y" d="M0 40L40 20v22z"/>${mn(40, 31, 'm', 14)}${mn(66, 31, 'u', 20)}`,
  FIELD_GOAL: `<path class="g" d="M0 42h74v8H0z"/>${gp(52, 43, 1.1)}<path class="d" d="M8 40Q22 8 50 12"/>${bl(52, 12)}`,
  GOAL: `<path class="g" d="M0 42h74v8H0z"/>${gp(37, 43, 1.15)}${bl(37, 13, 80)}`,
  CLEARING: `<path class="g" d="M0 42h74v8H0z"/><path class="d" d="M6 40Q36-14 66 34"/>${bl(66, 35, 40)}`,
  FORTY_TWENTY: `<path class="g" d="M0 14h74v36H0z"/><path fill="#F5E9CF" d="M0 12h74v3H0z"/><path class="d" d="M8 42Q34 36 58 10"/>${bl(60, 8)}`,
  TOUCH: `<path class="g" d="M0 0h52v50H0z"/><path fill="#F5E9CF" d="M50 0h3v50h-3z"/><path class="d" d="M8 42Q24 12 60 20"/>${bl(62, 21)}`,
  TAP: `<path class="g" d="M0 42h74v8H0z"/><path class="m" d="M10 4h14l4 22 18 6v7H12z"/>${bl(58, 34, -30)}<path class="y" d="M50 20l4-12 3 12zM64 22l9-8-4 11z"/>`,
  CHALLENGE: `<path class="y" d="M37 25L4 2h66z"/>${mn(37, 36, 'm')}<path class="m" d="M44 22l6-22 5 2-5 23z"/>`,
  ACCEPT: `<path class="g" d="M0 42h74v8H0z"/>${mn(37, 31, 'm')}<path class="l" d="M29 17l-9 7 8 6M45 17l9 7-8 6"/>`,
  BACK: `<path class="g" d="M0 42h74v8H0z"/>${mn(22, 31, 'm', 14)}${mn(54, 31, 'u')}`,
  PASS: `<path class="g" d="M0 42h74v8H0z"/>${mn(14, 31, 'm', 10)}${mn(60, 31, 'm', 10)}<path class="d" d="M24 20Q36 10 50 18"/>${bl(38, 14)}`,
  CHIP: `<path class="g" d="M0 42h74v8H0z"/>${mn(12, 31, 'm', 10)}${mn(38, 31, 'u')}<path class="d" d="M20 34Q38-16 58 34"/>${bl(61, 37, 30)}`,
  RUSH: `<path class="g" d="M0 42h74v8H0z"/><path class="y" d="M74 16v26L30 34z"/>${mn(20, 31, 'u')}${mn(48, 31, 'm', -16)}`,
  SIDELINE: `<path class="g" d="M0 0h56v50H0z"/><path fill="#F5E9CF" d="M54 0h3v50h-3z"/><path class="y" d="M6 40V14l44 12z"/>${mn(14, 31, 'm', 10)}${mn(46, 31, 'u', 8)}`,
  STALL: `<path class="g" d="M0 42h74v8H0z"/>${mn(12, 31, 'u', 8)}${mn(62, 31, 'm')}<path class="d" d="M24 30h28"/>`,
  FIRE_UP: `<path class="y" d="M37 0Q62 22 54 50H20Q10 26 28 16Q30 24 34 24Q40 14 37 0Z"/><path class="m" d="M37 26Q48 36 44 50H30Q26 38 37 26Z"/>`,
  CALM: `<circle class="y" cx="37" cy="24" r="15"/><path class="u" d="M0 28h74v22H0z"/><path fill="none" stroke="#F5E9CF" stroke-width="2.4" d="M20 34h34M26 40h22"/>`,
  TIGHTEN: `<path class="g" d="M0 42h74v8H0z"/>${mn(13, 31, 'm')}${mn(29, 31, 'm')}${mn(45, 31, 'm')}${mn(61, 31, 'm')}`,
}

/**
 * Birth years for the QLD pool — the Dynasty's clock. Kept as a parallel table (not on
 * qldSquad.ts entries) so roster diffs stay readable. Real birth years; a missing id falls back to a deterministic tag-band derivation in dynasty/aging.ts, so a
 * future roster addition can never crash the aging pass.
 */
export const BIRTH_YEARS: Record<string, number> = {
  // Fullbacks
  ponga: 1998,
  walsh: 2002,
  // Wingers
  cobbo: 2002,
  jfifita: 2003,
  taulagi: 1999,
  coates: 2001,
  holmes: 1995,
  // Centres
  toia: 2004,
  htf: 2001,
  shibasaki: 1998,
  // Halves
  munster: 1994,
  walker: 2002,
  dearden: 2001,
  dce: 1989,
  mam: 2003,
  hunt: 1990,
  // Hookers
  grant: 1998,
  plath: 2001,
  // Props
  tino: 2000,
  flegler: 1999,
  collins: 1996,
  fotuaika: 1999,
  // Back row & lock
  cotter: 1998,
  capewell: 1993,
  nikora: 1997,
  finefeuiaki: 2003,
  luki: 2001,
  carrigan: 1998,
  nanai: 2003,
  dfifita: 2000,
  loiero: 2001,
  horsburgh: 1998,
  fermor: 1998,
  sua: 1997,
}

/** Real birth years for the Blues, by name: a man in two team sheets is one man. */
export const NSW_BIRTH_YEARS: Record<string, number> = {
  'Daniel Tupou': 1991,
  'Damien Cook': 1991,
  'Apisai Koroisau': 1992,
  'James Tedesco': 1993,
  'Mitchell Barnett': 1994,
  'Isaah Yeo': 1994,
  'Mitchell Moses': 1994,
  'Clint Gutherson': 1994,
  'Addin Fonua-Blake': 1995,
  'Josh Addo-Carr': 1995,
  'Dylan Edwards': 1996,
  'Angus Crichton': 1996,
  'Connor Watson': 1996,
  'Jacob Saifiti': 1996,
  'Jarome Luai': 1997,
  'Nathan Cleary': 1997,
  'Latrell Mitchell': 1997,
  'Liam Martin': 1997,
  'Max King': 1997,
  'Kotoni Staggs': 1998,
  "Brian To'o": 1998,
  'Reece Robson': 1998,
  'Hudson Young': 1998,
  'Cameron Murray': 1998,
  'Victor Radley': 1998,
  "Haumole Olakau'atu": 1998,
  'Keaon Koloamatangi': 1998,
  'Blayke Brailey': 1998,
  'Payne Haas': 1999,
  'Mark Nawaqanitawase': 2000,
  'Dylan Lucas': 2000,
  'Stefano Utoikamanu': 2000,
  'Spencer Leniu': 2000,
  'Matt Burton': 2000,
  'Stephen Crichton': 2000,
  'Bradman Best': 2001,
  'Tolutau Koula': 2002,
  'Jack Bostock': 2003,
  'Ethan Strange': 2004,
  'Casey McLean': 2006,
}

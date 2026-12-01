// A manor as a covenant's source of income (Lords of Men ch.6, and the sidebar The Mythic Pound System,
// From Covenants, line 3028). The rules are in engine/manor.ts.

import type { KnightServiceWay } from '../engine/incomeTypes';
import type { SourceRef } from './types';

/** Where the book sets a manor among a covenant's sources of income (LoM, The Mythic Pound System). */
export const MANOR_SOURCE: SourceRef = { book: 'LoM', line: 3030 };

/** One way of meeting a manor's knight service, and what it costs a year for each knight owed. */
export interface KnightServiceOption {
  id: KnightServiceWay;
  label: string;
  /** pounds a year for each knight, as the book gives it */
  pounds: number;
  /** the most the book lets it cost, where it gives one */
  most?: number;
  /** what the book says of it, in the toolkit's words */
  text: string;
  source: SourceRef;
}

/**
 * "If knight service is owed, it might be paid out in scutage (a fine paid in lieu of service), which
 * costs up to three pounds per year, met by hiring a mercenary knight, which costs two pounds, or met
 * by sending a knight of the lord's mesnie. Mesnie knights cost about five pounds per year to maintain
 * at a basic standard of chivalric living, but many lords pay much more as largesse." (LoM line 3034)
 */
export const KNIGHT_SERVICE: KnightServiceOption[] = [
  // "The scutage in England is usually two pounds per knight in 1220. … Under the current king, the scutage
  // is only levied with the permission of the nobles, and may be lower if only a small force is required.
  // Similarly, if a lesser lord goes to war, he may demand a scutage from his vassals" (LoM line 943)
  {
    id: 'scutage', label: 'Scutage', pounds: 2, most: 3,
    text: 'A fine paid instead of the service, up to 3 £ a year. In England in 1220 it is usually 2 £ a knight, levied only with the nobles’ consent, or by a lesser lord who goes to war. Set it to 0 £ in a year it is not levied.',
    source: { book: 'LoM', line: 943 },
  },
  {
    id: 'mercenary', label: 'A mercenary knight', pounds: 2,
    text: 'A knight hired to serve in the covenant’s place: 2 £ a year.',
    source: { book: 'LoM', line: 3034 },
  },
  {
    id: 'mesnie', label: 'A knight of the mesnie', pounds: 5,
    text: 'A knight of the household sent to serve: about 5 £ a year to keep at a basic standard, and many lords pay much more. Count it only for a knight who is not among the covenfolk, whose keep is in the year’s costs already.',
    source: { book: 'LoM', line: 3034 },
  },
];

/** What the book says of a manor that the toolkit leaves to the troupe, with where to read it. */
export const MANOR_POINTERS: { label: string; source: SourceRef }[] = [
  { label: 'Buying land: thirty to fifty times its income a year', source: { book: 'LoM', line: 3522 } },
  { label: 'Renting land: paying for its use is not against the Code', source: { book: 'LoM', line: 3102 } },
  { label: 'Allods: land held of no lord, as the oldest covenants are', source: { book: 'LoM', line: 3530 } },
  { label: 'Improving a manor: assarting, conquest, marriage', source: { book: 'LoM', line: 3490 } },
  { label: 'Nothing Grows for the Wicked: good harvests instead of the yearly roll', source: { book: 'LoM', line: 3734 } },
  { label: 'The manor court', source: { book: 'LoM', line: 3346 } },
  { label: 'The peasantry', source: { book: 'LoM', line: 3584 } },
];

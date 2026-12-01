// A manor as a covenant's source of income (Lords of Men ch.6). "If a covenant has a manor and does
// not owe knight-service on it, then it is a lesser income source" (LoM line 3030). Where service is
// owed, the book gives what meeting it costs a year (line 3034): scutage up to three pounds, a mercenary
// knight two, a knight of the mesnie about five. That cost comes off what the manor brings in, each
// year, whatever the harvest: the service is owed for holding the land (computeIncome, covenantRules.ts).

import { KNIGHT_SERVICE, type KnightServiceOption } from '../data/manor';
import type { IncomeSource, KnightServiceWay, ManorRecord } from './incomeTypes';

export const knightServiceOption = (way: KnightServiceWay): KnightServiceOption => KNIGHT_SERVICE.find((o) => o.id === way) ?? KNIGHT_SERVICE[0];

/** A new manor's record: no knight service owed. */
export const newManor = (): ManorRecord => ({ knights: 0, way: 'scutage' });

/** Pounds a year for each knight: the troupe's own figure, or the book's, and scutage no more than the book's "up to three pounds". */
export function poundsPerKnight(m: ManorRecord): number {
  const o = knightServiceOption(m.way);
  const each = m.pounds ?? o.pounds;
  return Math.max(0, o.most !== undefined ? Math.min(o.most, each) : each);
}

export interface KnightServiceCost {
  knights: number;
  way: KnightServiceWay;
  /** pounds a year for each knight */
  each: number;
  /** pounds a year in all */
  pounds: number;
  /** "Knight service, 1 knight by scutage: 3 £" */
  text: string;
}

/** What a source's knight service costs a year, if it is a manor that owes any. */
export function knightServiceCost(s: Pick<IncomeSource, 'manor'>): KnightServiceCost | undefined {
  const m = s.manor;
  if (!m || !(m.knights > 0)) return undefined;
  const knights = Math.floor(m.knights);
  const each = poundsPerKnight(m);
  const pounds = knights * each;
  const by = m.way === 'scutage' ? 'by scutage' : m.way === 'mercenary' ? `by ${knights === 1 ? 'a mercenary knight' : 'mercenary knights'}` : `by ${knights === 1 ? 'a knight' : 'knights'} of the mesnie`;
  return { knights, way: m.way, each, pounds, text: `Knight service, ${knights} knight${knights === 1 ? '' : 's'} ${by}: ${pounds} £` };
}

// A season's work done for a character: logged with the experience it brings, its vis taken from the purse
// or the covenant's stores (or put there), and what it left owed in Resolve, as one change that Undo and
// Unlog take back. The season cards call it through `useSeasonWork` (src/ui/seasonWork.tsx), and the clock
// calls it for a living covenant's people, who work their tradition's seasons (livingSeasons.ts).

import type { DerivedCharacter } from './character/derive';
import { applySeason, newSeasonEntry } from './longterm';
import { begunUndo, owedUndo, recordsUndo, visUndo } from './unlog';
import type { Character, Covenant, Season, SeasonLogEntry, SeasonUndo } from './types';

/** The season's work done: what it did, and how the Chronicle tells it. */
export interface SeasonWorkDone {
  /** what the season did, in lines, kept in the season log */
  lines: string[];
  /**
   * how the Chronicle tells the season, from what this season's work did: a phrase after the character's
   * name, such as "brewed four doses of a Healing potion in the kitchen" (engine/seasonTold.ts)
   */
  told: string;
  refused?: undefined;
  /** what the season made that stays on the sheet (a potion, a tattoo): the season can then not be unlogged */
  made?: string;
  /** experience the season gives besides its Exposure (`ability:<uid>` → points), and how to say it */
  gains?: Record<string, number>;
  gainText?: string;
  /** what else Unlog must put back (a great building's progress) */
  undo?: SeasonUndo;
}

/** What the work returns: done, or refused (why it cannot be done: nothing is changed or logged). */
export type SeasonWorkResult = SeasonWorkDone | { refused: string; lines?: string[] };

/** The work itself: it changes copies of the character and their covenant, and is given the season log entry's uid. */
export type SeasonWorkFn = (x: Character, cov: Covenant | undefined, entryUid: string) => SeasonWorkResult;

/** A season worked: the character and covenant as they are after it, its entry, and the lines to show. */
export interface SeasonWorked {
  character: Character;
  covenant?: Covenant;
  entry: SeasonLogEntry;
  lines: string[];
}

/**
 * Spend the season on `fn`'s work, on copies of `c` and `cov` (they are left as they were). The season is
 * logged with 2 experience points of Exposure in `ability` (an Ability id), and with what Unlog needs.
 * Whether the season is free is the caller's to check (`seasonBusy`).
 */
export function workSeason(c: Character, cov: Covenant | undefined, d: DerivedCharacter | undefined, year: number, season: Season, title: string, ability: string | undefined, fn: SeasonWorkFn): SeasonWorked | { refused: string } {
  const x = structuredClone(c);
  const k = cov ? structuredClone(cov) : undefined;
  const ab = ability ? x.abilities.find((a) => a.abilityId === ability) : undefined;
  const e = newSeasonEntry(year, season, 'other', title, ab ? { [`ability:${ab.uid}`]: 2 } : {});
  const r = fn(x, k, e.uid);
  if (r.refused !== undefined) return { refused: r.refused };
  const lines = r.lines.filter(Boolean);
  if (r.gains) for (const [g, v] of Object.entries(r.gains)) e.gains[g] = (e.gains[g] ?? 0) + v;
  e.notes = lines.join(' ');
  e.told = r.told;
  const u = { ...visUndo(c, x, cov, k), ...owedUndo(c, x), ...recordsUndo(c, x), ...begunUndo(c, x), ...r.undo, ...(r.made ? { final: `This season made ${r.made}, which is on the sheet, so the season stays logged (remove what it made by hand if it must go).` } : {}) };
  if (Object.keys(u).length) e.undo = u;
  applySeason(x, e, 1);
  x.seasonLog.push(e);
  const abName = ab ? d?.abilities.find((a) => a.uid === ab.uid)?.name : undefined;
  const said = [abName ? `+2 experience in ${abName}` : '', r.gainText ?? ''].filter(Boolean).join(', ');
  return { character: x, covenant: k, entry: e, lines: [...lines, `${season} ${year} logged${said ? `, ${said}` : ''}.`] };
}

/** Make `into` what `from` is, keeping the object (the clock's characters and covenants are held by reference). */
export function adopt<T extends object>(into: T, from: T): void {
  for (const key of Object.keys(into)) if (!(key in from)) delete (into as Record<string, unknown>)[key];
  Object.assign(into, from);
}

// The saga's records of the Tribunal: the players' bid for recognition, and the news the living covenants bring.
// Part of the persisted model (types.ts re-exports them), kept apart so that file need not grow.

import type { Season } from './types';

/** A sponsor for the players' new covenant from one covenant of the Tribunal (GotF, On the Founding of Covenants). */
export interface FoundingSponsor {
  status: 'unasked' | 'sought' | 'promised' | 'refused';
  /** the sponsoring magus: one of the covenant's living magi, or a name */
  magusId?: string;
  name?: string;
  /** what the players promised in return */
  terms?: string;
  /** the sponsor's gift to the new covenant, and whether it has come */
  gift?: string;
  delivered?: boolean;
}

export interface CovenantFounding {
  /** the players' covenant seeking recognition */
  covenantId?: string;
  /** a sponsor from each covenant, by its id in the Tribunal book */
  sponsors: Record<string, FoundingSponsor>;
  /** the gathering that recognized it */
  recognizedYear?: number;
}

/** Something from the Tribunal for the storyguide: a living covenant's approach to the players, a death, a gathering. */
export interface TribunalNews {
  uid: string;
  year: number;
  season: Season;
  /** the living covenant it is about */
  covenantId?: string;
  kind: 'approach' | 'death' | 'member' | 'gathering' | 'event' | 'vote' | 'certamen' | 'apprentice' | 'report';
  /** a report: the agent who brought it (the principal is characterId) */
  agent?: string;
  text: string;
  /** an approach: which one (BookApproach id), its kind, and where it is dealt with */
  approach?: string;
  approachKind?: 'trade' | 'request' | 'offer' | 'visit' | 'trouble' | 'invitation';
  page?: 'market' | 'covenant' | 'seasons' | 'tribunal' | 'dice';
  /** the character it is about */
  characterId?: string;
  /** dealt with, or set aside, by the storyguide */
  done?: boolean;
  /** an approach left unanswered for two years, set aside by the toolkit (it may come again) */
  lapsed?: boolean;
}

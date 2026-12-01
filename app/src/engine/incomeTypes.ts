// A covenant's sources of income (Covenants ch.5), and a manor among them (Lords of Men ch.6). Part of
// the persisted model (types.ts), kept apart so that file need not grow.

export type IncomeModification = 'Slump' | 'Contraction' | 'Stagnation' | 'Status Quo' | 'Growth' | 'Expansion' | 'Boom';

export interface IncomeSource {
  uid: string;
  name: string;
  type: string;
  level: 'None' | 'Lesser' | 'Typical' | 'Greater' | 'Legendary';
  /** pounds a year when entered by hand (customPounds) */
  pounds: number;
  /** use `pounds` instead of the book value for the level */
  customPounds?: boolean;
  /** the yearly change set by the storyguide (Covenants ch.5) */
  modification?: IncomeModification;
  /** the change was rolled at the year's end (a stress die on the table): it is this year's only */
  rolled?: boolean;
  /** gained or changed in play: its level is not set by Boons and Hooks */
  inPlay?: boolean;
  /** a tenth goes to the Church */
  tithed?: boolean;
  /** the Tithing Miracles Boon increases it */
  miracle?: boolean;
  /** past years' lasting changes (Income Modification made permanent), multiplied together */
  factor?: number;
  /** the source is a manor, and the knight service it owes (Lords of Men ch.6) */
  manor?: ManorRecord;
}

/** How a manor's knight service is met (Lords of Men, The Mythic Pound System, line 3034). */
export type KnightServiceWay = 'scutage' | 'mercenary' | 'mesnie';

/**
 * A manor the covenant holds (Lords of Men ch.6): "If a covenant has a manor and does not owe
 * knight-service on it, then it is a lesser income source" (line 3030). Where service is owed, what
 * meeting it costs each year comes off what the manor brings in (engine/manor.ts).
 */
export interface ManorRecord {
  /** knights' service owed for it each year; 0 when none is owed */
  knights: number;
  /** how the service is met */
  way: KnightServiceWay;
  /** pounds a year for each knight, when the troupe sets its own figure (scutage is "up to three pounds") */
  pounds?: number;
}

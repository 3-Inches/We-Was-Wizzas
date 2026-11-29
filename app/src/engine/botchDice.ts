// A character's botch dice. Every botch roll a character makes takes a negative Sympathy Trait's dice (RoP:
// Faerie, Sympathy Traits): "Negative Sympathy Traits also give the player a number of additional botch dice
// equal to the character's worst Trait on all botch rolls … the character with an Iron –3 Sympathy Trait
// would always roll at least three additional botch dice whenever he rolls a 0 on a stress die."
//
// So each count of a character's botch dice takes the character, and adds them: characterBotchDice for a
// roll of the usual one die, the counters of each system for the rest. SYMPATHY_COUNTERS names them all;
// botchDice.test.ts tests each on an Iron −3 trait, and src/quality.test.ts holds a card's stress roll for a
// character to one of them.

import { magicBotchDice } from './magic';
import type { Character, SympathyTrait } from './types';

type WithSympathy = Pick<Character, 'sympathy'>;

/**
 * Extra botch dice from negative Sympathy Traits: as many as the worst one, on every botch roll the
 * character makes, whether or not the trait applies (RoP: Faerie, Sympathy Traits: "a character with an
 * Iron −3 Sympathy Trait would always roll at least three additional botch dice").
 */
export function sympathyBotchDice(c: WithSympathy | undefined): { dice: number; trait?: SympathyTrait } {
  const worst = (c?.sympathy ?? []).reduce<SympathyTrait | undefined>((w, t) => (t.score < 0 && (!w || t.score < w.score) ? t : w), undefined);
  return { dice: worst ? -worst.score : 0, trait: worst };
}

/**
 * A character's botch dice on a stress roll whose own count is `n` (one, for most rolls): those, and a
 * negative Sympathy Trait's. They are added "always", so a roll whose own dice were taken to none (Mastery,
 * a Mythic Characteristic) still rolls them; a roll that cannot botch is not a botch roll, and is rolled
 * with stressDie's `noBotch` instead.
 */
export const characterBotchDice = (c: WithSympathy | undefined, n: number) => Math.max(0, n) + sympathyBotchDice(c).dice;

/**
 * The botch dice of a spell cast from the sheet: the casting's own extra dice (aura, Virtues), and a die for
 * each pawn of vis, twice that for Infernal vis ("adds twice as many botch dice as usual to spellcasting",
 * DE line 17827), through magicBotchDice; then one fewer for each Mythic Stamina specialty that applies ("you
 * reduce the number of dice by one", HoH: True Lineages, Mythic (Characteristic)); and with Unpredictable
 * Magic "you must always roll at least one botch die" (DE, Unpredictable Magic). `infernalVis` says all the
 * vis is Infernal; `infernalPawns`, how many of its pawns are, where the vis taken is known (infernalPawns,
 * vis.ts). Last, a negative Sympathy Trait's, which nothing takes off.
 */
export function castingBotchDice(
  c: WithSympathy,
  o: { extra: number; visPawns?: number; infernalVis?: boolean; infernalPawns?: number; golden?: number; mastery?: number; mythic?: number; unpredictable?: boolean },
): number {
  const pawns = Math.max(0, o.visPawns ?? 0);
  const vis = pawns + (o.infernalVis ? pawns : Math.min(pawns, Math.max(0, o.infernalPawns ?? 0)));
  return characterBotchDice(c, Math.max(o.unpredictable ? 1 : 0, magicBotchDice(o.extra + vis, o.golden ?? 0, o.mastery ?? 0) - (o.mythic ?? 0)));
}

/**
 * The botch dice of a roll on the Dice page or the combat card: those asked for, one fewer for a Mythic
 * Characteristic that applies (never below none), and a negative Sympathy Trait's.
 */
export const rollBotchDice = (c: WithSympathy, asked: number, mythic: number) => characterBotchDice(c, asked - mythic);

/**
 * The engine functions that count a character's botch dice with their Sympathy. A card's stress roll for a
 * character takes its dice from one of these (src/quality.test.ts), and botchDice.test.ts tests each.
 */
export const SYMPATHY_COUNTERS = [
  'characterBotchDice',
  'castingBotchDice',
  'rollBotchDice',
  'riteBotchDice',
  'bargainBotchDice',
  'witchBotchDice',
  'elementalBotchDice',
  'gruagachBotchDice',
  'strayBotchDice',
  'entreatyBotchDice',
  'charmBotchDice',
  'vitkiBotchDice',
  'seasonRollBotchDice',
  'visStudyBotchDice',
  'experimentBotchDice',
] as const;

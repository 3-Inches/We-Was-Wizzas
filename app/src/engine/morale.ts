// A group's orders in a fight (Lords of Men, Chapter Nine): Advanced Group Combat (line 5731), shortening
// a group's training and the leader's actions, and the optional rules of Morale and Discipline (line
// 5767): Discipline and Morale rolls, disordered and routed groups, rallying, and a group that has lost
// its vanguard or leader. The core book's groups (DE, Groups) are engine/combat.ts's.
//
// The toolkit's reading: a trained group that fails Discipline functions as untrained; one that fails a
// second "functions like a disordered untrained group" (line 5815), its blows halved. That is kept as a
// fourth state, "disordered twice". A Morale check failed while disordered routs it (line 5819).

import { DISCIPLINE_EASES, MORALE_EASES, RALLY_CASUALTIES } from '../data/battlefield';
import { defaultRng, describeStress, stressDie, type Rng } from './dice';
import type { Character } from './types';

export type GroupOrder = 'steady' | 'disordered' | 'disordered-twice' | 'routed';
export type GroupCheck = 'discipline' | 'morale';

/**
 * "If everyone in the group has a positive Loyal Personality Trait, the group gains an additional bonus equal
 * to the lowest Loyal score among the members" (line 5779); Brave, likewise, on Morale (line 5798).
 */
export function traitBonus(members: Pick<Character, 'personality'>[], trait: 'Loyal' | 'Brave'): number {
  if (!members.length) return 0;
  const scores = members.map((m) => Math.max(0, ...m.personality.filter((p) => p.trait.trim().toLowerCase() === trait.toLowerCase()).map((p) => p.score)));
  return scores.every((s) => s > 0) ? Math.min(...scores) : 0;
}

/** The trait a check takes: Loyal for Discipline, Brave for Morale. */
export const CHECK_TRAIT: Record<GroupCheck, 'Loyal' | 'Brave'> = { discipline: 'Loyal', morale: 'Brave' };
export const CHECK_EASES: Record<GroupCheck, { label: string; ease: number }[]> = { discipline: DISCIPLINE_EASES, morale: MORALE_EASES };

/** The Rally Ease Factor: the situation's, +1 for casualties, +3 for half or more (line 5835). */
export const rallyEase = (situation: number, casualties: 'none' | 'some' | 'half') => situation + (casualties === 'none' ? 0 : RALLY_CASUALTIES[casualties]);

export interface GroupRoll {
  ok: boolean;
  total: number;
  text: string;
}

/**
 * The leader's roll for the group: "leader's Presence + leader's Leadership + stress die" (Discipline, line
 * 5777; Morale, line 5796; rally, line 5831; replacing a vanguard, line 5850; assuming leadership, line
 * 5854), with the group's trait bonus where it applies. A group with no leader "automatically fails any
 * Morale or Discipline check" (line 5852): call it with `leaderless`.
 */
export function groupRoll(label: string, presence: number, leadership: number, bonus: number, ease: number, botchDice: number, rng: Rng = defaultRng, leaderless = false): GroupRoll {
  if (leaderless) return { ok: false, total: 0, text: `${label}: the group has no leader, and fails it.` };
  const r = stressDie(botchDice, rng);
  const score = presence + leadership + bonus;
  const botch = r.botches > 0;
  const total = botch ? 0 : score + r.value;
  const ok = !botch && total >= ease;
  const parts = `Presence ${presence} + Leadership ${leadership}${bonus ? ` + ${bonus}` : ''}`;
  return { ok, total, text: `${label}: ${parts} + ${describeStress(r)} = ${botch ? 'botch' : total} against ${ease}: ${ok ? 'made' : 'failed'}.` };
}

/** How a group stands after a check: Discipline or Morale failed disorders it; Morale failed while disordered routs it (lines 5811 to 5825). */
export function afterCheck(order: GroupOrder, trained: boolean, check: GroupCheck, ok: boolean): GroupOrder {
  if (ok || order === 'routed') return order;
  if (check === 'morale') return order === 'steady' ? 'disordered' : 'routed';
  if (order === 'steady') return 'disordered';
  return trained ? 'disordered-twice' : 'disordered';
}

/** "Rallying improves a routed group to being merely disordered, or restores a disordered group to normal status" (line 5829). */
export const afterRally = (order: GroupOrder, ok: boolean): GroupOrder => (!ok ? order : order === 'routed' ? 'disordered' : 'steady');

/** What the group's state means for its fighting (lines 5815, 5817 and 5823). */
export function orderEffect(order: GroupOrder, trained: boolean): string {
  if (order === 'steady') return 'In good order.';
  if (order === 'routed') return 'Routed: it tries to disengage from every opponent and flee; once free, its members often scatter.';
  if (order === 'disordered' && trained) return 'Disordered: this trained group fights as an untrained one (no group bonus from Leadership).';
  return 'Disordered: as an untrained group, and only half its blows (rounded up) can hit; the others miss.';
}

/** The blows a group lands when it hits: one a member fighting, half (rounded up) when disordered and untrained (line 5817). */
export function groupBlows(fighting: number, order: GroupOrder, trained: boolean): number {
  const halved = order === 'disordered-twice' || (order === 'disordered' && !trained);
  return halved ? Math.ceil(fighting / 2) : fighting;
}

/** Whether a trained group still fights as one (a disordered trained group functions as untrained, line 5815). */
export const fightsTrained = (order: GroupOrder, trained: boolean) => trained && order === 'steady';

export const ORDER_LABEL: Record<GroupOrder, string> = { steady: 'In good order', disordered: 'Disordered', 'disordered-twice': 'Disordered twice', routed: 'Routed' };

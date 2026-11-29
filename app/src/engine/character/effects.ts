// A Virtue's effects with its chosen parameter put in: Puissant Art for Creo is +3 to Creo (DE, Puissant Art).
// A vitki's Affinity with Art and Puissant Art name a rune instead, and count for that rune's score: Hermetic
// Virtues "will affect the character's rune magic instead" (HMRE line 6148), and the vitkar list names
// "Affinity with (Rune)" and "Puissant (Rune)" (HMRE lines 6173 and 6185). A rune is an Ability on the Art
// scale; the book's Eirik Svennson has "Puissant Othila (free)" and Othila "9+2" (HMRE lines 7420 and 7438),
// so a rune's Puissant is an Ability's +2, and its Affinity counts experience half again, as for an Art.

import { RUNES, runeByName } from '../../data/hedgeVitkir';
import type { ParamSpec } from '../../data';
import type { Character } from '../types';
import type { ResolvedEffect, ResolvedVirtue } from './derive';

/** The Virtues a vitki takes for a rune, where a magus takes them for an Art. */
export const RUNE_ART_VIRTUES = ['affinity-with-art', 'puissant-art'];
const RUNE_PARAM: ParamSpec = { kind: 'text', label: 'Rune', options: RUNES.map((r) => r.name) };

/** The choice a Virtue asks of this character: a vitki's Affinity with Art and Puissant Art ask for a rune. */
export function paramSpecFor(c: Pick<Character, 'virtues'>, defId: string, spec?: ParamSpec): ParamSpec | undefined {
  return spec && RUNE_ART_VIRTUES.includes(defId) && c.virtues.some((v) => v.defId === 'vitki') ? RUNE_PARAM : spec;
}

/** An Art's bonus or Affinity taken for a rune becomes the rune's, an Ability's. */
function forRune(r: Record<string, unknown>): Record<string, unknown> {
  const rune = (r.type === 'artBonus' || r.type === 'artAffinity') && typeof r.art === 'string' ? runeByName(r.art) : undefined;
  if (!rune) return r;
  const { art: _art, amount: _amount, ...rest } = r;
  return r.type === 'artBonus' ? { ...rest, type: 'abilityBonus', ability: rune.id, amount: 2 } : { ...rest, type: 'abilityAffinity', ability: rune.id };
}

export function resolveEffects(virtues: ResolvedVirtue[]): ResolvedEffect[] {
  const out: ResolvedEffect[] = [];
  for (const v of virtues) {
    const byParam = v.def?.paramEffects && v.cv.param ? v.def.paramEffects[v.cv.param] ?? [] : [];
    const bySize = v.def?.sizeEffects?.[v.cv.size] ?? [];
    for (const e of [...(v.def?.effects ?? []), ...byParam, ...bySize]) {
      const r: Record<string, unknown> = { ...e, fromUid: v.cv.uid, fromName: v.name, param: v.cv.param };
      for (const k of ['ability', 'art', 'char', 'vs']) if (r[k] === '$param') r[k] = v.cv.param ?? '';
      out.push(forRune(r) as ResolvedEffect);
    }
  }
  return out;
}

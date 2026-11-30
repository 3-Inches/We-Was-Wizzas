// The rules check for a Virtue or Flaw taken more than once. "A Virtue or Flaw may be taken more than once
// only if the description explicitly allows it." (DE line 2898). Those it allows, and how, are in
// data/repeats.ts: some only for another choice each time (Puissant Ability, "You may only take this Virtue
// once for a given Ability"), some no more than so many times (Puissant Art, "twice, for two different Arts").
// A vitki's Puissant Art for a rune is still Puissant Art, so it counts against that Virtue's own limit too.
//
// An old save holding a copy the book does not allow still loads: its effects still count, and the rules
// check names the copy as an error on the Virtues step, with a button that removes it.

import type { GameData, VirtueFlawDef } from '../../data';
import { ART_NAMES, ARTS } from '../../data/constants';
import { runeByName } from '../../data/hedgeVitkir';
import { REPEATS } from '../../data/repeats';
import { kindKey, splitAbilityRef } from '../abilityRef';
import type { CharVirtue } from '../types';
import type { DerivedCharacter } from './derive';
import { RUNE_ART_VIRTUES } from './effects';
import type { Issue } from './validate';

/**
 * What a copy is a copy of: its Virtue and its choice. A vitki's Puissant Art or Affinity with Art for a
 * rune is the rune's, an Ability's (effects.ts): one Virtue with Puissant Ability or Affinity with Ability
 * for that rune ("Puissant (Rune)", HMRE line 6185).
 */
function copyOf(defId: string, param: string | undefined): { id: string; param: string } {
  const rune = RUNE_ART_VIRTUES.includes(defId) && param ? runeByName(param) : undefined;
  if (rune) return { id: defId === 'puissant-art' ? 'puissant-ability' : 'affinity-with-ability', param: rune.id };
  return { id: defId, param: param ?? '' };
}

const times = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);

/**
 * A choice as the rules check compares it: without case or spaces at its ends, and by the id an Ability,
 * Art or Form it names stands for, so "Brawl" typed is the Ability `brawl` chosen, and "Creo" is `Cr`.
 */
export function choiceKey(param: string | undefined, data: Pick<GameData, 'abilities'>): string {
  const t = kindKey(param ?? '');
  if (!t) return '';
  const art = ARTS.find((a) => a.toLowerCase() === t || ART_NAMES[a].toLowerCase() === t);
  if (art) return `art:${art}`;
  const ability = (s: string) => data.abilities.find((a) => a.id.toLowerCase() === s || kindKey(a.name.replace(/ \(Type\)$/, '')) === s || kindKey(a.name) === s);
  // one Ability of a kind, as ParamInput writes it (`craft-type:Runes`) or as its name shows (Craft: Runes): abilityRef.ts reads it
  const { abilityId, kind } = splitAbilityRef(t);
  const ofKind = kind ? ability(abilityId) : undefined;
  if (ofKind) return `ability:${ofKind.id}:${kindKey(kind!)}`;
  const ab = ability(t);
  return ab ? `ability:${ab.id}` : t;
}

/**
 * A Supernatural Virtue False Power can be for: "once for each appropriate Supernatural Virtue that the
 * character possesses … this Flaw cannot apply to Supernatural Virtues that are affiliated to the Infernal
 * realm in the first place" (DE line 6180). Its text names background Virtues it may apply to: "like Faerie
 * Blood, Diedne Magic, or even The Gift" (line 6166), so those two count though they are not Supernatural.
 * No Virtue records its realm: those of the Infernal are told by DE's mark, "Tainted Virtues and Flaws are
 * associated with the Infernal realm" (line 3084), by needing Demonic Blood, or by their name (Greater and
 * Lesser Infernal Power), and the few whose own book ties them to the Infernal are named in
 * INFERNAL_BY_BOOK. "The troupe may not allow it to apply to Virtues derived from the Divine": that is
 * the troupe's, so a Divine Virtue counts, and the troupe that refuses it records a ruling.
 */
export function falsePowerCanBeFor(def: VirtueFlawDef): boolean {
  if (def.kind !== 'virtue') return false;
  if (!def.categories.includes('Supernatural') && def.id !== 'the-gift' && def.id !== 'diedne-magic') return false;
  return !def.tainted && !def.requires?.includes('demonic-blood') && !/infernal/.test(def.id) && !INFERNAL_BY_BOOK.includes(def.id);
}

/**
 * Supernatural Virtues that are neither Tainted nor named Infernal, but whose book affiliates them to the
 * Infernal realm already, so False Power cannot apply to them:
 * - Corruption: "Some infernalists can teach corrupted knowledge, made possible by this Virtue" (RoP_I line 4157).
 * - Chthonic Magic: the chthonic magus "becomes attuned to both Magical and Infernal auras", and "his magic
 *   becomes tainted, just as if he had the False Power Flaw" (RoP_I lines 6212, 6235).
 * - Chthonic Sorginak Magic, its variant: "The sorgina is attuned to both the Magic and Infernal realms" (FF line 3500).
 * Goetic Summoning is left to count: the Goetic Arts reach "spiritual entities of all realms except the Divine.
 * While these powers are not inherently evil…" (HoH_S line 3943). A troupe that holds otherwise records a ruling.
 */
export const INFERNAL_BY_BOOK = ['corruption', 'chthonic-magic', 'chthonic-sorginak-magic'];

const SIZE_POINTS: Record<string, number> = { Major: 3, Minor: 1, Free: 0 };

/**
 * How many copies of a repeatable Virtue the book allows this character, with the reason, for what it
 * holds (`held`, the new copy among them when it is being taken): undefined when the book sets no number.
 * Demonic Might and Demonic Powers: "it can account for no more than half of the character's total Virtues"
 * (DE line 3749), counted in points, as DE counts "half a character's Virtues" for Tainted Virtues: "That is, no
 * more than five points of Tainted Virtues" (line 3084), half the ten points a character may take. That line
 * halves the most a character may take; this halves the points the character holds ("the character's total
 * Virtues"), so a build is held to what it has, and the picker counts the copy it is adding. The owner may read
 * it as the line 3084 budget instead (five points, ten for a Mythic Companion): Batch J's pull request asks.
 */
export function copyLimit(held: Pick<CharVirtue, 'defId' | 'size'>[], data: Pick<GameData, 'vfById'>, id: string): { most: number; why: string } | undefined {
  const rep = REPEATS[id];
  if (!rep) return undefined;
  const lims: { most: number; why: string }[] = [];
  if (rep.most !== undefined) lims.push({ most: rep.most, why: `the book allows it at most ${times(rep.most)}` });
  if (rep.perSupernatural) {
    const n = held.filter((v) => { const def = data.vfById.get(v.defId); return !!def && falsePowerCanBeFor(def); }).length;
    lims.push({ most: n, why: `the book allows it once for each Supernatural Virtue it can apply to, and the character has ${n === 0 ? 'none' : n}` });
  }
  if (rep.half) {
    const pts = (vs: typeof held) => vs.reduce((t, v) => t + (data.vfById.get(v.defId)?.kind === 'virtue' ? SIZE_POINTS[v.size] ?? 0 : 0), 0);
    const all = pts(held);
    const mine = held.filter((v) => v.defId === id);
    const each = mine.length ? pts(mine) / mine.length : 1;
    const most = each ? Math.floor(all / 2 / each) : mine.length;
    lims.push({ most, why: `it can be no more than half of the character's Virtues (${all} points of Virtues in all, ${pts(mine)} of them its own)` });
  }
  return lims.sort((a, b) => a.most - b.most)[0];
}

export function repeatIssues(d: DerivedCharacter, data: GameData): Issue[] {
  const copies = new Map<string, { uid: string; name: string; param: string; key: string }[]>();
  const taken = new Map<string, { uid: string }[]>(); // by the Virtue as taken, a rune's Puissant Art among Puissant Art's
  for (const v of d.virtues) {
    if (!v.def) continue;
    const k = copyOf(v.def.id, v.cv.param);
    copies.set(k.id, [...(copies.get(k.id) ?? []), { uid: v.cv.uid, name: v.name, param: k.param, key: choiceKey(k.param, data) }]);
    taken.set(v.def.id, [...(taken.get(v.def.id) ?? []), { uid: v.cv.uid }]);
  }
  const out: Issue[] = [];
  for (const [id, all] of copies) {
    if (all.length < 2) continue;
    const def = data.vfById.get(id);
    if (!def) continue;
    const ref = `${def.source.book}, ${def.name}`;
    const extra = all[all.length - 1];
    if (!def.repeatable) {
      // the id an old save's troupe ruling holds, where the copies make one choice
      const one = all.every((x) => x.key === all[0].key) ? `|${all[0].param}` : '';
      out.push({ id: `dup-${id}${one}`, code: 'dup', vf: extra.uid, other: `${id}${one}`, severity: 'error', step: 'virtues', message: `${def.name} is taken ${times(all.length)}; it can only be taken once (unless its description says otherwise).`, ref: 'DE p.63' });
      continue;
    }
    const rep = REPEATS[id] ?? {};
    const same = new Map<string, typeof all>();
    for (const x of all) same.set(x.key, [...(same.get(x.key) ?? []), x]);
    for (const xs of same.values()) {
      // the id an old save's troupe ruling holds: the choice as the first copy typed it
      const param = xs[0].param;
      const most = rep.differ ? 1 : rep.mostSame;
      if (most === undefined || xs.length <= most) continue;
      const names = [...new Set(xs.map((x) => x.name))];
      const what = names.length > 1 ? `${names.join(' and ')} are one Virtue for one ${rep.differ ?? 'choice'}, taken ${times(xs.length)}` : `${names[0]} is taken ${times(xs.length)}`;
      const allowed = rep.differ ? `the book allows it again only for another ${rep.differ}` : `the book allows it at most ${times(most)} for the same one`;
      out.push({ id: `dup-${id}|${param}`, code: 'dup', vf: xs[xs.length - 1].uid, other: `${id}|${param}`, severity: 'error', step: 'virtues', message: `${what}: ${allowed}.`, ref });
    }
  }
  // how many in all, counted by the Virtue taken: three runes' Puissant Art are Puissant Art three times
  for (const [id, all] of taken) {
    const def = data.vfById.get(id);
    const lim = def?.repeatable ? copyLimit(d.char.virtues, data, id) : undefined;
    if (!def || !lim || all.length <= lim.most) continue;
    out.push({ id: `dup-${id}`, code: 'dup', vf: all[all.length - 1].uid, other: id, severity: 'error', step: 'virtues', message: `${def.name} is taken ${times(all.length)}; ${lim.why}.`, ref: `${def.source.book}, ${def.name}` });
  }
  return out;
}

// The rules check for a Virtue or Flaw taken more than once. "A Virtue or Flaw may be taken more than once
// only if the description explicitly allows it." (DE line 2898). Those it allows, and how, are in
// data/repeats.ts: some only for another choice each time (Puissant Ability, "You may only take this Virtue
// once for a given Ability"), some no more than so many times (Puissant Art, "twice, for two different Arts").
// A vitki's Puissant Art for a rune is still Puissant Art, so it counts against that Virtue's own limit too.
//
// An old save holding a copy the book does not allow still loads: its effects still count, and the rules
// check names the copy as an error on the Virtues step, with a button that removes it.

import type { GameData } from '../../data';
import { runeByName } from '../../data/hedgeVitkir';
import { REPEATS } from '../../data/repeats';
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

const times = (n: number) => (n === 2 ? 'twice' : `${n} times`);

export function repeatIssues(d: DerivedCharacter, data: GameData): Issue[] {
  const copies = new Map<string, { uid: string; name: string; param: string }[]>();
  const taken = new Map<string, { uid: string }[]>(); // by the Virtue as taken, a rune's Puissant Art among Puissant Art's
  for (const v of d.virtues) {
    if (!v.def) continue;
    const k = copyOf(v.def.id, v.cv.param);
    copies.set(k.id, [...(copies.get(k.id) ?? []), { uid: v.cv.uid, name: v.name, param: k.param }]);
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
      const one = all.every((x) => x.param === all[0].param) ? `|${all[0].param}` : '';
      out.push({ id: `dup-${id}${one}`, code: 'dup', vf: extra.uid, other: `${id}${one}`, severity: 'error', step: 'virtues', message: `${def.name} is taken ${times(all.length)}; it can only be taken once (unless its description says otherwise).`, ref: 'DE p.63' });
      continue;
    }
    const rep = REPEATS[id] ?? {};
    const same = new Map<string, typeof all>();
    for (const x of all) same.set(x.param, [...(same.get(x.param) ?? []), x]);
    for (const [param, xs] of same) {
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
    const most = REPEATS[id]?.most;
    if (!def?.repeatable || most === undefined || all.length <= most) continue;
    out.push({ id: `dup-${id}`, code: 'dup', vf: all[all.length - 1].uid, other: id, severity: 'error', step: 'virtues', message: `${def.name} is taken ${times(all.length)}; the book allows it at most ${times(most)}.`, ref: `${def.source.book}, ${def.name}` });
  }
  return out;
}

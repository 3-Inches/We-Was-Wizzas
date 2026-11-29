// A mason's season on a great building (Hermetic Projects, the Great Tower): Build raises one of the
// covenant's buildings at the mason's pace, in work whose quality the Workshop Total sets; Repair mends a
// damage level or brings shoddy work up to standard. A season's work (seasonWork.ts) done from the Seasons
// page's card (MasonSeasonCard) and by the clock for a living covenant's people (livingSeasons.ts). The
// rules are greatProjects.ts's.

import { tradeScore } from './books';
import type { DerivedCharacter } from './character/derive';
import { buildSeason, buildingWorkQuality, masonProgress, repairSeason } from './greatProjects';
import { masonTold } from './seasonTold';
import type { SeasonWorkFn } from './seasonWork';
import type { Character, Covenant, GreatBuilding } from './types';
import { workshopTotal } from './workshop';
import { uid } from '../util/id';

export const MASON = /mason/i;

/** What is chosen for a mason's season: build or repair, the building (none: a new one, named), enchanted tools. */
export interface MasonChoice {
  kind: 'build' | 'repair';
  /** the building's uid; none, the first; NEW, a new one */
  which: string;
  name: string;
  tools?: number;
}

export const MASON_NEW = '+new';

/** The card's defaults, which the clock keeps: build on the covenant's first building, or begin "The great tower". */
export const MASON_DEFAULTS: MasonChoice = { kind: 'build', which: '', name: 'The great tower' };

/** The season as chosen: the building, the mason's Craft and Workshop Total, the work's quality and pace, and what it would do. */
export function masonPlan(c: Character, d: DerivedCharacter, cov: Covenant, k: MasonChoice) {
  const mason = tradeScore(c, d, MASON);
  const buildings = cov.buildings ?? [];
  const chosen = k.which === MASON_NEW ? undefined : (buildings.find((x) => x.uid === k.which) ?? buildings[0]);
  const b: GreatBuilding = { ...(chosen ?? { uid: '', name: k.name || 'A building', height: 0, weakest: 'standard', latest: 'standard', damage: 0 }), tools: k.tools ?? chosen?.tools ?? 0 };
  const ab = c.abilities.filter((a) => a.abilityId === 'craft-type' && MASON.test(a.param ?? '')).sort((x, y) => (d.abilityByUid.get(y.uid)?.total ?? 0) - (d.abilityByUid.get(x.uid)?.total ?? 0))[0];
  // the Workshop Total: Intelligence + Craft: Mason + the workshop's Innovation and Raw Materials, if it is a mason's
  const ws = c.workshop && c.workshop.abilityUid === ab?.uid ? c.workshop : undefined;
  const wt = workshopTotal({ characteristic: { label: 'Intelligence', value: d.characteristics.Int.value }, ability: { label: 'Craft: Mason', value: mason }, innovation: ws?.innovation ?? 0, rawMaterials: ws?.rawMaterials ?? 0, assistants: [] });
  const quality = buildingWorkQuality(wt.total, mason);
  const p = masonProgress(mason, b.tools ?? 0);
  const result = k.kind === 'build' ? buildSeason(b, mason, quality) : chosen ? repairSeason(chosen) : { text: 'Choose a building to repair.' };
  return { mason, buildings, chosen, b, ab, wt, quality, p, result };
}

export type MasonPlan = ReturnType<typeof masonPlan>;

export const masonTitle = (k: Pick<MasonChoice, 'kind'>, p: Pick<MasonPlan, 'b'>) => `${k.kind === 'build' ? 'Building' : 'Repairs'}: ${p.b.name}`;

/** The season's work, for workSeason: the building raised or mended on the covenant, Craft: Mason's experience, and what Unlog needs. */
export function masonSeasonWork(k: MasonChoice, p: MasonPlan, covName: string): SeasonWorkFn {
  const { chosen, b, ab, result } = p;
  return (_x, cov) => {
    if (!cov || !result.building) return { lines: [], refused: result.text };
    const id = chosen?.uid ?? uid();
    const after = { ...result.building, uid: id };
    cov.buildings = chosen ? (cov.buildings ?? []).map((y) => (y.uid === id ? after : y)) : [...(cov.buildings ?? []), after];
    return {
      lines: [result.text, `Recorded on ${covName || 'the covenant'}.`],
      told: masonTold(k.kind === 'build' ? { work: 'build', building: after.name, feet: after.height - b.height, height: after.height, started: b.height === 0 } : { work: 'repair', building: after.name }),
      gains: ab ? { [`ability:${ab.uid}`]: 2 } : {},
      gainText: ab ? '+2 experience in Craft: Mason' : undefined,
      undo: { building: { covenantId: cov.id, uid: id, before: chosen ? structuredClone(chosen) : undefined } },
    };
  };
}

/**
 * The season the clock works for a mason nobody plays, as the card opens: building, on the covenant's first
 * great building, or a new one, "The great tower", when it has none, with the tools it has. None when the
 * season would raise nothing.
 */
export function masonChosen(c: Character, d: DerivedCharacter, cov: Covenant | undefined) {
  if (!cov || tradeScore(c, d, MASON) <= 0) return undefined;
  const k = MASON_DEFAULTS;
  const p = masonPlan(c, d, cov, k);
  if (!p.result.building) return undefined;
  return { title: masonTitle(k, p), fn: masonSeasonWork(k, p, cov.name) };
}

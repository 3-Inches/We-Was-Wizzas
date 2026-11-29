// A season of holy work (Mythic Judaism, Realms of Power: The Divine): a Major amulet, a golem, a True Name,
// Shinnui Shem, each a season's work (seasonWork.ts) done from the Seasons page's card (HolyWorksCard) and
// by the clock for a living covenant's people (livingSeasons.ts). The rules of the season are holy.ts's
// (workHolySeason); this is the card's work around them.

import type { DerivedCharacter } from './character/derive';
import type { Rng } from './dice';
import { holyMethodsOf, holyPowersOf, holyWorkLabel, holyWorkPlan, holyWorksOpen, workHolySeason, type HolyWork, type HolyWorkKind } from './holy';
import type { AuraState } from './magic';
import { holyWorkTold } from './seasonTold';
import type { SeasonWorkFn } from './seasonWork';
import type { Character } from './types';
import { uid } from '../util/id';

const score = (d: DerivedCharacter, id: string) => d.abilities.filter((a) => a.abilityId === id).reduce((m, a) => Math.max(m, a.total), 0);

/** The Ability a work's Exposure goes to. */
export const HOLY_WORK_ABILITY: Record<HolyWorkKind, string> = { amulet: 'craft-amulets', golem: 'kabbalah', empower: 'kabbalah', trueName: 'merkavah', shinnui: 'gematria' };

/** The level (a being's Might for a True Name) the card sets a new work to unless the player sets another. */
export const HOLY_WORK_TARGET = 10;

export const holyWorkTitle = (w: Pick<HolyWork, 'name'>) => `Holy work: ${w.name}`;

/** A work as the card begins it: its name or the work's own, its level, and an amulet's first Method and Power. */
export function newHolyWork(d: DerivedCharacter, kind: HolyWorkKind, name = '', target = HOLY_WORK_TARGET): HolyWork {
  const w: HolyWork = {
    uid: uid(), kind, progress: 0, seasons: 0,
    name: name.trim() || (kind === 'trueName' ? 'True Name: an angel' : holyWorkLabel(kind)[0].toUpperCase() + holyWorkLabel(kind).slice(1)),
    target: kind === 'golem' ? 0 : kind === 'shinnui' ? 1 : target,
  };
  if (kind === 'amulet') {
    w.method = holyMethodsOf(d)[0]?.id;
    w.power = holyPowersOf(d)[0]?.id;
  }
  if (kind === 'shinnui') w.quality = 10;
  return w;
}

/**
 * A season of the work, for workSeason: the work's progress and seasons, and Merkavah's Fatigue, logged as
 * one change that Unlog takes back whole; a work finished (an amulet made, a golem awakened, a True Name
 * learned) makes the season final. With `begun`, the season begins the work first, and Unlog takes it off.
 */
export function holyWorkSeason(d: DerivedCharacter, w: HolyWork, aura: AuraState | undefined, o: { finish?: boolean; begun?: boolean; rng?: Rng } = {}): SeasonWorkFn {
  return (x) => {
    if (o.begun) x.holy = { ...(x.holy ?? {}), works: [...(x.holy?.works ?? []), structuredClone(w)] };
    const fatigue = x.longTermFatigueLost;
    const out = workHolySeason(x, d, w.uid, aura, { finish: o.finish, rng: o.rng });
    const after = x.holy?.works?.find((y) => y.uid === w.uid);
    const spent = x.longTermFatigueLost - fatigue;
    return {
      lines: out,
      // the name the player gave it, not the default the card set ("A Major amulet")
      told: holyWorkTold(w.kind, w.name.toLowerCase() === holyWorkLabel(w.kind).toLowerCase() ? undefined : w.name, !!after?.done),
      made: after?.done ? w.name : undefined,
      undo: { ...(o.begun ? { holyBegun: w.uid } : { holyWork: structuredClone(w) }), ...(spent > 0 ? { fatigue: spent } : {}) },
    };
  };
}

/** A season of this work would bring something: points, the golem's body, the rite of Shinnui Shem, or an obsessed season owed. */
const worthWorking = (d: DerivedCharacter, w: HolyWork, aura: AuraState | undefined) =>
  w.obsessed || (w.kind === 'golem' && !w.bodyFormed) || w.kind === 'shinnui' || holyWorkPlan(d, w, aura).gain > 0;

/**
 * The season of holy work the clock works for one nobody plays. A work under way, the first in the card's
 * list a season would bring something to (a season Merkavah's obsession binds first); a golem is awakened
 * (the card's "Last season") once this season's points bring its Might to Kabbalah × 5, past which no
 * season adds. Else the first the card offers to begin of a Major amulet and a golem, one of its kind not under way, with
 * the card's defaults (level 10, the first Method and Power). Empowering a golem needs one awakened; a True
 * Name needs the being, and Shinnui Shem severs every Arcane Connection to the old name: those only a player
 * begins.
 */
export function holyChosen(c: Character, d: DerivedCharacter, aura: AuraState | undefined, rng?: Rng) {
  const works = (c.holy?.works ?? []).filter((w) => !w.done);
  const under = works.find((w) => w.obsessed) ?? works.find((w) => worthWorking(d, w, aura));
  if (under) {
    const finish = under.kind === 'golem' && !!under.bodyFormed && under.progress + holyWorkPlan(d, under, aura).gain >= 5 * score(d, 'kabbalah');
    return { title: holyWorkTitle(under), ability: HOLY_WORK_ABILITY[under.kind], fn: holyWorkSeason(d, under, aura, { finish, rng }) };
  }
  for (const kind of holyWorksOpen(d).filter((k) => (k === 'amulet' || k === 'golem') && !works.some((w) => w.kind === k))) {
    const w = newHolyWork(d, kind);
    if (worthWorking(d, w, aura)) return { title: holyWorkTitle(w), ability: HOLY_WORK_ABILITY[kind], fn: holyWorkSeason(d, w, aura, { begun: true, rng }) };
  }
  return undefined;
}

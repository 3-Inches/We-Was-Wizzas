// A season in the folk witch's kitchen (Hedge Magic, Revised Edition, Chapter Three: a brew of potions, a
// fetish, a curse woven, vis drawn from the aura, a longevity ritual, a familiar bound), each a season's
// work (seasonWork.ts), done from the Seasons page's card (KitchenCard, FolkWitchPart.tsx) and by the
// clock for a living covenant's people (livingSeasons.ts). The kitchen's own rules are in folkWitch.ts.

import { WITCH_CURSES, WITCH_FETISHES, WITCH_HEALING } from '../data/hedgeFolkWitch';
import type { Art } from '../data';
import type { DerivedCharacter } from './character/derive';
import { familiarBinding, firstKitchenWork, kitchenAbility, kitchenPowers, kitchenSeason, kitchenVisArts, kitchenWorks, potionAbility, witchCastingScore, witchPowers, type KitchenWork } from './folkWitch';
import { bestFirst } from './firstChoice';
import type { AuraState } from './magic';
import { kitchenTold } from './seasonTold';
import type { SeasonWorkFn } from './seasonWork';
import type { Character, Covenant, Season } from './types';
import { artsText, putInto, spendFrom, visInPlaces, visSource, type VisSource } from './vis';
import { uid } from '../util/id';

const score = (d: DerivedCharacter, id: string) => d.abilities.filter((a) => a.abilityId === id).reduce((m, a) => Math.max(m, a.total), 0);

/** The effects a power can be aimed at, with their Ease Factors and vis: the curses, the healing table, or one Ease Factor typed in. */
export function witchEffects(power: string): { label: string; ease: number; vis: number }[] {
  if (power === 'witch-cursing') return WITCH_CURSES.map((c) => ({ label: `Curse of ${c.name} (${c.ease})`, ease: c.ease, vis: 0 }));
  if (power === 'witch-healing' || power === 'animal-healing') {
    return WITCH_HEALING.flatMap((r) => [
      { label: `${r.wound} (${r.ease}, ${r.woundVis} vis)`, ease: r.ease, vis: r.woundVis },
      { label: `Fatigue: ${r.fatigue} (${r.ease}, ${r.fatigueVis} vis)`, ease: r.ease, vis: r.fatigueVis },
    ]);
  }
  if (power === 'witch-flight') return [{ label: 'Take to the air (9)', ease: 9, vis: 0 }];
  // the core book's Ease Factors for the powers the folk witch chapter sends there (DE: Dowsing, Second Sight, Shapeshifter)
  if (power === 'dowsing') {
    return [
      { label: 'Something common, like water, within 25 paces (9)', ease: 9, vis: 0 },
      { label: 'Something rarer or farther, like gold within 100 paces (15)', ease: 15, vis: 0 },
    ];
  }
  if (power === 'shapeshifter') return [{ label: 'Change shape, or change back (9)', ease: 9, vis: 0 }];
  if (power === 'second-sight') {
    return [1, 2, 3, 4, 5, 6].map((m) => ({ label: `Through an illusion of magnitude ${m}: Might ${5 * m - 4}–${5 * m}, or a level ${5 * m} spell (${6 + m})`, ease: 6 + m, vis: 0 }));
  }
  return [];
}

export const KITCHEN_TITLES: Record<KitchenWork, string> = { brew: 'a brew of potions', fetish: 'a fetish', curse: 'a curse woven', vis: 'vis from the aura', longevity: 'a longevity ritual', familiar: 'a familiar bound' };

/** The season log entry's title for a season in the kitchen. */
export const kitchenTitle = (w: KitchenWork) => `Witch's kitchen: ${KITCHEN_TITLES[w]}`;

/** What is chosen for a season in the kitchen: the card's controls. */
export interface KitchenChoice {
  work: KitchenWork;
  /** the power (its id); her best for the work when none is chosen */
  power: string;
  /** which of the power's effects (witchEffects) */
  ei: number;
  /** a note: the potion's effect, the fetish's, or the animal */
  what: string;
  /** a potion Lab Text's level */
  labText: number;
  /** a familiar's help: its Intelligence + Folk Witch Magic Theory */
  familiar: number;
  /** the familiar's Size and Magic Might */
  size: number;
  might: number;
  /** which of WITCH_CURSES, and its target */
  curse: number;
  target: string;
}

/** The card's defaults, which the clock keeps for one nobody plays. */
export const KITCHEN_DEFAULTS: KitchenChoice = { work: 'brew', power: '', ei: 0, what: '', labText: 0, familiar: 0, size: -4, might: 0, curse: 0, target: '' };

/** The work and power as chosen, and the vis they take: what the card needs before it knows where the vis is. */
export function kitchenPick(c: Character, d: DerivedCharacter, k: Pick<KitchenChoice, 'work' | 'power'>) {
  const powers = witchPowers(c, d);
  const works = kitchenWorks(c, powers);
  const w: KitchenWork | undefined = works.includes(k.work) ? k.work : works[0];
  const pickFrom = w ? kitchenPowers(w, powers) : [];
  // the power chosen if it serves this work, else her best that does
  const p = pickFrom.find((x) => x.id === k.power) ?? bestFirst(pickFrom, (x) => x.score)[0];
  const visArts: Art[] = w ? kitchenVisArts(w, p?.id) : [];
  return { powers, works, w, pickFrom, p, visArts };
}

export type KitchenPick = ReturnType<typeof kitchenPick>;

/** A season in the kitchen as chosen: what it will do, and why it cannot be worked as set when it cannot. */
export function kitchenPlan(c: Character, d: DerivedCharacter, aura: AuraState | undefined, k: KitchenChoice, pick: KitchenPick, src: VisSource, year: number, season: Season, busy = false) {
  const { w, p, visArts } = pick;
  const fwmt = score(d, 'folk-witch-magic-theory');
  const effects = p ? witchEffects(p.id) : [];
  const eff = effects[Math.min(k.ei, effects.length - 1)];
  const kk = WITCH_CURSES[k.curse];
  const ks = kitchenSeason(c, d, aura, w ?? 'vis', p?.id, { have: src.have, effectVis: eff?.vis ?? 0, labText: k.labText, familiar: k.familiar });
  const { lt, seasonLimit, brew: b, need, drawn } = ks;
  const curseScore = witchCastingScore(c, d, 'witch-cursing', aura);
  const text = (): string => {
    switch (w) {
      case 'brew':
        return p ? `Brew Potency ${lt.total}: ${b.doses} of ${b.maxDoses} doses for ${b.vis} pawns (a pawn a dose${eff?.vis ? ` + ${eff.vis} for the effect` : ''}; a season uses up to ${seasonLimit}). Drunk: the potency + a stress die${['animal-ken', 'second-sight', 'dowsing', 'witch-flight'].includes(p.id) ? `, or the Ability at ${potionAbility(lt.total).score}` : ''}.` : '';
      case 'fetish':
        return p ? `${WITCH_FETISHES[p.id].name[0].toUpperCase()}${WITCH_FETISHES[p.id].name.slice(1)} for ${p.name}, for a pawn of ${WITCH_FETISHES[p.id].vis} vis.` : '';
      case 'curse':
        return `The curse of ${kk.name} (${kk.ease}): a fabric woven with an Arcane Connection to its target, penetrating all season. It is complete when the season ends, and is rolled then, in Resolve: Casting Score ${curseScore.total} + a stress die against ${kk.ease}.`;
      case 'vis':
        return drawn ? `${drawn} pawn${drawn === 1 ? '' : 's'} of Vim vis from the aura (a tenth of the Lab Total, rounded up).` : `No vis from the aura: a tenth of the Lab Total, rounded up, and it is ${lt.total}.`;
      case 'longevity':
        return `A longevity ritual for the witch alone: +${Math.ceil(lt.total / 5)} to Aging rolls (the Healing Lab Total ÷ 5, as for magi), for ${need} pawns of vis (a pawn for every five years of age).`;
      case 'familiar':
        return lt.total > familiarBinding(k.size, k.might) ? `The animal is bound (the Lab Total beats ${familiarBinding(k.size, k.might)}).` : `The Lab Total must beat ${familiarBinding(k.size, k.might)} (10 + Size + Might).`;
      default:
        return '';
    }
  };
  // why the season cannot be worked as set, said beside the button
  const why =
    busy ? `${season} ${year} is already spent.`
    : ks.blocked === 'no-dose' ? (src.have ? `Too little vis for a dose and the effect (${(eff?.vis ?? 0) + 1} pawns).` : `No ${artsText(visArts)} vis in ${src.place === 'purse' ? 'the purse' : 'the covenant’s stores'}.`)
    : ks.blocked === 'no-vis' ? 'It would draw no vis: the Lab Total must be above 0.'
    : ks.blocked === 'over-limit' ? `It needs ${need} pawns, more than the ${seasonLimit} a season in the kitchen allows (twice Folk Witch Magic Theory).`
    : w === 'curse' && !k.target.trim() ? 'Name the target, to whom the witch holds an Arcane Connection.'
    : need ? src.short(need) : undefined;
  return { ...ks, fwmt, effects, eff, curse: kk, curseScore, text: text(), why };
}

export type KitchenPlan = ReturnType<typeof kitchenPlan>;

/** The season's work, for workSeason: its vis spent from `src`, vis drawn put into `dest`, what it made. */
export function kitchenSeasonWork(d: DerivedCharacter, k: KitchenChoice, pick: KitchenPick, plan: KitchenPlan, src: VisSource, dest: Pick<VisSource, 'place'>, year: number, season: Season): SeasonWorkFn {
  const { w, p } = pick;
  const { lt, brew: b, need, drawn, eff, curse: kk, curseScore } = plan;
  const what = k.what;
  const target = k.target;
  return (x, cov, entryUid) => {
    const out = [`${plan.text} Lab Total ${lt.total}.`];
    let spent: Art[] = [];
    if (need) {
      const r = spendFrom(x, cov, src.place, src.arts, need);
      if (!r.ok) return { lines: [], refused: r.text };
      out.push(r.text);
      spent = [...new Set(r.taken.map((v) => v.art))];
    }
    if (drawn) out.push(putInto(x, cov, dest.place, 'Vi', drawn));
    const things = [...(x.folkWitch?.things ?? [])];
    let made: string | undefined;
    if (w === 'brew' && p && b.doses) {
      const name = `${p.name} potion${eff ? `: ${eff.label.replace(/ \(.*/, '')}` : what.trim() ? `: ${what.trim()}` : ''}`;
      things.push({ uid: uid(), kind: 'potion', power: p.id, name, potency: lt.total, doses: b.doses, effect: eff?.label ?? what.trim(), madeYear: year });
      made = `${b.doses} dose${b.doses === 1 ? '' : 's'} of ${name}`;
    }
    if (w === 'fetish' && p) {
      things.push({ uid: uid(), kind: 'fetish', power: p.id, name: `${WITCH_FETISHES[p.id].name}${what.trim() ? ` (${what.trim()})` : ''}`, madeYear: year });
      made = WITCH_FETISHES[p.id].name;
    }
    if (w === 'longevity') {
      if (Math.ceil(lt.total / 5) > (x.longevity?.lapsedYear ? 0 : (x.longevity?.bonus ?? 0))) x.longevity = { labTotal: lt.total, bonus: Math.ceil(lt.total / 5), extraVis: 0, createdYear: year, createdBy: x.name };
      made = 'a longevity ritual';
    }
    const bound = lt.total > familiarBinding(k.size, k.might);
    if (w === 'familiar' && bound) made = 'a familiar bound';
    x.folkWitch = { ...(x.folkWitch ?? {}), things };
    if (w === 'curse') {
      x.folkWitch.curse = { name: kk.name, ease: kk.ease, target: target.trim(), score: curseScore.total, auraBotch: curseScore.auraBotch, penetration: score(d, 'penetration'), year, season, entryUid };
      out.push('Roll it in Resolve, at the top of the Seasons page, when the season ends.');
    }
    const told = kitchenTold(
      w === 'brew' ? { work: 'brew', power: p?.name ?? 'witch’s', doses: p ? b.doses : 0, pawns: need, vis: artsText(spent.length ? spent : src.arts) }
      : w === 'fetish' ? { work: 'fetish', fetish: p ? WITCH_FETISHES[p.id].name : 'a fetish', power: p?.name ?? 'a power' }
      : w === 'curse' ? { work: 'curse', curse: kk.name, target: target.trim() }
      : w === 'vis' ? { work: 'vis', pawns: drawn }
      : w === 'longevity' ? { work: 'longevity' }
      : { work: 'familiar', bound },
    );
    return { lines: out, made, told };
  };
}

/** The Ability a season in the kitchen gives its Exposure in. */
export const kitchenExposure = (w: KitchenWork, power: string | undefined) => kitchenAbility(w, power) ?? 'folk-witch-magic-theory';

/**
 * The season in the kitchen the card opens on, for one nobody plays: the first work she can do with the vis
 * to hand, with her best power for it (firstKitchenWork, which never opens on a curse, as a curse needs a
 * target named), its vis from the fuller of the purse and the stores, and the card's other defaults.
 */
export function kitchenChosen(c: Character, d: DerivedCharacter, cov: Covenant | undefined, aura: AuraState | undefined, year: number, season: Season) {
  const first = firstKitchenWork(c, d, aura, (arts) => Math.max(...Object.values(visInPlaces(c, cov, arts))), (id) => witchEffects(id)[0]?.vis ?? 0);
  if (!first) return undefined;
  const k: KitchenChoice = { ...KITCHEN_DEFAULTS, work: first.work, power: first.power ?? '' };
  const pick = kitchenPick(c, d, k);
  if (!pick.w) return undefined;
  const src = visSource(c, cov, pick.visArts);
  const plan = kitchenPlan(c, d, aura, k, pick, src, year, season);
  if (plan.why) return undefined;
  return { title: kitchenTitle(pick.w), ability: kitchenExposure(pick.w, pick.p?.id), fn: kitchenSeasonWork(d, k, pick, plan, src, visSource(c, cov, ['Vi']), year, season) };
}

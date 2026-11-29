// A season of an elementalist's Refining (Hedge Magic, Revised Edition, Chapter Two: the longevity potion,
// a potion that raises a Characteristic, vis extracted from an aura or moved, a being's Might restored or
// drained), each a season's work (seasonWork.ts), done from the Seasons page's card (RefiningCard,
// ElementalPart.tsx) and by the clock for a living covenant's people (livingSeasons.ts). The elementalist's
// own rules are in elementalMagic.ts.

import { ELEMENTS, type ElementId, type ElementalType } from '../data/hedgeElemental';
import { ARTS, ART_NAMES, CHAR_NAMES, type Art } from '../data';
import type { DerivedCharacter } from './character/derive';
import {
  POTION_CHARACTERISTICS, characteristicPotion, elementVisArt, elementalArts, elementalTotal, elementalVisLimit, formFor, longevityPotion, moveVis, potionVisOk, refineMight, refiningExtraction, refiningVisArts, type MightRelation,
} from './elementalMagic';
import type { AuraState } from './magic';
import { refiningTold } from './seasonTold';
import type { SeasonWorkFn } from './seasonWork';
import type { Character, Covenant, Season } from './types';
import { putInto, spendFrom, visSource, type VisSource } from './vis';

export type RefineWork = 'longevity' | 'characteristic' | 'extract' | 'move' | 'might' | 'other';

/** What is chosen for a season of Refining: the card's controls. */
export interface RefiningChoice {
  /** the type of elemental magic; the first the elementalist has when none is chosen */
  type: ElementalType | '';
  /** the elements chosen; the first Form when none is */
  els: ElementId[];
  work: RefineWork;
  /** the pawns to move */
  pawns: number;
  /** the being's Might, its Might Points now, its element against the elementalist's, and to drain another's */
  might: number;
  pool: number;
  relation: MightRelation;
  drainOther: boolean;
  /** a theurgist's target's realm, by its Lore */
  realmLore: string;
  /** a physician's potion for another, and the drinker's age */
  forOther: boolean;
  otherAge: number;
  /** a potion's Characteristic, and the drinker's score now */
  charac: string;
  current: number;
}

/** The card's defaults, which the clock keeps for one nobody plays (the elements: the first Form). */
export const REFINING_DEFAULTS: RefiningChoice = { type: '', els: [], work: 'longevity', pawns: 5, might: 10, pool: 10, relation: 'own', drainOther: false, realmLore: 'magic-lore', forOther: false, otherAge: 30, charac: '', current: 0 };

/** The elements the card opens on: the first Form. */
export const refiningElements = (c: Character, d: DerivedCharacter): ElementId[] => {
  const f = elementalArts(c, d).forms[0];
  return f ? [f.id] : [];
};

/** The type and the vis a season of Refining takes, as chosen: what the card needs before it knows where the vis is. */
export function refiningPick(c: Character, d: DerivedCharacter, k: Pick<RefiningChoice, 'type' | 'els' | 'work'>) {
  const arts = elementalArts(c, d);
  const refining = arts.techniques.find((t) => t.id === 'refining');
  const ty: ElementalType = (refining && k.type && refining.types.includes(k.type) ? k.type : refining?.types[0]) ?? 'Philosophical';
  const elArt = elementVisArt(k.els[0] ?? 'air');
  // a potion takes the Forms of the elementalist's elements; moved vis may be of any Art
  const visArts: Art[] = k.work === 'move' ? [elArt, ...ARTS.filter((a) => a !== elArt)] : refiningVisArts(arts.forms.map((f) => f.id), ty);
  return { arts, refining, ty, elArt, visArts };
}

export type RefiningPick = ReturnType<typeof refiningPick>;

/** The season log entry's title for a season of Refining. */
export const refiningTitle = (work: RefineWork) => `Elemental refining: ${work === 'longevity' ? 'a longevity potion' : work === 'characteristic' ? 'a potion of vigor' : work === 'extract' ? 'vis from the aura' : work === 'move' ? 'moving vis' : work === 'might' ? 'a being’s Might' : 'a refining'}`;

/** A season of Refining as chosen: what it will do, and why it cannot be refined as set when it cannot. */
export function refiningPlan(c: Character, d: DerivedCharacter, aura: AuraState | undefined, k: RefiningChoice, pick: RefiningPick, src: VisSource, year: number, season: Season, busy = false) {
  const { arts, ty, elArt } = pick;
  const { work, els, pawns, might, pool, relation, drainOther, realmLore, forOther, otherAge, charac, current } = k;
  // the longevity potion takes the lowest Form as a requisite
  const potionEls = work === 'longevity' ? arts.forms.map((f) => f.id) : els;
  // a theurgist adds the Lore of the target's realm
  const tot = elementalTotal(c, d, 'refining', potionEls, aura, { type: ty, realmLore: ty === 'Theurgical' && work !== 'longevity' ? realmLore : undefined });
  const el = ELEMENTS.find((e) => e.id === els[0]);
  const opposed = el && ELEMENTS.find((e) => e.id === el.opposes);
  const others = el && ELEMENTS.filter((e) => e.id !== el.id && e.id !== el.opposes);
  // the vis moved is of one Art, chosen: the element's own arrives whole, another's at half
  const moving = work === 'move' && src.arts.length === 1 ? src.arts[0] : undefined;
  const same = moving === elArt;
  // a physician makes the potions for another too: the vis follows the drinker's age
  const other = ty === 'Medicinal' && (forOther || work === 'characteristic');
  const age = other ? otherAge : c.age;
  const potion = longevityPotion(tot.total, age);
  const chars = el ? POTION_CHARACTERISTICS[el.id] : [];
  const ch = (chars as string[]).includes(charac) ? charac : chars[0];
  const cp = characteristicPotion(tot.total, formFor(c, d, els).value, current, age);
  const visLimit = elementalVisLimit(d);
  const potionShort = (work === 'longevity' || work === 'characteristic') && !potionVisOk(d, potion.vis);
  const signed = (n: number) => (n > 0 ? `+${n}` : String(n));
  const result = (): string => {
    switch (work) {
      case 'longevity':
        return `A longevity potion${other ? ' for another' : ''}: +${potion.bonus} to Aging rolls until a crisis, for ${potion.vis} pawns of vis (the drinker's age ${age} ÷ 5).`;
      case 'characteristic':
        return `A potion for a year: ${ch ? CHAR_NAMES[ch as keyof typeof CHAR_NAMES] : 'a Characteristic'} ${signed(current)} → ${signed(cp.result)} (+${cp.bonus}, the total ÷ 5, but no higher than ${signed(cp.cap)}, half the Form). ${cp.vis} pawns of vis (the drinker's age ${age} ÷ 5).`;
      case 'extract':
        if (aura?.realm !== 'Magic') return 'No vis: it is drawn only from a magical aura, and this one is not.';
        return refiningExtraction(tot.total)
          ? `${refiningExtraction(tot.total)} pawn${refiningExtraction(tot.total) === 1 ? '' : 's'} of ${ELEMENTS.find((e) => e.id === els[0])?.hermetic ?? 'the element’s'} vis drawn from the aura (the Refining Total ÷ 10).`
          : `No vis from the aura: a pawn for each full 10 of the Refining Total, and it is ${tot.total}.`;
      case 'move': {
        const m = moveVis(tot.total, pawns, same);
        return m.ok ? `${pawns} pawns${moving ? ` of ${ART_NAMES[moving]}` : ''} moved; ${m.arrive} arrive as ${ART_NAMES[elArt]} vis${same ? '' : ', half the rest lost'}.` : `Too weak: moving ${pawns} pawns needs ${5 * pawns}.`;
      }
      case 'might': {
        const r = refineMight(tot.total, might, relation, { drain: drainOther, pool });
        if (!r.points) return `The total must beat the being’s Might (${might})${relation === 'other' ? ' by 2 or more' : ''}.`;
        return `${r.changed} Might Points ${r.drain ? 'drained' : 'restored'}${relation === 'other' ? ' (half the excess: another element)' : ''}${r.points > r.changed ? `; ${r.points - r.changed} more ${r.drain ? 'than it had' : 'than its pool holds'}` : ''}. ${r.vis ? `${r.vis} pawn${r.vis === 1 ? '' : 's'} of ${el?.hermetic ?? 'the element’s'} vis form${r.vis === 1 ? 's' : ''} in the material it animates.` : 'No vis forms.'}`;
      }
      default:
        return 'Another refining of the type, as the troupe rules.';
    }
  };
  const potionVis = work === 'longevity' ? potion.vis : work === 'characteristic' ? cp.vis : 0;
  const need = potionVis || (work === 'move' ? pawns : 0);
  // vis is extracted "from a magical aura" only (Hedge Magic, line 1324)
  const drawn = work === 'extract' && aura?.realm === 'Magic' ? refiningExtraction(tot.total) : 0;
  const moved = work === 'move' ? moveVis(tot.total, pawns, same) : undefined;
  // why the season cannot be refined as set, said beside the button
  const why =
    busy ? `${season} ${year} is already spent.`
    : work !== 'longevity' && !els.length ? 'Choose the element.'
    : work === 'extract' && !drawn ? (aura?.realm !== 'Magic' ? 'It would draw no vis: the aura is not magical.' : 'It would draw no vis: the Refining Total must be 10 or more.')
    : potionShort ? `The potion needs ${potion.vis} pawns, but an elementalist can spend only ${visLimit} (the Elementalist Forms added together).`
    : work === 'move' && !moving ? 'Choose the vis to move (Of).'
    : work === 'move' && !moved?.ok ? `Moving ${pawns} pawns needs a Refining Total of ${5 * pawns}.`
    : need ? src.short(need) : undefined;
  const works: [RefineWork, string][] = [
    ['longevity', 'a longevity potion'],
    ...(ty === 'Medicinal' ? ([['characteristic', 'a potion that raises a Characteristic']] as [RefineWork, string][]) : []),
    ...(ty === 'Philosophical' ? ([['extract', 'vis from the aura'], ['move', 'moving vis']] as [RefineWork, string][]) : []),
    ...(ty === 'Theurgical' || ty === 'Philosophical' ? ([['might', 'a being’s Might']] as [RefineWork, string][]) : []),
    ['other', 'another refining'],
  ];
  return { tot, el, opposed, others, moving, same, other, age, potion, chars, ch, cp, text: result(), need, drawn, moved, why, works };
}

export type RefiningPlan = ReturnType<typeof refiningPlan>;

/** The season's work, for workSeason: its vis spent from `src`, vis drawn put into `dest`, the potion made. */
export function refiningSeasonWork(k: RefiningChoice, pick: RefiningPick, plan: RefiningPlan, src: VisSource, dest: Pick<VisSource, 'place'>, year: number): SeasonWorkFn {
  const { ty, elArt } = pick;
  const { work, pawns, might, relation, drainOther, pool } = k;
  const { tot, el, other, potion, ch, need, drawn, moved } = plan;
  return (x, cov) => {
    const out = [`Refining (${ty}): total ${tot.total}. ${plan.text}`];
    if (need) {
      const r = spendFrom(x, cov, src.place, src.arts, need);
      if (!r.ok) return { lines: [], refused: r.text };
      out.push(r.text);
    }
    if (drawn) out.push(putInto(x, cov, dest.place, elArt, drawn));
    if (moved?.ok) out.push(putInto(x, cov, src.place, elArt, moved.arrive));
    // the potion stands as the longevity ritual, unless the one already taken is better
    const kept = !!x.longevity && !x.longevity.lapsedYear && x.longevity.bonus >= potion.bonus;
    if (work === 'longevity' && !other && !kept && potion.bonus > 0) x.longevity = { labTotal: tot.total, bonus: potion.bonus, extraVis: 0, createdYear: year, createdBy: 'an elementalist’s longevity potion' };
    if (work === 'longevity' && other) out.push('Give the potion to its drinker and note it on their sheet.');
    if (work === 'characteristic') out.push('Note the potion on the drinker’s sheet.');
    if (work === 'longevity' && !other && potion.bonus > 0) out.push(kept ? 'The longevity ritual already taken is as good or better, and is kept.' : 'The potion is on the sheet as the character’s longevity ritual.');
    const mightDone = work === 'might' ? refineMight(tot.total, might, relation, { drain: drainOther, pool }) : undefined;
    const told = refiningTold(
      work === 'longevity' ? { work, forOther: other }
      : work === 'characteristic' ? { work, characteristic: ch ? CHAR_NAMES[ch as keyof typeof CHAR_NAMES] : '' }
      : work === 'extract' ? { work, pawns: drawn, art: el?.hermetic ?? 'the element’s' }
      : work === 'move' ? { work, pawns, arrive: moved?.arrive ?? 0, art: ART_NAMES[elArt] }
      : work === 'might' ? { work, points: mightDone?.changed ?? 0, drain: !!mightDone?.drain }
      : { work: 'other' },
    );
    return { lines: out, told, made: work === 'longevity' ? 'a longevity potion' : work === 'characteristic' ? 'a potion of vigor' : undefined };
  };
}

/**
 * The works the clock takes up for one nobody plays, in the card's order: a longevity potion for
 * themselves (not when the longevity ritual they have is as good: the card says it is kept, and the vis
 * would be spent for nothing), and vis drawn from a magical aura. The others need what only a player
 * names: another drinker, a being and its Might, the vis to move, or what the troupe rules.
 */
const CLOCK_WORKS: RefineWork[] = ['longevity', 'extract'];

/** The season of Refining the clock works for one nobody plays: the first of CLOCK_WORKS that can be done, with the card's defaults. */
export function refiningChosen(c: Character, d: DerivedCharacter, cov: Covenant | undefined, aura: AuraState | undefined, year: number, season: Season) {
  const els = refiningElements(c, d);
  if (!els.length) return undefined;
  for (const work of CLOCK_WORKS) {
    const k: RefiningChoice = { ...REFINING_DEFAULTS, els, work };
    const pick = refiningPick(c, d, k);
    if (!pick.refining) return undefined;
    const src = visSource(c, cov, pick.visArts);
    const plan = refiningPlan(c, d, aura, k, pick, src, year, season);
    if (!plan.works.some(([w]) => w === work) || plan.why) continue;
    if (work === 'longevity' && (plan.other || !plan.potion.bonus || (c.longevity && !c.longevity.lapsedYear && c.longevity.bonus >= plan.potion.bonus))) continue;
    return { title: refiningTitle(work), ability: 'elemental-refining', fn: refiningSeasonWork(k, pick, plan, src, visSource(c, cov, [pick.elArt]), year) };
  }
  return undefined;
}

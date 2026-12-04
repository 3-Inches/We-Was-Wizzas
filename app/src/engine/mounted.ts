// Fighting from horseback and the battlefield's situations (Lords of Men, Mounted Combat, line 5375,
// and Battlefield Situations, line 5555), as modifiers to the combat rolls the core rules make (DE,
// Combat). Without Lords of Men in the saga, the core book's one line on mounted combat applies (DE
// line 16929): Ride, to a maximum of +3, to Attack and Defense.

import type { HorseDef } from '../data/horses';
import { defaultRng, stressDie, type Rng, type StressResult } from './dice';
import type { WoundLevel } from './rolls';

/** A horse's training (LoM line 5406): a palfrey is controlled in combat by a rider with Ride 3 or more (line 2428). */
export function horseTrained(horse: HorseDef | undefined, ride: number): boolean {
  if (!horse) return false;
  return horse.trained === 'ride3' ? ride >= 3 : horse.trained;
}

export interface MountedBonus {
  atk: number;
  dfn: number;
  /** what applies and why, in a line */
  text: string;
}

/**
 * The bonus for fighting mounted. "A mounted character gains a situational bonus to both Defense and
 * melee Attacks equal to his Ride skill or +3, whichever is less. The Attack bonus applies to melee
 * attacks only" (LoM line 5381; missiles, line 5474). "The rider of an untrained mount does not gain the
 * situational bonus" (line 5410). The core book gives the bonus to every Attack, on any horse (DE line 16929).
 */
export function mountedBonus(o: { ride: number; horse?: HorseDef; lom: boolean; missile: boolean }): MountedBonus {
  const b = Math.max(0, Math.min(3, o.ride));
  if (!o.lom) return { atk: b, dfn: b, text: `Ride ${o.ride}, at most +3, to Attack and Defense (core rules).` };
  if (o.horse && !horseTrained(o.horse, o.ride))
    return {
      atk: 0,
      dfn: 0,
      text:
        o.horse.trained === 'ride3'
          ? `A palfrey is controlled in combat only by a rider with Ride 3 or more, so no bonus, and it panics when engaged in melee.`
          : `${o.horse.name.replace(/ \(.*/, '')} is not trained for battle: no bonus, and it panics when engaged in melee.`,
    };
  return { atk: o.missile ? 0 : b, dfn: b, text: `Ride ${o.ride}, at most +3, to Defense${o.missile ? ' (not to a missile Attack)' : ' and to melee Attacks'}.` };
}

export type Gait = 'still' | 'trot' | 'canter' | 'gallop';

/** Effects of Mounted Movement (LoM line 5437): the missile penalty, the fall's bonus over the horse's Size, the extended action's Ease Factor, and the optional Defense bonus. */
export const GAITS: { id: Gait; label: string; missile: number; fall: number; ease: number; dfn: number }[] = [
  { id: 'still', label: 'Standing still', missile: 0, fall: 0, ease: 0, dfn: 0 },
  { id: 'trot', label: 'Walk or trot', missile: -1, fall: 2, ease: 6, dfn: 1 },
  { id: 'canter', label: 'Canter', missile: -3, fall: 4, ease: 9, dfn: 3 },
  { id: 'gallop', label: 'Gallop', missile: -6, fall: 6, ease: 12, dfn: 6 },
];
export const gaitOf = (g: Gait) => GAITS.find((x) => x.id === g) ?? GAITS[0];

export interface MountedRoll {
  /** to add to the line's Attack and Defense */
  atk: number;
  dfn: number;
  /** more Defense against a missile only (Option: Defensive Bonus for Moving Horses, line 5518) */
  dfnMissile: number;
  /** a charge this round: the charge forbids exertion (line 5422) */
  charging: boolean;
  noExertion: boolean;
  /** the rider of a panicked horse can't attack, except to finish a charge (line 5516) */
  noAttack: boolean;
  parts: { label: string; atk?: number; dfn?: number }[];
  notes: string[];
}

/**
 * A rider's rolls this round. The charge adds the Combat Ability to Attack, the horse (not the rider)
 * spending a Fatigue level, and the rider may not exert that round (line 5420 to 5422); it is a melee
 * attack, or one with "a hand-hurled weapon such as a javelin or throwing axe, but not with a bow, sling,
 * or crossbow" (line 5235), and "can't cross difficult terrain and still get the Attack bonus" (line
 * 5424). Shooting from a moving horse takes the gait's penalty (line 5472). A horse with a Heavy Wound
 * "cannot charge or move faster than a trot" (line 5499); one Incapacitated or killed "falls instantly"
 * (line 5500), and its rider fights on foot. "Horses untrained for battle panic whenever they are engaged
 * in melee" (line 5504), and "Except in the case of a mounted charge, the rider of a panicked horse can't
 * attack" (line 5516).
 */
export function mountedRoll(o: {
  ride: number;
  horse?: HorseDef;
  lom: boolean;
  missile: boolean;
  /** a hand-hurled weapon (the Thrown Weapon Ability), which may charge */
  thrown?: boolean;
  abilityScore: number;
  gait: Gait;
  charge: boolean;
  movingDefense: boolean;
  heavyWound?: boolean;
  /** the horse is Incapacitated or dead */
  down?: 'incapacitated' | 'dead';
  panicked?: boolean;
}): MountedRoll {
  if (o.down)
    return {
      atk: 0,
      dfn: 0,
      dfnMissile: 0,
      charging: false,
      noExertion: false,
      noAttack: false,
      parts: [],
      notes: [`The horse is ${o.down === 'dead' ? 'dead' : 'Incapacitated'} and has fallen: no bonus for being mounted, and no charge. They fight on foot.`],
    };
  const b = mountedBonus(o);
  const parts: MountedRoll['parts'] = [{ label: 'Mounted', atk: b.atk, dfn: b.dfn }];
  const notes = [b.text];
  let atk = b.atk;
  const g = gaitOf(o.heavyWound && (o.gait === 'canter' || o.gait === 'gallop') ? 'trot' : o.gait);
  if (o.lom && o.missile && g.missile) {
    atk += g.missile;
    parts.push({ label: `Shooting at a ${g.label.toLowerCase()}`, atk: g.missile });
  }
  const charge = o.lom && o.charge && (!o.missile || !!o.thrown) && !o.heavyWound;
  if (charge) {
    atk += o.abilityScore;
    parts.push({ label: 'Charge (the Combat Ability)', atk: o.abilityScore });
    notes.push('The horse, not the rider, spends a Fatigue level. No exertion this round, and no charge across difficult terrain.');
  } else if (o.lom && o.charge && o.heavyWound) notes.push('A horse with a Heavy Wound cannot charge or go faster than a trot.');
  const untrainedInMelee = o.lom && !!o.horse && !horseTrained(o.horse, o.ride) && !o.missile;
  const panicked = o.lom && (!!o.panicked || untrainedInMelee);
  const noAttack = panicked && !charge;
  if (noAttack)
    notes.push(
      `${o.panicked ? 'The horse has panicked' : 'An untrained horse panics when engaged in melee'}: the rider can’t attack, and can only try to control it, leap from the saddle or fall off.`,
    );
  else if (panicked) notes.push('The horse is panicked: the rider may finish the charge, and it behaves as a panicked horse from the next round.');
  if (o.lom && o.gait === 'gallop' && !o.heavyWound) notes.push('A galloping horse makes a Fatigue test each round.');
  const dfnMissile = o.lom && o.movingDefense ? g.dfn : 0;
  return { atk, dfn: b.dfn, dfnMissile, charging: charge, noExertion: charge, noAttack, parts, notes };
}

/** A lance is wielded properly only from horseback; "For a dismounted fighter, a lance functions as a long spear" (LoM line 5384; DE line 17080). */
export const LANCE_ON_FOOT = { from: 'lance', as: 'spear-long' } as const;

// ---- Battlefield Situations (LoM line 5555) ----

export const COVER = [
  { v: 0, label: 'none' },
  { v: 3, label: 'a quarter (+3)' },
  { v: 6, label: 'half (+6)' },
  { v: 9, label: 'three-quarters (+9)' },
  { v: 12, label: 'near total (+12)' },
];
/** Concealment, Darkness, and Invisibility (LoM line 5588): melee Attack bonus while unseen, Defense bonus. */
export const CONCEALMENT = [
  { v: 0, label: 'none', atk: 0, dfn: 0 },
  { v: 1, label: 'light: fog, shadows, moonlight', atk: 1, dfn: 3 },
  { v: 2, label: 'medium: smoke, dense foliage', atk: 3, dfn: 6 },
  { v: 3, label: 'heavy: a dark night', atk: 6, dfn: 9 },
  { v: 4, label: 'total: a lightless cave', atk: 9, dfn: 9 },
];

export interface Situation {
  /** fighting from above the foe (line 5609) */
  higher: boolean;
  /** Defense bonus from cover (line 5583) */
  cover: number;
  /** index into CONCEALMENT */
  conceal: number;
  /** attacks without becoming clearly visible */
  unseen: boolean;
  /** the foe is prone, in melee (line 5565) */
  foeProne: boolean;
  /** a low ceiling or a confined space, −1 to −3 to spears and large weapons (line 5638) */
  cramped: number;
  /** extra botch dice for not seeing allies or surroundings, 1 to 5 (line 5605) */
  blind: number;
  /** the storyguide's own modifier, +1, +3 or +6 (line 5565), to Attack and to Defense */
  otherAtk: number;
  otherDfn: number;
}
export const NO_SITUATION: Situation = { higher: false, cover: 0, conceal: 0, unseen: true, foeProne: false, cramped: 0, blind: 0, otherAtk: 0, otherDfn: 0 };

export interface SituationMods {
  atk: number;
  dfn: number;
  /** extra botch dice, to Attack and Defense */
  botch: number;
  parts: { label: string; atk?: number; dfn?: number }[];
}

/** A spear, a lance or a weapon of the Great Weapon Ability: the weapons a confined space hinders. */
export const isLargeWeapon = (l: { ability: string; name: string }) => l.ability === 'Great Weapon' || /spear|lance|pike|pole/i.test(l.name);

/**
 * A combatant's situation as modifiers. Cover's Defense bonus applies against missile and melee, and
 * "If a character has both cover and concealment, only the highest Defense bonus applies" (line 5579).
 * Concealment's Attack bonus is for melee, and only "If he can attack in melee without becoming clearly
 * visible" (line 5592). Higher ground is +1 to Attack and Defense, but "Mounted characters do not normally
 * qualify", unless charging down a steep embankment (line 5611). A prone foe is +6, in melee (line 5565).
 */
export function situationMods(s: Situation, ctx: { melee: boolean; mounted: boolean; charging: boolean; large: boolean }): SituationMods {
  const parts: SituationMods['parts'] = [];
  let atk = 0;
  let dfn = 0;
  if (s.higher && (!ctx.mounted || ctx.charging)) {
    atk += 1;
    dfn += 1;
    parts.push({ label: 'Higher ground', atk: 1, dfn: 1 });
  }
  const c = CONCEALMENT[s.conceal] ?? CONCEALMENT[0];
  const cover = Math.max(0, s.cover);
  if (cover || c.dfn) {
    const fromCover = cover >= c.dfn;
    const d = Math.max(cover, c.dfn);
    dfn += d;
    parts.push({ label: fromCover ? 'Cover' : 'Concealment', dfn: d });
  }
  if (c.atk && ctx.melee && s.unseen) {
    atk += c.atk;
    parts.push({ label: 'Concealed, attacking unseen', atk: c.atk });
  }
  if (s.foeProne && ctx.melee) {
    atk += 6;
    parts.push({ label: 'The foe is prone', atk: 6 });
  }
  if (s.cramped && ctx.large) {
    const p = -Math.min(3, Math.abs(s.cramped));
    atk += p;
    dfn += p;
    parts.push({ label: 'A confined space', atk: p, dfn: p });
  }
  if (s.otherAtk) {
    atk += s.otherAtk;
    parts.push({ label: 'The storyguide’s modifier', atk: s.otherAtk });
  }
  if (s.otherDfn) {
    dfn += s.otherDfn;
    parts.push({ label: 'The storyguide’s modifier', dfn: s.otherDfn });
  }
  return { atk, dfn, botch: Math.max(0, Math.min(5, s.blind)), parts };
}

/** The botch dice of a combat roll: one, and the situation's extra dice for what cannot be seen (LoM line 5605). */
export const combatBotchDice = (extra: number) => 1 + Math.max(0, extra);

// ---- The horse itself ----

export interface HorseWounds {
  light: number;
  medium: number;
  heavy: number;
  /** Incapacitated or dead */
  down?: 'incapacitated' | 'dead';
}
export const NO_WOUNDS: HorseWounds = { light: 0, medium: 0, heavy: 0 };

/** A horse's Wound Penalty, as a character's: −1 a Light, −3 a Medium, −5 a Heavy Wound. */
export const horseWoundPenalty = (w: HorseWounds | undefined) => (w ? -(w.light + 3 * w.medium + 5 * w.heavy) : 0);

/** "Presence + Ride vs. Ease Factor 6 – horse's total Wound Penalties" (LoM line 5506). */
export const panicEase = (w: HorseWounds | undefined) => 6 - horseWoundPenalty(w);

/** A horse's wound as a character's: each level is 5 + Size points wide (DE, Wound Table), as each template prints. */
export function horseWound(excess: number, size: number): WoundLevel {
  if (excess <= 0) return 'none';
  const levels: WoundLevel[] = ['light', 'medium', 'heavy', 'incapacitating'];
  return levels[Math.ceil(excess / (5 + size)) - 1] ?? 'dead';
}

/** The horse's wounds with one more. */
export function addHorseWound(w: HorseWounds | undefined, level: WoundLevel): HorseWounds {
  const x = { ...NO_WOUNDS, ...w };
  if (level === 'light' || level === 'medium' || level === 'heavy') x[level] += 1;
  else if (level === 'incapacitating') x.down = x.down === 'dead' ? 'dead' : 'incapacitated';
  else if (level === 'dead') x.down = 'dead';
  return x;
}

/**
 * The rider's roll to control a horse the moment a wound makes it panic: "a Presence + Ride roll vs. Ease
 * Factor 9" for a Medium or a Heavy Wound (LoM line 5498 and 5499). The formula of line 5506, "Ease
 * Factor 6 – horse's total Wound Penalties", is for a horse that panics for another reason, and for each
 * later attempt, made as an action (line 5508).
 */
export const WOUND_PANIC_EASE = 9;

/** What a wound to the horse does to its rider (LoM line 5494 to 5500), with the rolls it calls for. */
export function horseWoundEffect(level: WoundLevel, after: HorseWounds): { text: string; rolls: ('panicWound' | 'keepSaddle' | 'leap')[]; panics: boolean } {
  const later = panicEase(after);
  if (level === 'light') return { text: 'A Light Wound: no effect on the rider.', rolls: [], panics: false };
  if (level === 'medium')
    return {
      text: `A Medium Wound: the horse panics. The rider rolls Presence + Ride against ${WOUND_PANIC_EASE} to control it; if that fails, again as an action against ${later}.`,
      rolls: ['panicWound'],
      panics: true,
    };
  if (level === 'heavy')
    return {
      text: `A Heavy Wound: the horse rears or stumbles. The rider rolls Dexterity + Ride against 9 or falls from the saddle. The horse stops, and cannot charge or go faster than a trot; a charge is aborted. It panics: Presence + Ride against ${WOUND_PANIC_EASE}, and if that fails, again as an action against ${later}.`,
      rolls: ['keepSaddle', 'panicWound'],
      panics: true,
    };
  if (level === 'incapacitating' || level === 'dead') return { text: 'The horse falls at once, and the rider may fall with it: they may leap from the saddle.', rolls: ['leap'], panics: false };
  return { text: 'No wound.', rolls: [], panics: false };
}

/** The bonus of a fall from horseback: the horse's Size and the gait's, doubled on a hard surface and halved on a soft one (LoM line 5437 and 5545). The die is rolled on top. */
export function fallFromHorse(size: number, gait: Gait, surface: 'normal' | 'hard' | 'soft'): number {
  const b = size + gaitOf(gait).fall;
  return surface === 'hard' ? b * 2 : surface === 'soft' ? Math.floor(b / 2) : b;
}

/** Being Pinned Under a Horse (LoM line 5553): the damage if the horse lands on the rider, and the Strength roll to pull them out. */
export const pinned = (size: number) => ({ damage: size + 6, pullEase: 6 + size });

/**
 * The rider's rolls with a horse, each "characteristic + Ability (− Encumbrance) vs. Ease Factor" as the
 * book prints it, with the rider's own penalties for wounds, Fatigue and disease (`pen`), which every roll
 * of theirs takes (DE, Wounds and Fatigue).
 */
export function riderRolls(o: { pre: number; dex: number; qik: number; str: number; ride: number; athletics: number; enc: number; pen?: number; wounds?: HorseWounds; gait: Gait }) {
  const p = o.pen ?? 0;
  return {
    panicWound: { label: 'Control the horse as it panics', bonus: o.pre + o.ride + p, ease: WOUND_PANIC_EASE, line: 5498 },
    panic: { label: 'Control the panicked horse', bonus: o.pre + o.ride + p, ease: panicEase(o.wounds), line: 5506 },
    keepSaddle: { label: 'Keep the saddle', bonus: o.dex + o.ride + p, ease: 9, line: 5499 },
    leap: { label: 'Leap from the saddle', bonus: o.dex + o.athletics - o.enc + p, ease: 9, line: 5530 },
    clear: { label: 'Roll clear of the falling horse', bonus: o.qik + o.ride - o.enc + p, ease: 6, line: 5553 },
    extended: { label: 'An extended action at this gait', bonus: o.dex + o.ride + p, ease: gaitOf(o.gait).ease, line: 5437 },
  };
}

/**
 * Shock of the Charge (an option, LoM line 5452): a target smaller than the charging horse rolls to stay
 * up against the Damage Total before Soak + the horse's Size. Mounted, Dexterity + Ride + the saddle
 * (+3 cantled, −3 without stirrups); on foot, Strength + Size + Combat Ability.
 */
export function shockOfCharge(o: { damageTotal: number; horseSize: number; targetSize: number; targetIsHorse?: boolean }): { applies: boolean; ease: number } {
  // the shock knocks down the charge's target, a rider or one on foot; a blow struck at the horse beneath a rider is not its target
  return { applies: !o.targetIsHorse && o.targetSize < o.horseSize, ease: o.damageTotal + o.horseSize };
}

/** The horse's own stress roll (its hooves, its Brawl): one botch die, as any stress roll (DE, Botches), the horse's, not its rider's. */
export function horseStressRoll(rng: Rng = defaultRng): StressResult {
  return stressDie(1, rng);
}

// Mounted combat and the battlefield's situations (Lords of Men, Chapter Nine), each case at a value
// where the book's exception changes the answer.
import { describe, expect, it } from 'vitest';
import { buildGameData } from '../data';
import { DE_HORSES, LOM_HORSES, horseById, horsesFor } from '../data/horses';
import { allCombatLines } from './combat';
import { ensureAbility, newCharacter } from './character/factory';
import { deriveCharacter } from './character/derive';
import {
  NO_SITUATION,
  addHorseWound,
  combatBotchDice,
  fallFromHorse,
  horseTrained,
  horseWound,
  horseWoundEffect,
  mountedBonus,
  mountedRoll,
  panicEase,
  pinned,
  riderRolls,
  shockOfCharge,
  situationMods,
} from './mounted';
import { DEFAULT_HOUSE_RULES } from './types';

const h = (id: string) => horseById(id)!;

describe('the horses (LoM line 2344)', () => {
  it('has each template as printed, and the core book’s two from its bestiary', () => {
    expect(LOM_HORSES.map((x) => x.id)).toEqual(['destrier', 'courser', 'rouncey', 'palfrey', 'hackney', 'pony']);
    expect(h('destrier')).toMatchObject({ size: 3, soak: 3, hooves: { init: 2, atk: 7, dfn: 7, dam: 7 }, confidence: [1, 3] });
    expect(h('palfrey').hooves).toEqual({ init: 3, atk: 5, dfn: 6, dam: 5 });
    // the rouncey "retains the combat training of the courser; such horses lack Ferocity and Confidence" (line 2402)
    expect(h('rouncey')).toMatchObject({ trained: true, hooves: h('courser').hooves });
    expect(h('rouncey').confidence).toBeUndefined();
    expect(h('rouncey').virtues).not.toMatch(/Ferocity/);
    // the hackney and the pony are Noncombatants: no hooves to fight with
    expect(h('hackney').hooves).toBeUndefined();
    expect(h('pony').hooves).toBeUndefined();
    expect(DE_HORSES.map((x) => x.id)).toEqual(['horse-courser', 'horse-destrier']);
    expect(h('horse-destrier').hooves).toEqual({ init: 1, atk: 7, dfn: 5, dam: 7 });
    // the core book's courser is a Non-combatant
    expect(h('horse-courser')).toMatchObject({ trained: false, hooves: { init: 4, atk: 0, dfn: 4, dam: 5 } }); // its Hooves as printed (DE line 18238)
    expect(horsesFor(true)).toBe(LOM_HORSES);
    expect(horsesFor(false)).toBe(DE_HORSES);
  });

  it('prints hooves that are Qik, Dex, Qik and Str with Brawl and the same four weapon values, which the hackney and pony are not given', () => {
    for (const x of LOM_HORSES.filter((y) => y.hooves)) {
      const c = x.characteristics;
      expect(x.hooves, x.id).toEqual({ init: c.Qik + 2, atk: c.Dex + x.abilities.brawl + 3, dfn: c.Qik + x.abilities.brawl + 4, dam: c.Str + 1 });
    }
  });

  it('wounds a horse by its Size, as each template prints (destrier −1 at 1–8, Incapacitated at 25)', () => {
    expect(horseWound(8, 3)).toBe('light');
    expect(horseWound(9, 3)).toBe('medium');
    expect(horseWound(25, 3)).toBe('incapacitating');
    expect(horseWound(33, 3)).toBe('dead');
    // the pony, Size +1: −1 at 1–6, −3 at 7–12
    expect(horseWound(7, 1)).toBe('medium');
  });
});

describe('the mounted bonus (LoM line 5381, DE line 16929)', () => {
  it('is Ride or +3, whichever is less, to Defense and melee Attacks', () => {
    expect(mountedBonus({ ride: 2, horse: h('courser'), lom: true, missile: false })).toMatchObject({ atk: 2, dfn: 2 });
    expect(mountedBonus({ ride: 5, horse: h('courser'), lom: true, missile: false })).toMatchObject({ atk: 3, dfn: 3 });
  });
  it('gives no Attack bonus to a missile (line 5474), but keeps the Defense bonus', () => {
    expect(mountedBonus({ ride: 3, horse: h('courser'), lom: true, missile: true })).toMatchObject({ atk: 0, dfn: 3 });
  });
  it('gives the core rules’ bonus to every Attack without Lords of Men', () => {
    expect(mountedBonus({ ride: 3, horse: h('horse-courser'), lom: false, missile: true })).toMatchObject({ atk: 3, dfn: 3 });
  });
  it('gives nothing on an untrained horse (line 5410)', () => {
    expect(mountedBonus({ ride: 3, horse: h('hackney'), lom: true, missile: false })).toMatchObject({ atk: 0, dfn: 0 });
    expect(mountedBonus({ ride: 3, horse: h('hackney'), lom: true, missile: false }).text).toMatch(/panics/);
  });
  it('makes a palfrey trained only for a rider with Ride 3 or more (line 2428)', () => {
    expect(horseTrained(h('palfrey'), 2)).toBe(false);
    expect(horseTrained(h('palfrey'), 3)).toBe(true);
    expect(mountedBonus({ ride: 2, horse: h('palfrey'), lom: true, missile: false }).atk).toBe(0);
    expect(mountedBonus({ ride: 3, horse: h('palfrey'), lom: true, missile: false }).atk).toBe(3);
  });
});

describe('the round on horseback', () => {
  const base = { ride: 3, horse: h('courser'), lom: true, missile: false, abilityScore: 5, gait: 'gallop' as const, charge: false, movingDefense: false };
  it('adds the Combat Ability to a charge, and forbids exertion that round (line 5420, 5422)', () => {
    expect(mountedRoll(base)).toMatchObject({ atk: 3, dfn: 3, noExertion: false });
    expect(mountedRoll({ ...base, charge: true })).toMatchObject({ atk: 8, dfn: 3, noExertion: true });
  });
  it('does not charge with a missile, and shoots with the gait’s penalty (line 5437)', () => {
    expect(mountedRoll({ ...base, missile: true, charge: true })).toMatchObject({ atk: -6, dfn: 3, noExertion: false });
    expect(mountedRoll({ ...base, missile: true, gait: 'still' }).atk).toBe(0);
  });
  it('stops a charge, and a gallop’s missile penalty, on a horse with a Heavy Wound (line 5499)', () => {
    expect(mountedRoll({ ...base, charge: true, heavyWound: true }).atk).toBe(3);
    expect(mountedRoll({ ...base, missile: true, heavyWound: true }).atk).toBe(-1);
  });
  it('gives the moving horse’s Defense against missiles only when the option is on (line 5518)', () => {
    expect(mountedRoll(base).dfnMissile).toBe(0);
    expect(mountedRoll({ ...base, movingDefense: true }).dfnMissile).toBe(6);
    expect(mountedRoll({ ...base, movingDefense: true, gait: 'canter' }).dfnMissile).toBe(3);
  });
  it('charges with a javelin or throwing axe, but not with a bow (line 5235)', () => {
    const jav = mountedRoll({ ...base, missile: true, thrown: true, charge: true });
    expect(jav).toMatchObject({ charging: true, noExertion: true });
    expect(jav.atk).toBe(-6 + 5); // no mounted bonus to a missile, the gallop's −6, the charge's +5
    expect(mountedRoll({ ...base, missile: true, charge: true }).charging).toBe(false);
  });
  it('gives nothing on a horse that has fallen, Incapacitated or dead, and no charge (line 5500)', () => {
    const r = mountedRoll({ ...base, charge: true, down: 'incapacitated' });
    expect(r).toMatchObject({ atk: 0, dfn: 0, charging: false, noAttack: false });
    expect(mountedRoll({ ...base, down: 'dead' }).dfn).toBe(0);
    expect(mountedRoll({ ...base, down: undefined }).dfn).toBe(3);
  });
  it('lets the rider of a panicked horse attack only to finish a charge (line 5516)', () => {
    expect(mountedRoll({ ...base, panicked: true }).noAttack).toBe(true);
    expect(mountedRoll({ ...base, panicked: true, charge: true })).toMatchObject({ noAttack: false, charging: true, atk: 8 });
    // without Lords of Men there is no panic in the rules
    expect(mountedRoll({ ...base, lom: false, panicked: true }).noAttack).toBe(false);
  });
  it('panics an untrained horse in melee, not when its rider shoots (line 5504)', () => {
    const palfrey = { ...base, horse: h('palfrey'), ride: 2 };
    expect(mountedRoll(palfrey).noAttack).toBe(true);
    expect(mountedRoll({ ...palfrey, missile: true }).noAttack).toBe(false);
    // a palfrey answers a rider with Ride 3 (line 2428)
    expect(mountedRoll({ ...palfrey, ride: 3 }).noAttack).toBe(false);
  });
});

describe('a lance on foot (LoM line 5384)', () => {
  it('is a long spear on foot, and a lance on horseback', () => {
    const data = buildGameData();
    const c = newCharacter('companion', 's');
    ensureAbility(c, 'single-weapon', { adjust: 15 });
    ensureAbility(c, 'great-weapon', { adjust: 5 });
    c.equipment.weapons.push({ uid: 'w', weaponId: 'lance', shieldId: 'shield-heater' });
    const d = deriveCharacter(c, data, DEFAULT_HOUSE_RULES);
    const mounted = allCombatLines(d, data).find((l) => l.weaponId === 'lance')!;
    const onFoot = allCombatLines(d, data, { onFoot: true }).find((l) => /on foot/.test(l.name))!;
    expect(mounted).toMatchObject({ ability: 'Single Weapon', abilityScore: 2 });
    // the long spear: Great Weapon 1, Init +3, Atk +3, Dfn +1, Dam +7, and no shield in two hands
    expect(onFoot).toMatchObject({ weaponId: 'spear-long', ability: 'Great Weapon', abilityScore: 1, dam: d.characteristics.Str.value + 7 });
    expect(onFoot.dfn).toBe(d.characteristics.Qik.value + 1 + 1 + d.currentWoundPenalty + d.currentFatiguePenalty + d.currentDiseasePenalty);
  });
});

describe('battlefield situations (LoM line 5555)', () => {
  const melee = { melee: true, mounted: false, charging: false, large: false };
  it('takes only the higher Defense of cover and concealment (line 5579)', () => {
    expect(situationMods({ ...NO_SITUATION, cover: 6, conceal: 1 }, melee).dfn).toBe(6);
    expect(situationMods({ ...NO_SITUATION, cover: 3, conceal: 3 }, melee).dfn).toBe(9);
  });
  it('gives concealment’s Attack bonus in melee only, and only while unseen (line 5592)', () => {
    expect(situationMods({ ...NO_SITUATION, conceal: 3 }, melee).atk).toBe(6);
    expect(situationMods({ ...NO_SITUATION, conceal: 3 }, { ...melee, melee: false }).atk).toBe(0);
    expect(situationMods({ ...NO_SITUATION, conceal: 3, unseen: false }, melee).atk).toBe(0);
  });
  it('gives higher ground to a rider only when charging down (line 5611)', () => {
    expect(situationMods({ ...NO_SITUATION, higher: true }, melee)).toMatchObject({ atk: 1, dfn: 1 });
    expect(situationMods({ ...NO_SITUATION, higher: true }, { ...melee, mounted: true })).toMatchObject({ atk: 0, dfn: 0 });
    expect(situationMods({ ...NO_SITUATION, higher: true }, { ...melee, mounted: true, charging: true })).toMatchObject({ atk: 1, dfn: 1 });
  });
  it('gives +6 against a prone foe in melee only (line 5565)', () => {
    expect(situationMods({ ...NO_SITUATION, foeProne: true }, melee).atk).toBe(6);
    expect(situationMods({ ...NO_SITUATION, foeProne: true }, { ...melee, melee: false }).atk).toBe(0);
  });
  it('hinders only spears and large weapons in a confined space (line 5638)', () => {
    expect(situationMods({ ...NO_SITUATION, cramped: 2 }, melee)).toMatchObject({ atk: 0, dfn: 0 });
    expect(situationMods({ ...NO_SITUATION, cramped: 2 }, { ...melee, large: true })).toMatchObject({ atk: -2, dfn: -2 });
  });
  it('adds a botch die for each step of what cannot be seen, up to five (line 5605)', () => {
    expect(combatBotchDice(situationMods({ ...NO_SITUATION, blind: 3 }, melee).botch)).toBe(4);
    expect(combatBotchDice(situationMods({ ...NO_SITUATION, blind: 9 }, melee).botch)).toBe(6);
    expect(combatBotchDice(situationMods(NO_SITUATION, melee).botch)).toBe(1);
  });
});

describe('the wounded horse (LoM line 5490)', () => {
  it('sets the panic’s Ease Factor at 6 less the horse’s total Wound Penalties (line 5506)', () => {
    expect(panicEase(undefined)).toBe(6);
    const medium = addHorseWound(undefined, 'medium');
    expect(panicEase(medium)).toBe(9); // the Medium Wound's 9 (line 5498)
    expect(panicEase(addHorseWound(medium, 'light'))).toBe(10);
  });
  it('calls for the rolls each wound brings', () => {
    expect(horseWoundEffect('light', addHorseWound(undefined, 'light')).rolls).toEqual([]);
    expect(horseWoundEffect('medium', addHorseWound(undefined, 'medium')).rolls).toEqual(['panicWound']);
    expect(horseWoundEffect('heavy', addHorseWound(undefined, 'heavy')).rolls).toEqual(['keepSaddle', 'panicWound']);
    expect(horseWoundEffect('dead', addHorseWound(undefined, 'dead')).rolls).toEqual(['leap']);
    expect(horseWoundEffect('medium', addHorseWound(undefined, 'medium')).panics).toBe(true);
    expect(horseWoundEffect('light', addHorseWound(undefined, 'light')).panics).toBe(false);
  });
  it('controls a horse as a wound panics it at 9 (line 5498, 5499), and later attempts by the formula (line 5506)', () => {
    const heavy = addHorseWound(undefined, 'heavy');
    const r = riderRolls({ pre: 1, dex: 2, qik: 0, str: 0, ride: 3, athletics: 1, enc: 1, wounds: heavy, gait: 'trot' });
    expect(r.panicWound.ease).toBe(9); // the Heavy Wound's printed 9, where 6 − (−5) gives 11
    expect(r.panic.ease).toBe(11);
    expect(r.panicWound.bonus).toBe(4);
  });
  it('takes the rider’s own wound, Fatigue and disease penalties in every roll with the horse', () => {
    const r = riderRolls({ pre: 1, dex: 2, qik: 1, str: 0, ride: 3, athletics: 1, enc: 1, pen: -4, gait: 'trot' });
    expect(r.keepSaddle.bonus).toBe(2 + 3 - 4);
    expect(r.leap.bonus).toBe(2 + 1 - 1 - 4);
    expect(r.clear.bonus).toBe(1 + 3 - 1 - 4);
    expect(r.panic.bonus).toBe(1 + 3 - 4);
  });
  it('throws the rider by the gait, doubled on hard ground and halved on soft (line 5437, 5545)', () => {
    expect(fallFromHorse(2, 'still', 'normal')).toBe(2);
    expect(fallFromHorse(2, 'gallop', 'normal')).toBe(8);
    expect(fallFromHorse(2, 'gallop', 'hard')).toBe(16);
    expect(fallFromHorse(3, 'canter', 'soft')).toBe(3);
    // pinned under a destrier: stress die + 3 + 6, and Strength against 9 to pull them out (line 5553)
    expect(pinned(3)).toEqual({ damage: 9, pullEase: 9 });
  });
  it('knocks down only a target smaller than the charging horse (Option: Shock of the Charge, line 5452)', () => {
    expect(shockOfCharge({ damageTotal: 14, horseSize: 2, targetSize: 0 })).toEqual({ applies: true, ease: 16 });
    expect(shockOfCharge({ damageTotal: 14, horseSize: 2, targetSize: 2 }).applies).toBe(false);
    // a blow at the horse beneath a rider: the horse is not the charge's target
    expect(shockOfCharge({ damageTotal: 14, horseSize: 3, targetSize: 2, targetIsHorse: true }).applies).toBe(false);
  });
});

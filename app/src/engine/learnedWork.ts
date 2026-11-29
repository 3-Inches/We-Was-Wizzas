// A learned magician's seasons (Hedge Magic, Revised Edition, Chapter Five): an amulet made, a charm invented,
// or charms learned from a teacher, each a season's work (seasonWork.ts) done from the Seasons page's cards
// (AmuletCard and CharmSeasonCard, HedgePart.tsx) and by the clock for a living covenant's people
// (livingSeasons.ts). The rules are learnedMagic.ts's.

import { CHARM_PARAMS, DEVICE_PARAMS, type LearnedArts } from '../data/hedgeLearned';
import { LEARNED_CHARMS } from '../data/learnedCharms';
import type { DerivedCharacter } from './character/derive';
import { amuletCharges, amuletItem, barredPair, inventGain, inventSeason, learnedArts, learnedLabTotal, naturalMagicianOffset, type Horoscope } from './learnedMagic';
import type { AuraState } from './magic';
import { amuletTold, charmTold } from './seasonTold';
import type { SeasonWorkFn } from './seasonWork';
import type { Character, LearnedCharm } from './types';
import { uid } from '../util/id';

/** The magician's Technique and Form pairs, those a Flaw bars left out. */
export function learnedPairs(c: Character, d: DerivedCharacter): LearnedArts[] {
  const a = learnedArts(c, d);
  return a.techniques.flatMap((t) => a.forms.map((f) => `${t.abbr}${f.abbr}` as LearnedArts)).filter((p) => !barredPair(c, p));
}

/** The book's charms the designer offers for these pairs, in its order: a device's (an amulet's) take only a device's parameters. */
export function bookCharms(pairs: LearnedArts[], device = false) {
  const params = device ? DEVICE_PARAMS : CHARM_PARAMS;
  const fits = (x: { range: string; duration: string; target: string }) => params.ranges.some((p) => p.name === x.range) && params.durations.some((p) => p.name === x.duration) && params.targets.some((p) => p.name === x.target);
  return LEARNED_CHARMS.filter((x) => pairs.includes(x.tf as LearnedArts) && !x.general && fits(x));
}

/** A book's charm as the designer hands it back. */
export const charmFromBook = (x: ReturnType<typeof bookCharms>[number]): LearnedCharm => ({ uid: uid(), name: x.name, tf: x.tf, level: x.level, range: x.range, duration: x.duration, target: x.target, text: x.text, source: 'play' });

/** The Ability a learned season's Exposure goes to: its Technique. */
const TECHNIQUE_ID: Record<string, string> = { Tu: 'tueor', Su: 'succurro', Vu: 'vulnero' };
export const learnedExposure = (tf: string) => TECHNIQUE_ID[tf.slice(0, 2)];

// ------------------------------------------------------------------------------------------------
// An amulet

/** What is chosen for an amulet: the effect, the horoscope, other bonuses, its bearer, and the aura offset an entreaty won. */
export interface AmuletChoice {
  effect?: LearnedCharm;
  horoscope: Horoscope;
  other: number;
  bearer: string;
  offset: number;
}

/** The card's defaults (an amulet for the magician themselves, by their nativity, with no entreaty), which the clock keeps. */
export const AMULET_DEFAULTS: Omit<AmuletChoice, 'effect'> = { horoscope: 'nativity', other: 0, bearer: '', offset: 0 };

/** An amulet as chosen: its Lab Total, its charges, and whether it can be made. */
export function amuletPlan(c: Character, d: DerivedCharacter, aura: AuraState | undefined, k: AmuletChoice, pairs: LearnedArts[]) {
  const { effect } = k;
  const tf = (effect?.tf ?? pairs[0]) as LearnedArts;
  const natural = naturalMagicianOffset(c, d, aura, k.offset);
  const lt = learnedLabTotal(c, d, tf, aura, { kind: 'amulet', horoscope: k.horoscope, target: effect?.target, other: k.other, offset: k.offset + natural });
  const charges = effect ? amuletCharges(lt.total, effect.level) : 0;
  const name = effect ? `Amulet: ${effect.name}${k.bearer.trim() ? ` (for ${k.bearer.trim()})` : ''}` : '';
  // the card's button is off without an effect, a charge, or what the Lab Total says is missing
  const can = !!effect && !!charges && !lt.notes.some((n) => /makes no|need/.test(n));
  return { tf, natural, lt, charges, name, can };
}

export type AmuletPlan = ReturnType<typeof amuletPlan>;

export const amuletTitle = (p: Pick<AmuletPlan, 'name'>) => `Learned magic: ${p.name}`;

/** The amulet's season, for workSeason: the amulet put on the sheet. */
export function amuletSeasonWork(k: AmuletChoice, p: AmuletPlan): SeasonWorkFn {
  const effect = k.effect!;
  const text = `${p.name}: Lab Total ${p.lt.total} against level ${effect.level}, ${p.charges} charge${p.charges === 1 ? '' : 's'}.`;
  return (x) => {
    x.items.push(amuletItem(p.name, effect, p.charges, x.id));
    return { lines: [text, 'The amulet is on the sheet’s items.'], told: amuletTold(effect.name, k.bearer.trim() || undefined), made: 'an amulet' };
  };
}

// ------------------------------------------------------------------------------------------------
// A charm invented

/** The Lab Total for the charm under way (or the first pair), with a similar charm's magnitude. */
export function charmLabTotal(c: Character, d: DerivedCharacter, aura: AuraState | undefined, pairs: LearnedArts[], similar = 0, charm = c.learned?.inventing?.charm) {
  const tf = (charm?.tf ?? pairs[0]) as LearnedArts;
  return { tf, lt: learnedLabTotal(c, d, tf, aura, { kind: 'charm', similar }) };
}

export const inventTitle = (charm: Pick<LearnedCharm, 'name'> | undefined) => `Learned magic: inventing ${charm?.name ?? 'a charm'}`;

/** A season inventing the charm under way, for workSeason; with `begin`, it is begun first (as "Begin inventing" on the card). */
export function inventSeasonWork(labTotal: number, begin?: LearnedCharm): SeasonWorkFn {
  return (x) => {
    if (begin) x.learned = { ...(x.learned ?? {}), inventing: { charm: begin, progress: 0, seasons: 0 } };
    const inv = x.learned?.inventing;
    const msg = inventSeason(x, labTotal);
    return { lines: [msg], told: charmTold({ work: 'invent', charm: inv?.charm.name ?? 'a charm', done: !x.learned?.inventing }), made: x.learned?.inventing ? undefined : `the charm ${inv?.charm.name ?? ''}`.trim() };
  };
}

// ------------------------------------------------------------------------------------------------
// The clock: charms invented. It makes no amulet: "If the learned magician fails in casting the horoscope for
// the recipient, the device has no effect" (HMRE line 4529), a roll and a recipient the card leaves the player.

/**
 * A season of charms the clock works for a magician nobody plays: the charm under way, as the card opens on
 * it; with none under way, the first of the book's charms (the designer's order) they do not know and would
 * gain on this season, begun. Learning from a teacher needs a teacher, whom only a player names.
 */
export function charmChosen(c: Character, d: DerivedCharacter, aura: AuraState | undefined) {
  const pairs = learnedPairs(c, d);
  if (!pairs.length) return undefined;
  const inv = c.learned?.inventing;
  if (inv) {
    const { tf, lt } = charmLabTotal(c, d, aura, pairs);
    return inventGain(lt.total, inv.charm.level) ? { title: inventTitle(inv.charm), ability: learnedExposure(tf), fn: inventSeasonWork(lt.total) } : undefined;
  }
  const known = new Set((c.learned?.charms ?? []).map((x) => x.name));
  for (const x of bookCharms(pairs)) {
    if (known.has(x.name)) continue;
    const charm = charmFromBook(x);
    const { tf, lt } = charmLabTotal(c, d, aura, pairs, 0, charm);
    if (lt.notes.length || !inventGain(lt.total, charm.level)) continue;
    return { title: inventTitle(charm), ability: learnedExposure(tf), fn: inventSeasonWork(lt.total, charm) };
  }
  return undefined;
}

// A gruagach's season (Hedge Magic, Revised Edition, Chapter Four): a tattoo enchanted, a spell invented, or
// Vim vis drawn from a magical aura, each a season's work (seasonWork.ts), done from the Seasons page's card
// (GruagachSeasonCard, GruagachPart.tsx) and by the clock for a living covenant's people (livingSeasons.ts).
// The rules of the season are gruagach.ts's (gruagachSeason, firstGruagachWork); this is the card's work.

import { GRUAGACH_SHAPES, TATTOO_SIZES, gruagachArtName, type GruagachArts } from '../data/hedgeGruagach';
import type { DerivedCharacter } from './character/derive';
import { GRUAGACH_SEASON_SET, firstGruagachWork, gruagachBookSpells, gruagachInventSeason, gruagachPairs, gruagachSeason, gruagachVisLimit, pictish, tattooVisArts, type GruagachSeason, type GruagachSeasonSet, type GruagachWork } from './gruagach';
import type { AuraState } from './magic';
import { gruagachTold } from './seasonTold';
import type { SeasonWorkFn } from './seasonWork';
import type { Character, Covenant, LearnedCharm, Season } from './types';
import { putInto, spendFrom, visInPlaces, visSource, type VisSource } from './vis';
import { uid } from '../util/id';

/** What is chosen for a gruagach's season: the work, the effect designed, the tattoo as set, and whether a spell under way is set aside for another. */
export interface GruagachChoice {
  work: GruagachWork;
  effect?: LearnedCharm;
  set: GruagachSeasonSet;
  another: boolean;
}

/** A book's spell as the card's designer hands it back. */
export function bookSpell(name: string | undefined, pairs: GruagachArts[]): LearnedCharm | undefined {
  const s = gruagachBookSpells(pairs).find((x) => x.name === name);
  return s && { uid: uid(), name: s.name, tf: s.tf, level: s.level, range: s.range, duration: s.duration, target: s.target, text: s.text, source: 'play' };
}

/** The season as chosen: what it will do, and why it cannot be worked as set when it cannot. */
export function gruagachPlan(c: Character, d: DerivedCharacter, aura: AuraState | undefined, k: GruagachChoice, have: number, year: number, season: Season, busy = false, pairs = gruagachPairs(c, d)) {
  const { work, effect, set } = k;
  const inventing = c.gruagach?.inventing;
  // a spell under way is the one continued unless the player asks to invent another
  const continuing = work === 'invent' && !!inventing && !k.another;
  const chosen = continuing ? inventing!.spell : effect;
  const pi = pictish(c, d);
  const gs = gruagachSeason(c, d, aura, work, work === 'tattoo' ? effect : chosen, { ...set, have }, pairs);
  const { lt, usesMod, tat, drawn } = gs;
  const under = inventing && chosen && inventing.spell.name === chosen.name && inventing.spell.level === chosen.level ? inventing : undefined;
  const text = ((): string => {
    if (work === 'vis')
      return drawn
        ? `${drawn} pawn${drawn === 1 ? '' : 's'} of Vim vis from the aura (the Take Vision Lab Total ÷ 10); a season uses up to ${gruagachVisLimit(pi)} pawns (twice Pictish).`
        : aura?.realm !== 'Magic'
          ? 'No vis: it is drawn only from a magical aura, and this one is not.'
          : `No vis from the aura: a pawn for each full 10 of the Take Vision Lab Total, and it is ${lt.total}.`;
    if (work === 'tattoo') {
      if (!effect || !tat) return 'Design the effect first.';
      if (lt.total < 2 * tat.level) return `The Lab Total must be twice the level (${2 * tat.level}${usesMod ? `: ${effect.level} + ${usesMod} for ${set.uses} uses a day` : ''}); it allows up to level ${tat.maxLevel}.`;
      return `A tattoo of ${effect.name}, level ${tat.level}${usesMod ? ` (${effect.level} + ${usesMod} for ${set.uses} uses a day)` : ''}, up to ${tat.maxLevel}: a season and ${tat.vis} pawn${tat.vis === 1 ? '' : 's'} of vis. The tattoo, ${TATTOO_SIZES[set.size].name}, holds ${tat.capacity}.${tat.problems.length ? ` ${tat.problems.join(' ')}` : ''}`;
    }
    if (!chosen) return 'Design the effect first.';
    const gain = gs.gain;
    if (!gain) return `The Lab Total must beat the level (${chosen.level}).`;
    const sofar = under?.progress ?? 0;
    return `Inventing ${chosen.name}: +${gain} a season toward ${chosen.level}, as for a Hermetic spell${sofar ? ` (${sofar} so far, after ${under!.seasons} season${under!.seasons === 1 ? '' : 's'})` : ''}${sofar + gain >= chosen.level ? ': done this season' : ''}.`;
  })();
  return { inventing, continuing, chosen, gs, text, busy, year, season };
}

export type GruagachPlan = ReturnType<typeof gruagachPlan>;

/** Why the season cannot be worked as set, said beside the button; none when it can. */
export function gruagachWhy(p: GruagachPlan, aura: AuraState | undefined, src: Pick<VisSource, 'short'>): string | undefined {
  const { gs, chosen } = p;
  return p.busy ? `${p.season} ${p.year} is already spent.`
    : gs.blocked === 'design' ? 'Design the effect first.'
    : gs.blocked === 'tattoo' ? 'The tattoo cannot be made as designed (above).'
    : gs.blocked === 'no-gain' ? `The Lab Total must beat the level (${chosen?.level}).`
    : gs.blocked === 'no-vis' ? (aura?.realm !== 'Magic' ? 'It would draw no vis: the aura is not magical.' : 'It would draw no vis: the Take Vision Lab Total must be 10 or more.')
    : gs.need ? src.short(gs.need) : undefined;
}

/** The season log entry's title, and the Ability its Exposure goes to. */
export const gruagachTitle = (k: GruagachChoice, p: GruagachPlan) => `Gruagach: ${k.work === 'tattoo' ? `a tattoo of ${k.effect?.name}` : k.work === 'invent' ? `inventing ${p.chosen?.name}` : 'vis from the aura'}`;
export const gruagachExposure = (gs: GruagachSeason) => (gs.tf.startsWith('Gv') ? 'gruagach-give' : 'gruagach-take');

/** The season's work, for workSeason: the tattoo's vis spent from `src`, vis drawn put into `dest`, the tattoo or the spell made. */
export function gruagachSeasonWork(k: GruagachChoice, p: GruagachPlan, src: Pick<VisSource, 'place' | 'arts'>, dest: Pick<VisSource, 'place'>): SeasonWorkFn {
  const { work, effect, set } = k;
  const { chosen, gs } = p;
  const { lt, tat, need, drawn } = gs;
  return (x, cov) => {
    const out = [`${p.text} Lab Total ${lt.total}.`];
    if (need) {
      const r = spendFrom(x, cov, src.place, src.arts, need);
      if (!r.ok) return { lines: [], refused: r.text };
      out.push(r.text);
    }
    if (drawn) out.push(putInto(x, cov, dest.place, 'Vi', drawn));
    let made: string | undefined;
    if (work === 'tattoo' && effect && tat?.ok) {
      x.items.push({
        uid: uid(), name: `Tattoo: ${effect.name}`, kind: 'lesser', material: `dyes (${GRUAGACH_SHAPES[set.shape]?.shape ?? 'a design'})`, size: 'tiny', shapeMaterialIds: [], openedPawns: 0, attunements: [], creatorId: x.id,
        notes: `A gruagach tattoo (${gruagachArtName(effect.tf as GruagachArts)}), ${TATTOO_SIZES[set.size].name}: it is part of its bearer, Personal and Individual.`,
        effects: [{ uid: uid(), name: effect.name, technique: effect.tf.startsWith('Gv') ? 'Cr' : 'Pe', form: effect.tf.endsWith('Sh') ? 'An' : effect.tf.endsWith('Vs') ? 'Im' : 'Co', requisites: [], baseLevel: effect.level, range: 'Personal', duration: effect.duration, target: 'Individual', usesPerDay: set.uses, penetration: 0, concentration: false, effectUse: false, environmentalTrigger: false, fastTrigger: false, linkedTrigger: false, expiry: 'none', modifiedLevel: tat.level, description: effect.text }],
      });
      made = `a tattoo of ${effect.name}`;
    }
    if (work === 'invent' && chosen) {
      out[0] = `${gruagachInventSeason(x, lt.total, chosen)} Lab Total ${lt.total}.`;
      if (!x.gruagach?.inventing) made = `the spell ${chosen.name}`;
    }
    const told = gruagachTold(
      work === 'tattoo' ? { work, effect: effect?.name ?? 'power' }
      : work === 'invent' ? { work, spell: chosen?.name ?? 'a spell', done: !x.gruagach?.inventing }
      : { work: 'vis', pawns: drawn },
    );
    return { lines: out, made, told };
  };
}

/**
 * The season the clock works for a gruagach nobody plays: the one the card opens on (firstGruagachWork: a
 * tattoo of the book's spells within the Lab Total and the vis to hand, a spell they progress on, vis
 * drawn), with the card's tattoo as set (GRUAGACH_SEASON_SET); a spell under way is continued, as the card does.
 * A tattoo they already wear, or a spell they already know, is passed over: a player would not choose it again.
 */
export function gruagachChosen(c: Character, d: DerivedCharacter, cov: Covenant | undefined, aura: AuraState | undefined, year: number, season: Season) {
  const pairs = gruagachPairs(c, d);
  if (!pairs.length) return undefined;
  // a tattoo they already wear, or a spell they know, would be a season and vis spent for nothing new
  const worn = new Set(c.items.map((i) => i.name));
  const known = new Set((c.gruagach?.spells ?? []).map((x) => x.name));
  const first = firstGruagachWork(c, d, aura, (arts) => Math.max(...Object.values(visInPlaces(c, cov, arts))), (o) => !!o.spell && ((o.work === 'tattoo' && worn.has(`Tattoo: ${o.spell}`)) || (o.work === 'invent' && known.has(o.spell))));
  if (!first) return undefined;
  const k: GruagachChoice = { work: first.work, effect: bookSpell(first.spell, pairs), set: GRUAGACH_SEASON_SET, another: false };
  const src = visSource(c, cov, k.effect ? tattooVisArts(k.effect.tf as GruagachArts) : []);
  const p = gruagachPlan(c, d, aura, k, src.have, year, season, false, pairs);
  if (gruagachWhy(p, aura, src)) return undefined;
  return { title: gruagachTitle(k, p), ability: gruagachExposure(p.gs), fn: gruagachSeasonWork(k, p, src, visSource(c, cov, ['Vi'])) };
}

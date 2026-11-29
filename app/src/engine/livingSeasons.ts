// A living covenant's people, whom nobody plays, work their own tradition's seasons, told in the Tribunal's
// news (owner.md, Decided; roadmap Batch H). The clock calls the same work the season cards do (seasonWork.ts),
// and chooses for them what a player would: a season a year, the first season of the year one of their
// tradition's works can be done, with the card's own defaults. What its work leaves to roll at the season's
// end (a ring first recited, a search) the clock rolls for them too (livingReactions.ts).

import type { DerivedCharacter } from './character/derive';
import { DEVOTION_DEFAULTS, devotionExposure, devotionPlan, devotionSeason, devotionTitle, devotionWorks } from './devotion';
import { isFolkWitch } from './folkWitch';
import { kitchenChosen } from './kitchenWork';
import { charmChosen, learnedPairs } from './learnedWork';
import { elementalArts } from './elementalMagic';
import { hasGruagach, hasVitki } from './hedgeTraditions';
import { refiningChosen } from './refiningWork';
import { gruagachChosen } from './gruagachWork';
import { vitkiChosen } from './vitkiWork';
import { holyChosen } from './holyWork';
import { masonChosen } from './masonWork';
import type { Rng } from './dice';
import type { AuraState } from './magic';
import { SOLOMON_TITLE } from './seasonRolls';
import { adopt, workSeason, type SeasonWorkFn } from './seasonWork';
import type { Character, Covenant, Season, TribunalNews } from './types';
import { uid } from '../util/id';

/** A season's work as the clock chooses it: its title in the season log, the Ability of its Exposure, and the work. */
export interface ChosenSeason {
  title: string;
  ability?: string;
  fn: SeasonWorkFn;
}

/**
 * The hedge traditions with a season's work, each with who follows it: the season in full draws the hedge card for
 * one who follows any (seasonCards.ts), and the clock works a season of each (TRADITION_SEASONS, by `tradition`).
 */
export const HEDGE_TRADITIONS = {
  learned: (c: Character, d: DerivedCharacter) => learnedPairs(c, d).length > 0,
  witch: (c: Character) => isFolkWitch(c),
  elementalist: (c: Character, d: DerivedCharacter) => elementalArts(c, d).forms.length > 0,
  gruagach: (c: Character) => hasGruagach(c),
  vitki: (c: Character) => hasVitki(c),
};

/** A tradition's season, as the clock works it for one of the living. */
export interface TraditionSeason {
  /** the season card (src/ui/pages/seasonCards.ts) whose work this is */
  card: 'devotion' | 'hedge' | 'holy' | 'mason';
  /** for the hedge card, the tradition whose season this is */
  tradition?: keyof typeof HEDGE_TRADITIONS;
  /** the titles its seasons are logged under */
  titled: RegExp;
  /** the season's work as a player would choose it, or none this season */
  choose(c: Character, d: DerivedCharacter, cov: Covenant | undefined, aura: AuraState, year: number, season: Season, rng?: Rng): ChosenSeason | undefined;
}

/** A copy of the Book of Solomon is already to hand: in the covenant's library. */
const hasSolomon = (cov: Covenant | undefined) => !!cov?.library.some((b) => b.title === SOLOMON_TITLE);

// in the order the season in full draws the cards (seasonCards.ts): hedge magic's, holy work, devotion, a mason's
export const TRADITION_SEASONS: TraditionSeason[] = [
  // a learned magician's season of charms: the charm under way, else the first of the book's they would gain on (learnedWork.ts)
  { card: 'hedge', tradition: 'learned', titled: /^Learned magic: /, choose: (c, d, _cov, aura) => charmChosen(c, d, aura) },
  // a season in the kitchen: the work the card opens on, the first she can do with the vis to hand
  { card: 'hedge', tradition: 'witch', titled: /^Witch's kitchen: /, choose: (c, d, cov, aura, year, season) => (isFolkWitch(c) ? kitchenChosen(c, d, cov, aura, year, season) : undefined) },
  // a season of Refining: a longevity potion for themselves, else vis drawn from a magical aura (refiningWork.ts, CLOCK_WORKS)
  { card: 'hedge', tradition: 'elementalist', titled: /^Elemental refining: /, choose: refiningChosen },
  // a gruagach's season: the work the card opens on, with its tattoo as set; a spell under way is continued (gruagachWork.ts)
  { card: 'hedge', tradition: 'gruagach', titled: /^Gruagach: /, choose: gruagachChosen },
  // a vitki's season: scripts invented with their best rune, the book's that fit the season's levels (vitkiWork.ts)
  { card: 'hedge', tradition: 'vitki', titled: /^Vitki: /, choose: (c, d, cov, aura) => vitkiChosen(c, d, cov, aura) },
  // holy work: a work under way, else a Major amulet or a golem begun with the card's defaults (holyWork.ts)
  { card: 'holy', titled: /^Holy work: /, choose: (c, d, _cov, aura, _year, _season, rng) => holyChosen(c, d, aura, rng) },
  {
    card: 'devotion',
    titled: /^Devotion: /,
    // the card's works in its order, the first that can be done this season, with the card's defaults (the
    // first devotion, Exposure in Dominion Lore, one season for a ring). The search is made once, "a single season in
    // search of a copy" (RoP: The Divine, Finding a Text), since the book leaves more to "An interested player" and a
    // living person has none (the lead's decision, Batch H); and only by one of a living covenant's own, whose library a
    // copy found is brought to (a wanderer has none of their own, and the covenant they stay at is a host's, perhaps the players')
    choose(c, d, cov, _aura, year, season) {
      const searched = c.seasonLog.some((e) => e.summary === devotionTitle('search'));
      for (const work of devotionWorks(c, d)) {
        if (work === 'search' && (searched || c.wanderer || !cov || hasSolomon(cov))) continue;
        const k = { ...DEVOTION_DEFAULTS, work };
        const p = devotionPlan(c, d, k, year, season);
        if (p.w === work && !p.why) return { title: devotionTitle(work), ability: devotionExposure(work), fn: devotionSeason(d, k, p, year, season) };
      }
      return undefined;
    },
  },
  // a mason's season: building on the covenant's first great building, or "The great tower" begun (masonWork.ts)
  { card: 'mason', titled: /^(Building|Repairs): /, choose: (c, d, cov) => masonChosen(c, d, cov) },
];

/** One of a living covenant's people, or a wanderer of its Tribunal: nobody plays them. */
export const isLiving = (c: Character, cov: Covenant | undefined) => !!cov?.living || !!c.wanderer;

/** A season of their tradition's work already logged this year. */
export const traditionSeasonIn = (c: Character, year: number) => c.seasonLog.some((e) => e.year === year && TRADITION_SEASONS.some((t) => t.titled.test(e.summary)));

/**
 * The season of tradition work a living person does this season, if this is the one of the year: logged on
 * `c` (and its covenant), changed in place. Returns what happened, or undefined to leave the season to
 * their standing activity. The caller has checked the season is free.
 */
export function livingTraditionSeason(c: Character, d: DerivedCharacter, cov: Covenant | undefined, aura: AuraState, year: number, season: Season, rng?: Rng): string[] | undefined {
  if (!isLiving(c, cov) || c.creature || c.standing?.kind === 'none' || traditionSeasonIn(c, year)) return undefined;
  for (const t of TRADITION_SEASONS) {
    const s = t.choose(c, d, cov, aura, year, season, rng);
    if (!s) continue;
    const r = workSeason(c, cov, d, year, season, s.title, s.ability, s.fn);
    if ('refused' in r) continue;
    adopt(c, r.character);
    if (cov && r.covenant) adopt(cov, r.covenant);
    // what the season leaves to roll as it ends the clock rolls for them (livingReactions.ts), so the card's line sending a player to Resolve is not theirs
    return [`${s.title.replace(/:.*/, '')}: ${c.name || 'They'} ${r.entry.told}.`, ...r.lines.filter((l) => !/^Roll it in Resolve/.test(l))];
  }
  return undefined;
}

/** The Tribunal's news of the tradition seasons the living logged this season, each told as the Chronicle tells it. */
export function livingSeasonNews(c: Character, covenantId: string | undefined, year: number, season: Season): TribunalNews[] {
  return c.seasonLog
    .filter((e) => e.year === year && e.season === season && e.told && TRADITION_SEASONS.some((t) => t.titled.test(e.summary)))
    .map((e) => ({ uid: uid(), year, season, kind: 'event', covenantId, characterId: c.id, text: `${c.name || 'One of them'} ${e.told}.` }));
}

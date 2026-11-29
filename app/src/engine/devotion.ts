// Seasons of devotion, each a season's work (seasonWork.ts), done from the Seasons page's card
// (DevotionSeasonsCard) and by the clock for a living covenant's people (livingSeasons.ts):
// - a season at a saint's shrine and a season with a saint's hagiography (The Church, Devotion)
// - the mystic's path's seasons (The Church, Spiritual Paths)
// - a ring of Solomon's first recitation, and a season's search for the Book of Solomon (RoP: The Divine,
//   Ars Notoria). These two are rolled when the season ends (seasonRolls.ts): in Resolve, or by the clock
//   for the living (livingReactions.ts).
// The Ars Notoria's own rules are in holy.ts.

import { SAINTS, SOLOMON_RINGS } from '../data/divine';
import { ensureAbility } from './character/factory';
import type { DerivedCharacter } from './character/derive';
import { QUEST_COMPONENTS, SHRINE_SEASON_POINTS, devotionScore, hagiographyPoints, type HagiographyKind } from './church';
import { recitationParts } from './holy';
import { computeStudy } from './longterm';
import type { Part } from './magic';
import { SOLOMON_SEARCH_EASE, firstRecitationEase } from './seasonRolls';
import { devotionTold } from './seasonTold';
import type { SeasonWorkFn } from './seasonWork';
import type { Character, Season } from './types';

export type DevotionWork = 'shrine' | 'hagiography' | 'path' | 'ring' | 'search';

export const DEVOTION_WORK_NAMES: Record<DevotionWork, string> = {
  shrine: 'a season at a saint’s shrine',
  hagiography: 'a saint’s hagiography',
  path: 'the mystic’s path',
  ring: 'a ring of Solomon first recited',
  search: 'the search for the Book of Solomon',
};

/** The Abilities a season of devotion gives Exposure in, or a hagiography is read for. */
export const DEVOTION_LORES: { id: string; param?: string; name: string }[] = [
  { id: 'dominion-lore', name: 'Dominion Lore' },
  { id: 'organization-lore', param: 'Church', name: 'Church Lore' },
  { id: 'theology-christian', name: 'Theology' },
];

const score = (d: DerivedCharacter, id: string) => d.abilities.filter((a) => a.abilityId === id).reduce((m, a) => Math.max(m, a.total), 0);
const sum = (ps: { value: number }[]) => ps.reduce((s, p) => s + p.value, 0);
export const saintName = (id: string) => SAINTS.find((s) => s.id === id)?.name ?? id;
const SEASON_QUESTS = QUEST_COMPONENTS.filter((x) => x.season);

/** The mystic's season-long Quest Components still open: one done "once" is not offered again. */
export const questsOpen = (c: Character) => SEASON_QUESTS.filter((q) => !q.once || !c.spiritualPath?.components.some((x) => x.label === q.label));

/** The seasons of devotion open to a character, in the card's order. */
export function devotionWorks(c: Character, d: DerivedCharacter): DevotionWork[] {
  const devoted = (c.devotions ?? []).length > 0;
  return [
    ...(devoted ? (['shrine', 'hagiography'] as DevotionWork[]) : []),
    ...(c.spiritualPath && questsOpen(c).length ? (['path'] as DevotionWork[]) : []),
    ...(score(d, 'ars-notoria') > 0 && (c.holy?.notoria?.learned ?? 0) < SOLOMON_RINGS.length ? (['ring'] as DevotionWork[]) : []),
    // only the Gifted learn from what is found (RoP: The Divine, Finding a Text); without Dominion Lore the
    // roll (Intelligence + Divine Lore against 21) is all but hopeless, and one who knows the Art has a copy
    ...((d.hasGift || d.isMagus) && score(d, 'dominion-lore') > 0 && score(d, 'ars-notoria') === 0 ? (['search'] as DevotionWork[]) : []),
  ];
}

/** What is chosen for a season of devotion: the card's controls. */
export interface DevotionChoice {
  work: DevotionWork;
  /** the devotion (its uid); the first when none is chosen */
  devUid: string;
  /** which of DEVOTION_LORES */
  lore: number;
  /** a hagiography's Quality, and what kind of book it is */
  quality: number;
  hagKind: HagiographyKind;
  /** which of the open Quest Components */
  quest: number;
  /** the seasons a ring is to last */
  seasons: number;
  /** a recitation's modifiers (ARS_NOTORIA_MODS), as parts */
  mods: Part[];
  /** the disease the third ring is recited against */
  disease: string;
}

/** The card's defaults, which the clock keeps for one nobody plays. */
export const DEVOTION_DEFAULTS: DevotionChoice = { work: 'shrine', devUid: '', lore: 0, quality: 10, hagKind: 'about', quest: 0, seasons: 1, mods: [], disease: 'plague' };

/** A season of devotion as chosen: what it is, what it will do, and why it cannot be done when it cannot. */
export function devotionPlan(c: Character, d: DerivedCharacter, k: DevotionChoice, year: number, season: Season, busy = false) {
  const works = devotionWorks(c, d);
  const w = works.includes(k.work) ? k.work : works[0];
  const devs = c.devotions ?? [];
  const dev = devs.find((x) => x.uid === k.devUid) ?? devs[0];
  const quests = questsOpen(c);
  const q = quests[Math.min(k.quest, quests.length - 1)];
  const lo = DEVOTION_LORES[k.lore];
  // a ring's first recitation: the next ring, in its season
  const learned = c.holy?.notoria?.learned ?? 0;
  const ring = SOLOMON_RINGS.find((x) => x.ring === learned + 1);
  const wrongSeason = !!ring?.seasons && !ring.seasons.includes(season.toLowerCase() as never);
  const ringParts = recitationParts(d, k.mods);
  const ringEase = ring ? firstRecitationEase(ring.ring, k.seasons) : 0;
  const searchScore = d.characteristics.Int.value + score(d, 'dominion-lore');
  const points = w === 'shrine' ? SHRINE_SEASON_POINTS : w === 'hagiography' ? hagiographyPoints(k.hagKind, k.quality, k.hagKind === 'general' && !!dev?.general) : w === 'path' && q && /personal devotion/.test(q.label) && dev ? 1 : 0;
  const text = (): string => {
    switch (w) {
      case 'shrine':
        return `A season of prayer and meditation at ${dev ? `${saintName(dev.saint)}’s` : 'the saint’s'} shrine: +${points} Devotion Points, and Exposure in ${lo.name} the only experience.`;
      case 'hagiography':
        return k.hagKind === 'general' && dev?.general
          ? `A general work on the saints has already given ${dev ? saintName(dev.saint) : 'this saint'} its one Devotion Point; the reading still teaches.`
          : `+${points} Devotion Point${points === 1 ? '' : 's'} (${k.hagKind === 'general' ? 'a general work: 1, once a saint' : 'its Quality ÷ 2'}), and the reading’s experience in ${lo.name}, as a tractatus.`;
      case 'path':
        return q ? `+${q.value} to the Spiritual Path (${c.spiritualPath?.revelation}): ${q.label}.` : '';
      case 'ring':
        return ring ? `${ring.name}, recited all season: rolled in Resolve when the season ends, against ${ringEase} (6 + 3 × ${ring.ring} + ${k.seasons} season${k.seasons === 1 ? '' : 's'}).` : '';
      case 'search':
        return `A season searching: rolled in Resolve when the season ends, Intelligence + Dominion Lore ${searchScore} + a stress die against ${SOLOMON_SEARCH_EASE}.`;
      default:
        return '';
    }
  };
  const why =
    busy ? `${season} ${year} is already spent.`
    : (w === 'shrine' || w === 'hagiography') && !dev ? 'Choose the saint.'
    : w === 'ring' && wrongSeason && ring?.seasons ? `${ring.name} is first recited in ${ring.seasons.join(' or ')}.`
    : w === 'ring' && c.holy?.recitation ? 'A recitation already waits to be rolled.'
    : w === 'search' && c.holy?.search ? 'A search already waits to be rolled.'
    : undefined;
  return { works, w, devs, dev, quests, q, lo, ring, ringParts, ringEase, searchScore, points, text: text(), why };
}

export type DevotionPlan = ReturnType<typeof devotionPlan>;

/** The season log entry's title for a season of devotion. */
export const devotionTitle = (w: DevotionWork) => `Devotion: ${DEVOTION_WORK_NAMES[w]}`;

/** The Ability a season of devotion gives its 2 points of Exposure in, by the season log (a ring's, Ars Notoria). */
export const devotionExposure = (w: DevotionWork) => (w === 'ring' ? 'ars-notoria' : undefined);

/** The season's work, for workSeason: what the plan does to the character. */
export function devotionSeason(d: DerivedCharacter, k: DevotionChoice, p: DevotionPlan, year: number, season: Season): SeasonWorkFn {
  const { w, dev, q, lo, ring, ringParts, ringEase, searchScore, points } = p;
  const addPoints = (x: Character, n: number, general = false) => {
    if (!dev || !n) return;
    x.devotions = (x.devotions ?? []).map((y) => (y.uid === dev.uid ? { ...y, points: y.points + n, ...(general ? { general: true } : {}) } : y));
  };
  return (x, _cov, entryUid) => {
    const out = [p.text];
    if (w === 'shrine' || w === 'hagiography') {
      addPoints(x, points, w === 'hagiography' && k.hagKind === 'general');
      const ab = ensureAbility(x, lo.id, {}, lo.param);
      const xp = w === 'shrine' ? 2 : computeStudy(d, { kind: 'tractatus', quality: k.quality, isArt: false, subject: lo.name }, { abilityUid: ab.uid }).xp;
      if (dev) out.push(`${saintName(dev.saint)}: ${dev.points + points} Devotion Points, Devotion ${devotionScore(dev.points + points)}.`);
      return { lines: out, told: devotionTold({ work: w, saint: dev ? saintName(dev.saint) : undefined }), gains: xp ? { [`ability:${ab.uid}`]: xp } : {}, gainText: xp ? `+${xp} experience in ${lo.name}` : undefined };
    }
    if (w === 'path' && q && x.spiritualPath) {
      x.spiritualPath = { ...x.spiritualPath, components: [...x.spiritualPath.components, { label: q.label, value: q.value }] };
      // a season of personal devotion: a Devotion Point, and exposure in Dominion Lore only
      if (/personal devotion/.test(q.label)) {
        addPoints(x, points);
        const ab = ensureAbility(x, 'dominion-lore');
        return { lines: out, told: devotionTold({ work: 'path', quest: q.label }), gains: { [`ability:${ab.uid}`]: 2 }, gainText: '+2 experience in Dominion Lore' };
      }
      return { lines: out, told: devotionTold({ work: 'path', quest: q.label }) };
    }
    if (w === 'ring' && ring) {
      x.holy = { ...(x.holy ?? {}), recitation: { ring: ring.ring, seasons: k.seasons, score: sum(ringParts), ease: ringEase, ...(ring.ring === 3 ? { disease: k.disease } : {}), year, season, entryUid } };
      return { lines: [...out, 'Roll it in Resolve, at the top of the Seasons page, when the season ends.'], told: devotionTold({ work: 'ring', ring: ring.name }) };
    }
    if (w === 'search') {
      x.holy = { ...(x.holy ?? {}), search: { score: searchScore, year, season, entryUid } };
      return { lines: [...out, 'Roll it in Resolve, at the top of the Seasons page, when the season ends.'], told: devotionTold({ work: 'search' }) };
    }
    return { lines: [], refused: 'Nothing to do this season.' };
  };
}

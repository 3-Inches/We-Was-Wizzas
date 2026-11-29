// A living covenant's people work their tradition's seasons on the clock, through the same work the season
// cards do (livingSeasons.ts; owner.md, Decided; roadmap Batch H, item 1). The devotee's search for the Book
// of Solomon: "A character who searches for the book for a season makes an Intelligence + Divine Lore stress
// roll against an Ease Factor of 21" (RoP: The Divine, Finding a Text), Divine Lore being Dominion Lore in
// the core rules.
import { describe, expect, it } from 'vitest';
import { buildGameData } from '../data';
import { newSaga } from '../store/store';
import { addVirtue, ensureAbility, newCharacter } from './character/factory';
import { newCovenant } from './covenant';
import { SOLOMON_TITLE } from './seasonRolls';
import { DEFAULT_ADVANCE, advanceSeason } from './time';
import type { Character } from './types';

const data = buildGameData();
/** Dice that always land on this face (0 to 9). */
const face = (f: number) => () => (f + 0.5) / 10;

/** A saga of one character, of a living covenant (or a player's). */
function livingSaga(m: Character, living = true, standing: Character['standing'] = { kind: 'auto' }) {
  const s = newSaga('Test');
  s.currentYear = 1220;
  s.currentSeason = 'Spring';
  const cov = newCovenant(s.id, 1220);
  if (living) cov.living = { book: 'gotf', key: 'test', tribunal: 'rhine', addedYear: 1220 } as NonNullable<typeof cov.living>;
  m.creation.finalized = true;
  m.covenantId = cov.id;
  m.standing = standing;
  cov.memberIds.push(m.id);
  return { saga: s, characters: [m], covenants: [cov] };
}

/** A Gifted magus of a living covenant (or a player's), with Int 5 and Dominion Lore 10: 15 to search with. */
function sagaWith(living: boolean, standing: Character['standing'] = { kind: 'auto' }) {
  const m = newCharacter('magus', 's1');
  m.name = 'Ulla';
  m.characteristics = { Int: 5, Per: 0, Str: 0, Sta: 0, Pre: 0, Com: 0, Dex: 0, Qik: 0 };
  ensureAbility(m, 'dominion-lore', { apprenticeship: 275 }); // Dominion Lore 10
  return livingSaga(m, living, standing);
}
const opts = (f: number) => ({ ...DEFAULT_ADVANCE, rollAging: false, rng: face(f) });
const searches = (c: Character) => c.seasonLog.filter((e) => e.summary === 'Devotion: the search for the Book of Solomon');

describe('a living devotee searches for the Book of Solomon on the clock', () => {
  it('logs a season’s search, rolls it as the season ends, and tells it in the Tribunal’s news', () => {
    // a 9 on the stress die: 15 + 9 = 24, against 21
    const { state, report } = advanceSeason(sagaWith(true), data, opts(9));
    const [m] = state.characters;
    const [cov] = state.covenants;
    expect(searches(m)).toHaveLength(1);
    expect(searches(m)[0].told).toBe('searched old libraries and older rumors for the Book of Solomon');
    // rolled for them, nothing left owed in Resolve
    expect(m.holy?.search).toBeUndefined();
    expect((m.owed ?? []).filter((o) => o.kind === 'search')).toEqual([]);
    expect(cov.library.filter((b) => b.title === SOLOMON_TITLE)).toHaveLength(1);
    const news = (state.saga.tribunalNews ?? []).map((n) => n.text);
    expect(news).toContain('Ulla searched old libraries and older rumors for the Book of Solomon.');
    expect(news.some((t) => /found a copy of the Book of Solomon/.test(t))).toBe(true);
    expect(report.lines.some((l) => /The search for the Book of Solomon: stress die 9 \+ 15 = 24, against 21/.test(l.text))).toBe(true);
  });

  it('not found: the search is rolled and the library is as it was; the next year they search again', () => {
    // a 5: 15 + 5 = 20, one short of 21
    let x = sagaWith(true);
    const { state } = advanceSeason(x, data, opts(5));
    expect(searches(state.characters[0])).toHaveLength(1);
    expect(state.covenants[0].library.some((b) => b.title === SOLOMON_TITLE)).toBe(false);
    expect(state.characters[0].holy?.search).toBeUndefined();
    // one season a year: the rest of 1220 goes to their standing activity, and 1221's Spring to the search
    x = state;
    for (let i = 0; i < 4; i++) x = advanceSeason(x, data, opts(5)).state;
    expect(searches(x.characters[0]).map((e) => `${e.season} ${e.year}`)).toEqual(['Spring 1220', 'Spring 1221']);
  });

  it('once a copy is in the library, they search no more', () => {
    let x = sagaWith(true);
    for (let i = 0; i < 5; i++) x = advanceSeason(x, data, opts(9)).state;
    expect(searches(x.characters[0])).toHaveLength(1);
  });

  it('the saga the clock was given is left as it was, so Turn back, which keeps it, puts everyone back', () => {
    const x = sagaWith(true);
    const kept = structuredClone(x);
    advanceSeason(x, data, opts(9));
    expect(x).toEqual(kept);
  });

  it('a player’s magus, and one whose standing is to do nothing, are left as they were', () => {
    const player = advanceSeason(sagaWith(false), data, opts(9)).state;
    expect(searches(player.characters[0])).toEqual([]);
    const idle = advanceSeason(sagaWith(true, { kind: 'none' }), data, opts(9)).state;
    expect(searches(idle.characters[0])).toEqual([]);
  });
});

/** A folk witch with Healing 4, Folk Witch Magic Theory 4 and Int 2 (HMRE, Folk Witches), and `corpus` pawns of Corpus vis in her purse. */
function witch(corpus: number) {
  const c = newCharacter('companion', 's1');
  c.name = 'Gerda';
  c.age = 30;
  addVirtue(c, data, 'folk-witch', 'Free');
  addVirtue(c, data, 'witch-healing', 'Major');
  c.characteristics = { Int: 2, Per: 0, Str: 0, Sta: 0, Pre: 0, Com: 0, Dex: 0, Qik: 0 };
  ensureAbility(c, 'witch-healing', { apprenticeship: 50 });
  ensureAbility(c, 'folk-witch-magic-theory', { apprenticeship: 50 });
  c.purse = { pounds: 0, vis: corpus ? [{ art: 'Co', pawns: corpus }] : [] };
  return livingSaga(c);
}
const kitchen = (c: Character) => c.seasonLog.filter((e) => e.summary.startsWith("Witch's kitchen: "));

describe('a living folk witch works a season in the kitchen on the clock', () => {
  it('with Corpus vis to hand she brews Healing potions, as the card opens: the vis spent, the potion made, the season told', () => {
    const { state } = advanceSeason(witch(10), data, opts(5));
    const [w] = state.characters;
    expect(kitchen(w).map((e) => e.summary)).toEqual(["Witch's kitchen: a brew of potions"]);
    expect(kitchen(w)[0].told).toMatch(/^brewed .* Healing potion/);
    expect(w.folkWitch?.things?.some((t) => t.kind === 'potion' && t.power === 'witch-healing')).toBe(true);
    expect(w.purse?.vis.reduce((n, v) => n + v.pawns, 0)).toBeLessThan(10);
    expect((state.saga.tribunalNews ?? []).some((n) => n.text.startsWith('Gerda brewed'))).toBe(true);
  });

  it('with none she draws Vim vis from the aura, put in her purse', () => {
    const { state } = advanceSeason(witch(0), data, opts(5));
    const [w] = state.characters;
    expect(kitchen(w).map((e) => e.summary)).toEqual(["Witch's kitchen: vis from the aura"]);
    expect(w.purse?.vis.find((v) => v.art === 'Vi')?.pawns).toBeGreaterThan(0);
  });

  it('one season a year: the rest go to her standing activity', () => {
    let x = witch(0);
    for (let i = 0; i < 4; i++) x = advanceSeason(x, data, opts(5)).state;
    expect(kitchen(x.characters[0])).toHaveLength(1);
  });
});

/**
 * A Philosophical elementalist (HMRE, Elementalists) with Refining 5, Int 3, and the Forms given, aged 30:
 * a longevity potion takes 6 pawns (the age ÷ 5), and an elementalist spends no more vis than the Forms
 * added together. The covenant's aura is Magic 3.
 */
function elementalist(forms: Record<string, number>, pawns: number) {
  const c = newCharacter('companion', 's1');
  c.name = 'Ortwin';
  c.age = 30;
  c.characteristics = { Int: 3, Per: 0, Str: 0, Sta: 0, Pre: 0, Com: 0, Dex: 0, Qik: 0 };
  addVirtue(c, data, 'type-refining', 'Major', 'Philosophical');
  ensureAbility(c, 'elemental-refining', { apprenticeship: 75 }); // 5
  for (const [f, xp] of Object.entries(forms)) {
    addVirtue(c, data, `elementalist-${f}`, 'Minor');
    ensureAbility(c, `elementalist-${f}`, { apprenticeship: xp });
  }
  c.purse = { pounds: 0, vis: pawns ? [{ art: 'Ig', pawns }] : [] };
  const st = livingSaga(c);
  st.covenants[0].aura = 3;
  return st;
}
const refined = (c: Character) => c.seasonLog.filter((e) => e.summary.startsWith('Elemental refining: '));

describe('a living elementalist works a season of Refining on the clock', () => {
  it('with Forms enough to spend the vis, a longevity potion for themselves: the vis spent, the ritual on the sheet, told', () => {
    // Fire 4 and Water 3: 7 pawns may be spent, and the potion takes 6
    const { state } = advanceSeason(elementalist({ fire: 50, water: 30 }, 8), data, opts(5));
    const [e] = state.characters;
    expect(refined(e).map((x) => x.summary)).toEqual(['Elemental refining: a longevity potion']);
    expect(e.longevity?.createdBy).toBe('an elementalist’s longevity potion');
    expect(e.purse?.vis).toEqual([{ art: 'Ig', pawns: 2 }]);
    expect((state.saga.tribunalNews ?? []).some((n) => n.text.startsWith('Ortwin ') && /longevity/.test(n.text))).toBe(true);
  });

  it('a potion beyond what they may spend, or a ritual as good already, and they draw vis from the magical aura instead', () => {
    // Fire 4 alone: 4 pawns, short of the potion's 6
    const short = advanceSeason(elementalist({ fire: 50 }, 8), data, opts(5)).state.characters[0];
    expect(refined(short).map((x) => x.summary)).toEqual(['Elemental refining: vis from the aura']);
    expect(short.longevity).toBeUndefined();
    const kept = elementalist({ fire: 50, water: 30 }, 8);
    kept.characters[0].longevity = { labTotal: 60, bonus: 12, extraVis: 0, createdYear: 1210, createdBy: 'a magus' };
    const k = advanceSeason(kept, data, opts(5)).state.characters[0];
    expect(refined(k).map((x) => x.summary)).toEqual(['Elemental refining: vis from the aura']);
    expect(k.longevity?.createdBy).toBe('a magus');
  });

  it('one season a year', () => {
    let x = elementalist({ fire: 50 }, 0);
    for (let i = 0; i < 4; i++) x = advanceSeason(x, data, opts(5)).state;
    expect(refined(x.characters[0])).toHaveLength(1);
  });
});

/**
 * A gruagach of Give 15 and Blessing 15 (HMRE, Gruagachan), Pictish 3 and Int 4, in a Magic aura of 3: a Lab
 * Total of 40, twice the level of the book's Give Blessing spells (20), so a tattoo of one takes 2 pawns
 * (Creo, Rego, Corpus, Mentem or Animal); with `pawns` of Corpus in the purse.
 */
function gruagach(pawns: number) {
  const c = newCharacter('companion', 's1');
  c.name = 'Bran';
  c.age = 30;
  c.characteristics = { Int: 4, Per: 0, Str: 0, Sta: 0, Pre: 0, Com: 0, Dex: 0, Qik: 0 };
  addVirtue(c, data, 'gruagach', 'Free');
  addVirtue(c, data, 'give', 'Major');
  addVirtue(c, data, 'blessing', 'Minor');
  ensureAbility(c, 'gruagach-give', { apprenticeship: 600 }); // 15
  ensureAbility(c, 'gruagach-blessing', { apprenticeship: 120 }); // 15
  ensureAbility(c, 'dead-language', { apprenticeship: 30 }, 'Pictish'); // 3
  c.purse = { pounds: 0, vis: pawns ? [{ art: 'Co', pawns }] : [] };
  const st = livingSaga(c);
  st.covenants[0].aura = 3;
  return st;
}
const worked = (c: Character) => c.seasonLog.filter((e) => e.summary.startsWith('Gruagach: '));

describe('a living gruagach works a season on the clock', () => {
  it('with vis for it, a tattoo of the book’s spell the card opens on: the vis spent, the tattoo on the sheet, told', () => {
    const { state } = advanceSeason(gruagach(3), data, opts(5));
    const [g] = state.characters;
    expect(worked(g)).toHaveLength(1);
    expect(worked(g)[0].summary).toMatch(/^Gruagach: a tattoo of Blessing/);
    expect(g.items.filter((i) => i.name.startsWith('Tattoo: '))).toHaveLength(1);
    expect(g.purse?.vis).toEqual([{ art: 'Co', pawns: 1 }]);
    expect((state.saga.tribunalNews ?? []).some((n) => n.text.startsWith('Bran pricked a tattoo'))).toBe(true);
  });

  it('with none, they invent the spell instead, and carry on with it the next year until it is done', () => {
    let x = gruagach(0);
    for (let i = 0; i < 5; i++) x = advanceSeason(x, data, opts(5)).state;
    const [g] = x.characters;
    // a gain of 20 a season toward 20: done in its first season
    expect(worked(g).map((e) => e.summary)).toEqual([expect.stringMatching(/^Gruagach: inventing Blessing/), expect.stringMatching(/^Gruagach: inventing Blessing/)]);
    expect(g.gruagach?.inventing).toBeUndefined();
    expect(g.items).toEqual([]);
  });
});

/**
 * A Gifted vitki (HMRE, Vitkir) with Berkanan 15, Rune Magic 3 and Int 3, in a Magic aura of 3: a Lab Total of
 * 24 for Berkanan, their best rune, 24 levels a season (HMRE line 6427). The book's one script of Berkanan
 * alone is of level 20.
 */
function vitki(algiz = 0) {
  const c = newCharacter('companion', 's1');
  c.name = 'Sigrun';
  c.age = 30;
  c.characteristics = { Int: 3, Per: 0, Str: 0, Sta: 0, Pre: 0, Com: 0, Dex: 0, Qik: 0 };
  addVirtue(c, data, 'the-gift', 'Free');
  addVirtue(c, data, 'vitki', 'Free');
  ensureAbility(c, 'rune-berkanan', { apprenticeship: 120 }); // 15, raised as an Art
  ensureAbility(c, 'rune-magic', { apprenticeship: 30 }); // 3
  if (algiz) ensureAbility(c, 'rune-algiz', { apprenticeship: algiz });
  const st = livingSaga(c);
  st.covenants[0].aura = 3;
  return st;
}
const runed = (c: Character) => c.seasonLog.filter((e) => e.summary.startsWith('Vitki: '));

describe('a living vitki invents rune scripts on the clock', () => {
  it('the season’s levels spent on the book’s scripts of their best rune: the script on the sheet, told', () => {
    const { state } = advanceSeason(vitki(), data, opts(5));
    const [v] = state.characters;
    expect(runed(v).map((e) => e.summary)).toEqual(['Vitki: inventing rune scripts']);
    expect(v.vitki?.scripts?.map((s) => [s.name, s.level])).toEqual([['I, Sigrun, carve runes to close the flesh', 20]]);
    expect((state.saga.tribunalNews ?? []).map((n) => n.text)).toContain('Sigrun carved the new rune script I, Sigrun, carve runes to close the flesh with Berkanan.');
  });

  it('when the book has no script of their best rune, the next in the card’s list', () => {
    // Algiz 16 is the best, and the book has no script of Algiz alone: Berkanan's, as before
    const [v] = advanceSeason(vitki(136), data, opts(5)).state.characters;
    expect(v.vitki?.scripts?.map((s) => s.runes)).toEqual([['Berkanan']]);
  });

  it('once they know every script the season could finish, it is not worked', () => {
    let x = vitki();
    for (let i = 0; i < 5; i++) x = advanceSeason(x, data, opts(5)).state;
    expect(runed(x.characters[0])).toHaveLength(1);
  });
});

/**
 * A learned magician (HMRE, Learned Magicians) with Tueor and Salutem, nobody's to play. With Int 3 and
 * Artes Liberales 2 in a Magic aura of 3, a Lab Total of 24, times five against the book's first charm of
 * the pair, of level 15 (HMRE line 4559: "a learned magician may multiply his Lab Total by five"): invented
 * in a season. With `slow`, Int 0, no Artes Liberales and no aura: a Lab Total of 4, 20 − 15 = 5 a season.
 */
function learned(slow = false) {
  const c = newCharacter('companion', 's1');
  c.name = 'Aldo';
  c.age = 30;
  c.characteristics = { Int: slow ? 0 : 3, Per: 0, Str: 0, Sta: 0, Pre: 0, Com: 0, Dex: 0, Qik: 0 };
  ensureAbility(c, 'tueor', { apprenticeship: slow ? 5 : 75 }); // 1, or 5
  ensureAbility(c, 'salutem', { apprenticeship: slow ? 6 : 75 }); // 3, or 11, raised as an Art
  if (!slow) ensureAbility(c, 'artes-liberales', { apprenticeship: 15 }); // 2
  const st = livingSaga(c);
  st.covenants[0].aura = slow ? 0 : 3;
  return st;
}
const charmed = (c: Character) => c.seasonLog.filter((e) => e.summary.startsWith('Learned magic: '));
const SEMITA = 'Charm of Protection Against the Attacks of Semita Errabunda';

describe('a living learned magician invents charms on the clock', () => {
  it('the first of the book’s charms of their Arts, invented in a season: the charm on the sheet, told; no amulet', () => {
    const { state } = advanceSeason(learned(), data, opts(5));
    const [m] = state.characters;
    expect(charmed(m).map((e) => e.summary)).toEqual([`Learned magic: inventing ${SEMITA}`]);
    expect(m.learned?.charms?.map((x) => [x.name, x.level])).toEqual([[SEMITA, 15]]);
    expect(m.learned?.inventing).toBeUndefined();
    expect(m.items).toEqual([]);
    expect((state.saga.tribunalNews ?? []).map((n) => n.text)).toContain(`Aldo finished inventing the charm ${SEMITA}.`);
  });

  it('a charm that takes longer is begun, carried on a season a year until it is done, then the next they do not know', () => {
    let x = advanceSeason(learned(true), data, opts(5)).state;
    // 5 a season toward 15
    expect(x.characters[0].learned?.inventing).toMatchObject({ charm: { name: SEMITA }, progress: 5, seasons: 1 });
    for (let i = 0; i < 12; i++) x = advanceSeason(x, data, opts(5)).state;
    const [m] = x.characters;
    const log = charmed(m).map((e) => e.summary);
    // the seasons between raise the Lab Total, so how many it takes is the clock's; each is one a year
    expect(log).toHaveLength(4);
    expect(log.slice(0, 2)).toEqual([`Learned magic: inventing ${SEMITA}`, `Learned magic: inventing ${SEMITA}`]);
    expect(m.learned?.charms?.[0]?.name).toBe(SEMITA);
    expect(new Set(m.learned?.charms?.map((c) => c.name)).size).toBe(m.learned?.charms?.length);
  });
});

// A living covenant's people work their tradition's seasons on the clock, through the same work the season
// cards do (livingSeasons.ts; owner.md, Decided; roadmap Batch H, item 1). The devotee's search for the Book
// of Solomon: "you may devote a single season in search of a copy of Ars Notoria. You may make a Intelligence +
// Divine Lore + a stress die roll against an Ease Factor of 21" (RoP: The Divine, Finding a Text), Divine Lore
// being Dominion Lore in the core rules. A living person makes it once.
import { describe, expect, it } from 'vitest';
import { buildGameData } from '../data';
import { SOLOMON_TITLE } from './seasonRolls';
import { DEFAULT_ADVANCE, advanceSeason } from './time';
import { unlogSeason } from './unlog';
import { amuletMaker, elementalist, gruagach, learned, mason, sagaWith, vitki, witch } from './testing/livingPeople';
import type { Character } from './types';

const data = buildGameData();
/** Dice that always land on this face (0 to 9). */
const face = (f: number) => () => (f + 0.5) / 10;
const opts = (f: number) => ({ ...DEFAULT_ADVANCE, rollAging: false, rng: face(f) });
const searches = (c: Character) => c.seasonLog.filter((e) => e.summary === 'Devotion: the search for the Book of Solomon');

describe('a living devotee searches for the Book of Solomon on the clock', () => {
  it('a botch is told: a distant journey, and a different book', () => {
    // a 0 on the stress die, and a 0 on the botch die
    const { state } = advanceSeason(sagaWith(true), data, opts(0));
    expect(searches(state.characters[0])).toHaveLength(1);
    expect((state.saga.tribunalNews ?? []).map((n) => n.text)).toContain('Ulla went far in search of the Book of Solomon, and came back with a different book: the storyguide says what (Realms of Power: The Divine, Finding a Text).');
    expect(state.covenants[0].library.some((b) => b.title === SOLOMON_TITLE)).toBe(false);
  });

  it('a wanderer, staying at a covenant, does not search: a copy found would have no library of their own to go to', () => {
    const x = sagaWith(true);
    const [m] = x.characters;
    // staying at the covenant, as a peregrinator a covenant has welcomed
    m.wanderer = { wanders: 'peregrinator', since: 1220, favors: 'any', book: 'gotf', key: 'Ulla' } as NonNullable<typeof m.wanderer>;
    const { state } = advanceSeason(x, data, opts(9));
    expect(searches(state.characters[0])).toEqual([]);
    expect((state.saga.tribunalNews ?? []).some((n) => /Book of Solomon/.test(n.text))).toBe(false);
  });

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
    // rolled by the clock, so the report does not send a player to Resolve for it
    expect(report.lines.some((l) => /Roll it in Resolve/.test(l.text))).toBe(false);
  });

  it('not found: the search is rolled and the library is as it was; a living person does not search again', () => {
    // a 5: 15 + 5 = 20, one short of 21
    let x = sagaWith(true);
    const { state } = advanceSeason(x, data, opts(5));
    expect(searches(state.characters[0])).toHaveLength(1);
    expect(state.covenants[0].library.some((b) => b.title === SOLOMON_TITLE)).toBe(false);
    expect(state.characters[0].holy?.search).toBeUndefined();
    // "a single season in search of a copy": the rest of 1220 and all of 1221 go to their standing activity
    x = state;
    for (let i = 0; i < 8; i++) x = advanceSeason(x, data, opts(5)).state;
    expect(searches(x.characters[0]).map((e) => `${e.season} ${e.year}`)).toEqual(['Spring 1220']);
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
    // a spell they know is not invented again
    const names = worked(g).map((e) => e.summary);
    expect(new Set(names).size, names.join(' | ')).toBe(names.length);
  });

  it('makes a tattoo they already wear only once: the next years go to another', () => {
    let x = gruagach(30);
    for (let i = 0; i < 16; i++) x = advanceSeason(x, data, opts(5)).state;
    const [g] = x.characters;
    const tattoos = g.items.filter((i) => i.name.startsWith('Tattoo: ')).map((i) => i.name);
    expect(worked(g)).toHaveLength(4);
    expect(new Set(tattoos).size, tattoos.join(' | ')).toBe(tattoos.length);
  });
});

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

const holyWorked = (c: Character) => c.seasonLog.filter((e) => e.summary.startsWith('Holy work: '));

describe('a living holy person works a season of holy work on the clock', () => {
  it('a Major amulet begun with the card’s defaults, worked a season a year until it is made, told', () => {
    let x = advanceSeason(amuletMaker(), data, opts(5)).state;
    expect(x.characters[0].holy?.works).toMatchObject([{ kind: 'amulet', name: 'A Major amulet', target: 10, progress: 5, seasons: 1, method: 'invocation', power: 'blessing' }]);
    expect((x.saga.tribunalNews ?? []).map((n) => n.text)).toContain('Miriam wrote holy names onto an amulet.');
    for (let i = 0; i < 4; i++) x = advanceSeason(x, data, opts(5)).state;
    const [m] = x.characters;
    expect(holyWorked(m).map((e) => e.summary)).toEqual(['Holy work: A Major amulet', 'Holy work: A Major amulet']);
    expect(m.holy?.works?.[0]).toMatchObject({ progress: 10, done: true });
    expect((x.saga.tribunalNews ?? []).map((n) => n.text)).toContain('Miriam finished writing a holy amulet.');
  });

  it('Unlog of the season that began a work takes the work off again', () => {
    const { state } = advanceSeason(amuletMaker(), data, opts(5));
    const m = state.characters[0];
    const r = unlogSeason(m, holyWorked(m)[0].uid, state.covenants);
    expect(r.ok).toBe(true);
    expect(m.holy).toBeUndefined();
  });
});

const built = (c: Character) => c.seasonLog.filter((e) => /^(Building|Repairs): /.test(e.summary));

describe('a living mason works a season on a great building on the clock', () => {
  it('the great tower begun, as the card opens, and raised 20 feet a year; told; Unlog takes the year’s work back', () => {
    let x = advanceSeason(mason(), data, opts(5)).state;
    expect(x.covenants[0].buildings?.map((b) => [b.name, b.height])).toEqual([['The great tower', 20]]);
    expect((x.saga.tribunalNews ?? []).map((n) => n.text)).toContain('Gerhard laid the footings of the great tower and raised it 20 feet.');
    for (let i = 0; i < 4; i++) x = advanceSeason(x, data, opts(5)).state;
    const [g] = x.characters;
    expect(built(g).map((e) => e.summary)).toEqual(['Building: The great tower', 'Building: The great tower']);
    expect(x.covenants[0].buildings?.map((b) => b.height)).toEqual([40]);
    expect((x.saga.tribunalNews ?? []).map((n) => n.text)).toContain('Gerhard raised the great tower another 20 feet, to 40 feet high.');
    expect(unlogSeason(g, built(g)[1].uid, x.covenants).ok).toBe(true);
    expect(x.covenants[0].buildings?.map((b) => b.height)).toEqual([20]);
  });
});

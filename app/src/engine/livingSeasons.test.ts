// A living covenant's people work their tradition's seasons on the clock, through the same work the season
// cards do (livingSeasons.ts; owner.md, Decided; roadmap Batch H, item 1). The devotee's search for the Book
// of Solomon: "A character who searches for the book for a season makes an Intelligence + Divine Lore stress
// roll against an Ease Factor of 21" (RoP: The Divine, Finding a Text), Divine Lore being Dominion Lore in
// the core rules.
import { describe, expect, it } from 'vitest';
import { buildGameData } from '../data';
import { newSaga } from '../store/store';
import { ensureAbility, newCharacter } from './character/factory';
import { newCovenant } from './covenant';
import { SOLOMON_TITLE } from './seasonRolls';
import { DEFAULT_ADVANCE, advanceSeason } from './time';
import type { Character } from './types';

const data = buildGameData();
/** Dice that always land on this face (0 to 9). */
const face = (f: number) => () => (f + 0.5) / 10;

/** A Gifted magus of a living covenant (or a player's), with Int 5 and Dominion Lore 10: 15 to search with. */
function sagaWith(living: boolean, standing: Character['standing'] = { kind: 'auto' }) {
  const s = newSaga('Test');
  s.currentYear = 1220;
  s.currentSeason = 'Spring';
  const cov = newCovenant(s.id, 1220);
  if (living) cov.living = { book: 'gotf', key: 'test', tribunal: 'rhine', addedYear: 1220 } as NonNullable<typeof cov.living>;
  const m = newCharacter('magus', s.id);
  m.name = 'Ulla';
  m.creation.finalized = true;
  m.characteristics = { Int: 5, Per: 0, Str: 0, Sta: 0, Pre: 0, Com: 0, Dex: 0, Qik: 0 };
  ensureAbility(m, 'dominion-lore', { apprenticeship: 275 }); // Dominion Lore 10
  m.covenantId = cov.id;
  m.standing = standing;
  cov.memberIds.push(m.id);
  return { saga: s, characters: [m], covenants: [cov] };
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

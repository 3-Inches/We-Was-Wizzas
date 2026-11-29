// The people the tests of the living covenants' tradition seasons build (livingSeasons.ts; roadmap Batch H):
// one of each tradition whose season a card works, each nobody's to play, in a saga of their own. Shared by
// src/engine/livingSeasons.test.ts, the Unlog check (src/engine/unlogEverySeason.test.ts) and the test that
// every season card's kind is worked by the clock (src/ui/pages/livingEverySeason.test.ts).
import { buildGameData } from '../../data';
import { newSaga } from '../../store/store';
import { addVirtue, ensureAbility, newCharacter } from '../character/factory';
import { newCovenant } from '../covenant';
import type { SagaState } from '../time';
import type { Character } from '../types';

const data = buildGameData();

/** A saga of one character, of a living covenant (or a player's). */
export function livingSaga(m: Character, living = true, standing: Character['standing'] = { kind: 'auto' }): SagaState {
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
export function sagaWith(living: boolean, standing: Character['standing'] = { kind: 'auto' }) {
  const m = newCharacter('magus', 's1');
  m.name = 'Ulla';
  m.characteristics = { Int: 5, Per: 0, Str: 0, Sta: 0, Pre: 0, Com: 0, Dex: 0, Qik: 0 };
  ensureAbility(m, 'dominion-lore', { apprenticeship: 275 }); // Dominion Lore 10
  return livingSaga(m, living, standing);
}

/** A folk witch with Healing 4, Folk Witch Magic Theory 4 and Int 2 (HMRE, Folk Witches), and `corpus` pawns of Corpus vis in her purse. */
export function witch(corpus: number) {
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

/**
 * A Philosophical elementalist (HMRE, Elementalists) with Refining 5, Int 3, and the Forms given, aged 30:
 * a longevity potion takes 6 pawns (the age ÷ 5), and an elementalist spends no more vis than the Forms
 * added together. The covenant's aura is Magic 3.
 */
export function elementalist(forms: Record<string, number>, pawns: number) {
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

/**
 * A gruagach of Give 15 and Blessing 15 (HMRE, Gruagachan), Pictish 3 and Int 4, in a Magic aura of 3: a Lab
 * Total of 40, twice the level of the book's Give Blessing spells (20), so a tattoo of one takes 2 pawns
 * (Creo, Rego, Corpus, Mentem or Animal); with `pawns` of Corpus in the purse.
 */
export function gruagach(pawns: number) {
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

/**
 * A Gifted vitki (HMRE, Vitkir) with Berkanan 15, Rune Magic 3 and Int 3, in a Magic aura of 3: a Lab Total of
 * 24 for Berkanan, their best rune, 24 levels a season (HMRE line 6427). The book's one script of Berkanan
 * alone is of level 20.
 */
export function vitki(algiz = 0) {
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

/**
 * A learned magician (HMRE, Learned Magicians) with Tueor and Salutem, nobody's to play. With Int 3 and
 * Artes Liberales 2 in a Magic aura of 3, a Lab Total of 24, times five against the book's first charm of
 * the pair, of level 15 (HMRE line 4559: "a learned magician may multiply his Lab Total by five"): invented
 * in a season. With `slow`, Int 0, no Artes Liberales and no aura: a Lab Total of 4, 20 − 15 = 5 a season.
 */
export function learned(slow = false) {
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

/**
 * A holy maker of amulets (Realms of Power: The Divine, Mythic Judaism): Dex 3 + Craft Amulets 6 +
 * Invocation 3 + Blessing 3 = 15, against the card's level of 10 for a Major amulet begun, +5 a season.
 */
export function amuletMaker() {
  const c = newCharacter('companion', 's1');
  c.name = 'Miriam';
  c.age = 30;
  c.characteristics = { Int: 0, Per: 0, Str: 0, Sta: 0, Pre: 0, Com: 0, Dex: 3, Qik: 0 };
  ensureAbility(c, 'craft-amulets', { apprenticeship: 105 }); // 6
  ensureAbility(c, 'invocation', { apprenticeship: 30 }); // 3
  ensureAbility(c, 'blessing', { apprenticeship: 30 }); // 3
  return livingSaga(c);
}

/** A master mason of a living covenant: Craft: Mason 5, a level of 20 feet a season (Hermetic Projects, the Great Tower). */
export function mason() {
  const c = newCharacter('companion', 's1');
  c.name = 'Gerhard';
  c.age = 30;
  c.characteristics = { Int: 2, Per: 0, Str: 0, Sta: 0, Pre: 0, Com: 0, Dex: 0, Qik: 0 };
  ensureAbility(c, 'craft-type', { apprenticeship: 75 }, 'Mason'); // 5
  return livingSaga(c);
}

/**
 * One of each tradition, each of whom the clock gives a season of it at once: the devotee, the folk witch
 * with Corpus vis, the elementalist with vis for a longevity potion, the gruagach with vis for a tattoo, the
 * vitki, the learned magician, the maker of holy amulets and the mason. Each in a saga of their own.
 */
export const LIVING_PEOPLE: [string, () => SagaState][] = [
  ['a devotee of the Ars Notoria', () => sagaWith(true)],
  ['a folk witch', () => witch(10)],
  ['an elementalist', () => elementalist({ fire: 50, water: 30 }, 8)],
  ['a gruagach', () => gruagach(3)],
  ['a vitki', () => vitki()],
  ['a learned magician', () => learned()],
  ['a maker of holy amulets', () => amuletMaker()],
  ['a mason', () => mason()],
];

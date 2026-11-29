// Every season card's kind is worked by the clock for one of a living covenant's people who may work it
// (roadmap Batch H, item 4; owner.md, Decided: they work their tradition's seasons, told in the Tribunal's
// news). As src/ui/pages/unlogEverySeason.test.tsx presses every card, this runs each card a character's
// season in full draws as their own work (seasonCards) through the clock: a card of a tradition must have
// its season in livingSeasons.ts, which logs it and tells it. A card added later fails here until the clock
// can work it, or is named below as one the clock works another way.
import { describe, expect, it } from 'vitest';
import { buildGameData } from '../../data';
import { deriveCharacter } from '../../engine/character/derive';
import { characterContext, covenantOf } from '../../engine/context';
import { HEDGE_TRADITIONS, TRADITION_SEASONS } from '../../engine/livingSeasons';
import { LIVING_PEOPLE } from '../../engine/testing/livingPeople';
import { sagaFixtures } from '../../engine/testing/unlogCheck';
import { DEFAULT_ADVANCE, advanceSeason, type SagaState } from '../../engine/time';
import { seasonCards, type SeasonCard } from './seasonCards';

const data = buildGameData();

/**
 * How the clock works each card for one nobody plays. A tradition's card: its season in livingSeasons.ts.
 * A Hermetic laboratory's and a trade's: the standing activity (time.ts, runStanding: lab projects, a
 * longevity ritual among them, and a workshop), the living covenants' priorities (living.ts) and their
 * apprentices (tribunalLife.ts). The rest are not a season's work.
 */
const CLOCK: Record<SeasonCard, 'tradition' | 'standing' | 'not a season'> = {
  hedge: 'tradition', holy: 'tradition', devotion: 'tradition', mason: 'tradition',
  workshop: 'standing', lab: 'standing', research: 'standing', longevity: 'standing', apprentice: 'standing',
  plan: 'not a season', standing: 'not a season', priorities: 'not a season', mastery: 'not a season', insight: 'not a season',
  log: 'not a season', aging: 'not a season', mysteries: 'not a season', writing: 'not a season',
};

/** The cards this character's season in full draws as their own work. */
function ownCards(st: SagaState, id: string): SeasonCard[] {
  const c = st.characters.find((x) => x.id === id)!;
  const d = deriveCharacter(c, data, st.saga.houseRules);
  return seasonCards(c, d, st.saga, characterContext(c, st.covenants, data).covenant).shown.filter((s) => s.group === 'own').map((s) => s.card);
}

describe('every season card’s kind is worked by the clock for a living person who may work it', () => {
  it('draws each own card only where the clock can work it', () => {
    const odd: string[] = [];
    const drawn = new Set<SeasonCard>();
    const sagas: [string, SagaState][] = [...sagaFixtures(), ...LIVING_PEOPLE.map(([n, f]) => [n, f()] as [string, SagaState])];
    for (const [name, st] of sagas)
      for (const c of st.characters.filter((x) => x.creation.finalized && !x.wounds.dead)) {
        for (const card of ownCards(st, c.id)) {
          drawn.add(card);
          if (!CLOCK[card]) odd.push(`${name}: ${c.name} draws ${card}, a card not named here: give the clock its season (livingSeasons.ts), or say how the clock works it`);
          if (CLOCK[card] === 'not a season') odd.push(`${name}: ${c.name} draws ${card} as their own season's work`);
          if (CLOCK[card] === 'tradition' && !TRADITION_SEASONS.some((t) => t.card === card)) odd.push(`${name}: ${c.name} draws ${card}, which the clock does not work`);
        }
      }
    expect(odd).toEqual([]);
    // each card of a tradition is drawn by someone here, so the test below reaches it
    for (const [card, how] of Object.entries(CLOCK)) if (how === 'tradition') expect([...drawn], card).toContain(card);
  });

  it.each(LIVING_PEOPLE)('%s: the clock works the season of each tradition card they draw, logs it and tells it', (_name, make) => {
    const st = make();
    const [c0] = st.characters;
    const cards = ownCards(st, c0.id).filter((k) => CLOCK[k] === 'tradition');
    expect(cards.length).toBeGreaterThan(0);
    const { state } = advanceSeason(st, data, { ...DEFAULT_ADVANCE, rollAging: false, rng: () => 0.55 });
    const c = state.characters.find((x) => x.id === c0.id)!;
    const e = c.seasonLog.find((x) => TRADITION_SEASONS.some((t) => t.titled.test(x.summary)));
    expect(e, 'a season of their tradition logged').toBeDefined();
    const t = TRADITION_SEASONS.find((x) => x.titled.test(e!.summary))!;
    expect(cards).toContain(t.card);
    // a hedge season is of a tradition they follow
    if (t.tradition) expect(HEDGE_TRADITIONS[t.tradition](c, deriveCharacter(c, data, state.saga.houseRules)), e!.summary).toBe(true);
    expect(e!.told, e!.summary).toBeTruthy();
    expect((state.saga.tribunalNews ?? []).map((n) => n.text), e!.summary).toContain(`${c.name} ${e!.told}.`);
    expect(covenantOf(c, state.covenants)?.living).toBeDefined();
  });

  it('the clock works a season of each hedge tradition the hedge card is drawn for', () => {
    // the hedge card is one card for every tradition (seasonCards.ts draws it for one who follows any of HEDGE_TRADITIONS)
    expect(Object.keys(HEDGE_TRADITIONS).filter((k) => !TRADITION_SEASONS.some((t) => t.tradition === k))).toEqual([]);
    expect(TRADITION_SEASONS.filter((t) => t.card === 'hedge' && !t.tradition).map((t) => String(t.titled))).toEqual([]);
  });

  it('reaches every season of a tradition the clock works', () => {
    const reached = new Set<number>();
    for (const [, make] of LIVING_PEOPLE) {
      const { state } = advanceSeason(make(), data, { ...DEFAULT_ADVANCE, rollAging: false, rng: () => 0.55 });
      for (const e of state.characters[0].seasonLog) TRADITION_SEASONS.forEach((t, i) => t.titled.test(e.summary) && reached.add(i));
    }
    expect(TRADITION_SEASONS.map((t, i) => (reached.has(i) ? '' : `${t.card} ${t.titled}`)).filter(Boolean)).toEqual([]);
  });
});

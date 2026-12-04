// @vitest-environment jsdom
// The Raise an army card, pressed as a player would (Batch N). The Affinity roll is made once and stands
// (owner point 2): it is kept on the saga as a muster, with the rank, wealth and home ground it was made
// at, so leaving the card and coming back gives no second roll; raising the army takes the muster's
// place; and a lord raises one army a season, so raising and rolling again gives none either. A lord
// with no Affinity makes no roll (LoM line 4116).
import { describe, expect, it, vi } from 'vitest';
vi.mock('idb-keyval', () => ({ get: async () => undefined, set: async () => undefined, del: async () => undefined }));
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { buildGameData } from '../../data';
import { addVirtue, newCharacter } from '../../engine/character/factory';
import { newCovenant } from '../../engine/covenant';
import { newSaga, useStore } from '../../store/store';
import { RaiseArmyCard } from './RaiseArmyCard';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const data = buildGameData();

function setUp() {
  const s = newSaga('Test');
  s.currentYear = 1221;
  s.currentSeason = 'Spring';
  const cov = newCovenant(s.id, 1220);
  const c = newCharacter('companion', s.id);
  c.name = 'Sir Hugh';
  addVirtue(c, data, 'landed-noble', 'Major');
  c.creation.finalized = true;
  c.covenantId = cov.id;
  useStore.setState({ sagas: { [s.id]: s }, characters: { [c.id]: c }, covenants: { [cov.id]: cov } });
  return { sagaId: s.id, charId: c.id };
}

async function mount(sagaId: string, charId: string) {
  const el = document.createElement('div');
  document.body.appendChild(el);
  const root = createRoot(el);
  await act(async () =>
    root.render(
      <MemoryRouter initialEntries={[`/?who=${charId}`]}>
        <RaiseArmyCard saga={useStore.getState().sagas[sagaId]} />
      </MemoryRouter>,
    ),
  );
  return {
    el,
    button: (name: string | RegExp) => [...el.querySelectorAll('button')].find((b) => (typeof name === 'string' ? b.textContent === name : name.test(b.textContent ?? ''))),
    close: () => {
      act(() => root.unmount());
      el.remove();
    },
  };
}

const armies = (sagaId: string) => useStore.getState().sagas[sagaId].armies ?? [];

describe('the Raise an army card', () => {
  it('rolls Affinity once a season: the roll stands when the card is left, and raising leaves no second roll', async () => {
    const { sagaId, charId } = setUp();
    let v = await mount(sagaId, charId);
    // a Landed Noble starts at no Affinity: no roll (LoM line 4116)
    expect(v.el.textContent).toContain('A lord with no Affinity leads no region');
    expect(v.button('Roll Affinity')).toBeUndefined();
    const affinity = [...v.el.querySelectorAll('select')].find((x) => [...x.options].some((o) => o.textContent?.startsWith('+4')))!;
    await act(async () => {
      affinity.value = '4';
      affinity.dispatchEvent(new Event('change', { bubbles: true }));
    });
    const spy = vi.spyOn(Math, 'random').mockReturnValue(0.85); // a simple die of 9
    await act(async () => v.button('Roll Affinity')!.click());
    spy.mockRestore();
    expect(armies(sagaId)).toHaveLength(1);
    const muster = armies(sagaId)[0];
    expect(muster.draft).toBe(true);
    expect(muster.title).toBe('landed-noble');
    expect(muster.affinity!.parts.find((p) => p.label === 'Affinity')?.value).toBe(4);
    v.close();

    // back to the card: the roll stands, and the rank is locked to it
    v = await mount(sagaId, charId);
    expect(v.button('Roll Affinity')).toBeUndefined();
    expect(v.el.textContent).toContain(`Affinity roll: ${muster.affinity!.total}`);
    expect(v.el.textContent).toContain('as the Affinity roll was made this season');
    await act(async () => v.button('Raise the army')!.click());
    expect(armies(sagaId)).toHaveLength(1);
    const army = armies(sagaId)[0];
    expect(army.draft).toBeUndefined();
    expect(army.affinity).toEqual(muster.affinity);
    v.close();

    // raised, then back again: one army a season, so no roll and no second army
    v = await mount(sagaId, charId);
    expect(v.el.textContent).toContain(`Sir Hugh raised ${army.name} this season`);
    expect(v.button('Roll Affinity')).toBeUndefined();
    expect(v.button('Raise the army')).toBeUndefined();
    v.close();

    // disbanded, the record stays, and still no second army this season
    useStore.getState().updateSaga(sagaId, (s) => void (s.armies![0].disbanded = { year: 1221, season: 'Spring' }));
    v = await mount(sagaId, charId);
    expect(v.el.textContent).toContain('this season, since disbanded');
    expect(v.button('Raise the army')).toBeUndefined();
    v.close();
  });

  it('reads the wealth after a loan, until it is paid back', async () => {
    const { sagaId, charId } = setUp();
    useStore.getState().updateSaga(sagaId, (s) => {
      s.currentSeason = 'Summer';
      s.armies = [
        {
          id: 'a', name: 'The first host', lord: { characterId: charId, name: 'Sir Hugh' }, side: 'troupe', title: 'landed-noble', wealth: 'average', year: 1221, season: 'Spring',
          groups: { infantry: 1, baggage: 1 }, raised: [], hired: { pounds: 2, from: 'budget', loan: { becomes: 'poor', pounds: 10 } },
        },
      ];
    });
    let v = await mount(sagaId, charId);
    expect(v.el.textContent).toContain('Poor since borrowing for The first host');
    // the year's purse: a Poor Landed Noble's 0 £, the 10 £ borrowed in Spring, less the 2 £ spent
    expect(v.el.textContent).toContain('a year’s at a time: 8 £');
    v.close();
    useStore.getState().updateSaga(sagaId, (s) => void (s.armies![0].hired!.loan!.repaid = true));
    v = await mount(sagaId, charId);
    expect(v.el.textContent).not.toContain('since borrowing');
    v.close();
  });
});

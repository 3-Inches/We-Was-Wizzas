// @vitest-environment jsdom
// The battle card, pressed as a player would (Batch O): begin a battle between the troupe's army and the
// enemy's, roll each commander's Deployment Total, lead an event, mark it won (the enemy loses groups,
// LoM line 4334), and end the battle: each hero gains a Confidence Point for each event won, and the
// commander 1 experience point toward a Reputation (line 4446), given once. An event whose total is
// short of its Ease Factor cannot be marked won.
import { describe, expect, it, vi } from 'vitest';
vi.mock('idb-keyval', () => ({ get: async () => undefined, set: async () => undefined, del: async () => undefined }));
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { fightingGroups, raiseArmy } from '../../engine/battle';
import { newCharacter } from '../../engine/character/factory';
import { newCovenant } from '../../engine/covenant';
import { useSaga } from '../../store/hooks';
import { newSaga, useStore } from '../../store/store';
import { BattleCard } from './BattleCard';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function setUp() {
  const s = newSaga('Test');
  s.currentYear = 1221;
  s.currentSeason = 'Summer';
  const when = { year: 1221, season: 'Summer' as const };
  s.armies = [
    raiseArmy({ name: 'Our host', lord: { name: 'Count Otto' }, side: 'troupe', title: 'earl', wealth: 'average', homeGround: true, parts: [{ source: 'mercenaries', groups: { infantry: 20 } }] }, when, 'ours'),
    raiseArmy({ name: 'The raiders', lord: { name: 'Duke Hugo' }, side: 'enemy', title: 'duke', wealth: 'average', homeGround: false, parts: [{ source: 'mercenaries', groups: { infantry: 10 } }] }, when, 'theirs'),
  ];
  const cov = newCovenant(s.id, 1220);
  const c = newCharacter('companion', s.id);
  c.name = 'Ada';
  c.creation.finalized = true;
  c.covenantId = cov.id;
  useStore.setState({ sagas: { [s.id]: s }, characters: { [c.id]: c }, covenants: { [cov.id]: cov } });
  return { sagaId: s.id, charId: c.id };
}

// the card as the page gives it: the saga as it is now in the store
function Live({ sagaId }: { sagaId: string }) {
  const s = useSaga(sagaId);
  return s ? <BattleCard saga={s} /> : null;
}

async function mount(sagaId: string) {
  const el = document.createElement('div');
  document.body.appendChild(el);
  const root = createRoot(el);
  await act(async () =>
    root.render(
      <MemoryRouter>
        <Live sagaId={sagaId} />
      </MemoryRouter>,
    ),
  );
  return {
    el,
    buttons: (re: RegExp) => [...el.querySelectorAll('button')].filter((b) => re.test(b.textContent ?? '')),
    choose: async (option: string) => {
      const sel = [...el.querySelectorAll('select')].find((x) => [...x.options].some((o) => o.value === option))!;
      await act(async () => {
        sel.value = option;
        sel.dispatchEvent(new Event('change', { bubbles: true }));
      });
    },
    close: () => {
      act(() => root.unmount());
      el.remove();
    },
  };
}

const saga = (id: string) => useStore.getState().sagas[id];

describe('the battle card', () => {
  it('fights a battle through: deployment, an event won, and the aftermath given once', async () => {
    const { sagaId, charId } = setUp();
    let v = await mount(sagaId);
    await act(async () => v.buttons(/^Begin a battle/)[0].click());
    const b0 = saga(sagaId).battles![0];
    expect(b0.troupe.armyIds).toEqual(['ours']);
    expect(b0.enemy.armyIds).toEqual(['theirs']);
    v.close();

    // Ada leads, and takes part
    useStore.getState().updateSaga(sagaId, (s) => {
      s.battles![0].heroes = [charId];
      s.battles![0].troupe.commander = { characterId: charId, name: 'Ada' };
      s.battles![0].enemy.commander = { name: 'Duke Hugo', int: 0, areaLore: 2, presence: 0, leadership: 3 };
    });
    v = await mount(sagaId);
    const spy = vi.spyOn(Math, 'random').mockReturnValue(0.55); // a stress die of 5
    for (const btn of v.buttons(/^Roll the Deployment Total/)) await act(async () => btn.click());
    spy.mockRestore();
    const b1 = saga(sagaId).battles![0];
    expect(b1.troupe.deployment?.commander?.total).toBe(5);
    expect(b1.enemy.deployment?.commander?.total).toBe(7); // Intelligence 0 + Area Lore 2 + 5
    expect(v.el.textContent).toContain('Territorial Advantage');

    // a heroic stand: Heroic Gesture 4 + I Stand Alone 4 + Special 3, the Territorial Advantage of −2, and
    // Weight of Numbers +2 for twice the enemy's groups
    await v.choose('heroic');
    await v.choose('alone');
    await v.choose('special');
    await act(async () => v.buttons(/^Begin the event$/)[0].click());
    const e = saga(sagaId).battles![0].events[0];
    expect(e.total).toBe(4 + 4 + 3 - 2 + 2);
    const won = v.buttons(/^Won$/)[0] as HTMLButtonElement;
    expect(won.disabled).toBe(false);
    const before = fightingGroups(saga(sagaId).armies!.find((a) => a.id === 'theirs')!.groups);
    await act(async () => won.click());
    expect(saga(sagaId).battles![0].events[0].won).toBe(true);
    // the losing commander rolls Morale before the next event begins (line 4338)
    expect(v.buttons(/^Begin the event$/)).toHaveLength(0);
    expect(v.el.textContent).toContain('Roll Morale for Duke Hugo first');
    const hold = vi.spyOn(Math, 'random').mockReturnValue(0.95);
    await act(async () => v.buttons(/^Roll Morale for Duke Hugo/)[0].click());
    hold.mockRestore();
    expect(v.buttons(/^Begin the event$/)).toHaveLength(1);
    // the defeated lose the event's Size (4) times the winner's Weight of Numbers (2) in groups
    expect(fightingGroups(saga(sagaId).armies!.find((a) => a.id === 'theirs')!.groups)).toBe(before - 8);

    // the aftermath: a victory, one event won
    const conf = useStore.getState().characters[charId].confidence.points;
    await v.choose('won');
    await act(async () => v.buttons(/^End the battle: won/)[0].click());
    const ada = useStore.getState().characters[charId];
    expect(ada.confidence.points).toBe(conf + 1);
    expect(ada.reputations.map((r) => r.text)).toContain('Victorious commander');
    expect(saga(sagaId).battles![0].outcome).toBe('won');
    expect(saga(sagaId).battles![0].ended).toEqual({ year: 1221, season: 'Summer' });
    v.close();

    // ended, it is past: no second reward, and a new battle can begin
    v = await mount(sagaId);
    expect(v.buttons(/^End the battle/)).toHaveLength(0);
    expect(v.el.textContent).toContain('Battles fought (1)');
    expect(v.buttons(/^Begin a battle/)).toHaveLength(1);
    v.close();
  });

  it('will not mark won an event whose total is short of its Ease Factor', async () => {
    const { sagaId, charId } = setUp();
    useStore.getState().updateSaga(sagaId, (s) => {
      s.battles = [{ id: 'b', name: '', year: 1221, season: 'Summer', heroes: [charId], events: [], troupe: { armyIds: ['ours'], commander: { name: 'Otto' } }, enemy: { armyIds: ['theirs'], commander: { name: 'Hugo' } } }];
    });
    const v = await mount(sagaId);
    // Defend, Lesser, Inexpensive: an Event Bonus of 0 against 9
    await v.choose('lesser');
    await v.choose('inexpensive');
    await act(async () => v.buttons(/^Begin the event$/)[0].click());
    expect((v.buttons(/^Won$/)[0] as HTMLButtonElement).disabled).toBe(true);
    expect(v.el.textContent).toContain('cannot win');
    v.close();
  });

  it('gives no Confidence to a hero who fell in the battle', async () => {
    const { sagaId, charId } = setUp();
    const bran = newCharacter('companion', sagaId);
    bran.name = 'Bran';
    bran.creation.finalized = true;
    bran.wounds.dead = true;
    useStore.setState((st) => ({ characters: { ...st.characters, [bran.id]: bran } }));
    useStore.getState().updateSaga(sagaId, (s) => {
      s.battles = [{ id: 'b', name: '', year: 1221, season: 'Summer', heroes: [charId, bran.id], events: [{ uid: 'e', ease: 9, characterId: charId, name: 'Ada', maneuver: 'heroic', size: 'alone', enemy: 'special', total: 11, parts: [], weight: 0, won: true, morale: { who: 'Hugo', parts: [], die: 9, dieText: '9', botch: false, total: 9, ease: 6, ok: true } }], troupe: { armyIds: ['ours'], commander: { name: 'Otto' } }, enemy: { armyIds: ['theirs'], commander: { name: 'Hugo' } } }];
    });
    const before = useStore.getState().characters[bran.id].confidence.points;
    const ada = useStore.getState().characters[charId].confidence.points;
    const v = await mount(sagaId);
    await v.choose('won');
    await act(async () => v.buttons(/^End the battle: won/)[0].click());
    expect(useStore.getState().characters[bran.id].confidence.points).toBe(before);
    expect(useStore.getState().characters[charId].confidence.points).toBe(ada + 1);
    v.close();
  });

  it('takes back the baggage’s bad Reputation with the event, in one Undo (line 4332)', async () => {
    const { sagaId, charId } = setUp();
    useStore.getState().updateSaga(sagaId, (s) => {
      s.battles = [{ id: 'b', name: '', year: 1221, season: 'Summer', heroes: [charId], events: [], troupe: { armyIds: ['ours'], commander: { name: 'Otto' } }, enemy: { armyIds: ['theirs'], commander: { name: 'Hugo' } } }];
    });
    const v = await mount(sagaId);
    await v.choose('baggage');
    await act(async () => v.buttons(/^Begin the event$/)[0].click());
    expect(saga(sagaId).battles![0].events).toHaveLength(1);
    expect(useStore.getState().characters[charId].reputations.map((r) => r.text)).toEqual(['Fell upon the baggage']);
    await act(async () => void useStore.getState().undo());
    expect(saga(sagaId).battles![0].events).toHaveLength(0);
    expect(useStore.getState().characters[charId].reputations).toEqual([]);
    v.close();
  });
});

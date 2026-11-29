// @vitest-environment jsdom
// The Witch Moon card, pressed as a player would (roadmap Batch H, item 2): its month's end is the engine's
// (folkWitch.ts, witchMoonMonth), which the clock rolls too for a living covenant's witch. "At the end of each
// month … the folk witch rolls Stamina − Warping Score + stress die against an Ease Factor of 6" (HMRE, The
// Witch Moon, line 2069); a month more adds a Warping Point.
import { describe, expect, it, vi } from 'vitest';
vi.mock('idb-keyval', () => ({ get: async () => undefined, set: async () => undefined, del: async () => undefined }));
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { buildGameData } from '../../data';
import { addVirtue, newCharacter } from '../../engine/character/factory';
import { newCovenant } from '../../engine/covenant';
import { useStore, newSaga } from '../../store/store';
import { useCharEditor } from '../character/useChar';
import { WitchMoonCard } from './FolkWitchPart';
import type { Character } from '../../engine/types';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const data = buildGameData();

function Card({ sagaId, charId }: { sagaId: string; charId: string }) {
  return <WitchMoonCard ed={useCharEditor({ sagaId, charId })} />;
}

/** A witch of Sta 2 under the Witch Moon of Warping Score 1 (5 points), the Resolve line owed. */
function witch() {
  const s = newSaga('Test');
  const cov = newCovenant(s.id, 1220);
  const c = newCharacter('companion', s.id);
  addVirtue(c, data, 'folk-witch', 'Free');
  addVirtue(c, data, 'witch-healing', 'Major');
  c.characteristics = { Int: 0, Per: 0, Str: 0, Sta: 2, Pre: 0, Com: 0, Dex: 0, Qik: 0 };
  Object.assign(c, { warpingPoints: 5 }); // Warping Score 1, on the sheet before the Moon began
  c.covenantId = cov.id;
  c.folkWitch = { witchMoon: { months: 0, warpingScore: 1, pointsGained: 0 } };
  c.owed = [{ uid: 'wm', year: 1220, season: 'Spring', kind: 'witch-moon', text: 'Warping Score 1: the Witch Moon begins.', points: 5 }];
  return { saga: s, characters: [c], covenants: [cov] };
}

async function press(face: number): Promise<{ c: Character; text: string }> {
  const st = witch();
  useStore.setState({ sagas: { [st.saga.id]: st.saga }, characters: { [st.characters[0].id]: st.characters[0] }, covenants: { [st.covenants[0].id]: st.covenants[0] } });
  const el = document.createElement('div');
  document.body.appendChild(el);
  const root = createRoot(el);
  const spy = vi.spyOn(Math, 'random').mockReturnValue((face + 0.5) / 10);
  await act(async () => root.render(<Card sagaId={st.saga.id} charId={st.characters[0].id} />));
  const b = [...el.querySelectorAll('button')].find((x) => x.textContent === "Roll the month's end")!;
  await act(async () => b.click());
  spy.mockRestore();
  const text = el.textContent ?? '';
  act(() => root.unmount());
  el.remove();
  return { c: useStore.getState().characters[st.characters[0].id], text };
}

describe('the Witch Moon card’s month’s end', () => {
  it('a 4: Sta 2 − Warping Score 1 + 4 = 5, short of 6, so it goes on, a Warping Point more', async () => {
    const { c, text } = await press(4);
    expect(text).toContain('Month 1 of the Witch Moon, a Medium Wound of fever (a disease): Stamina − Warping Score 1 + stress die 4 = 5 against 6.');
    expect(text).toContain('It goes on another month: 1 Warping Point.');
    expect(c.warpingPoints).toBe(6);
    expect(c.folkWitch?.witchMoon).toEqual({ months: 1, warpingScore: 1, pointsGained: 1 });
    expect(c.owed).toHaveLength(1);
  });

  it('a 5: 1 + 5 = 6, and it passes within the Warping Score’s months, a good experience; the Resolve line is settled', async () => {
    const { c, text } = await press(5);
    expect(text).toContain('= 6 against 6.');
    expect(text).toContain('It passes. A good experience: 5 experience points');
    expect(c.warpingPoints).toBe(5);
    expect(c.folkWitch?.witchMoon).toBeUndefined();
    expect(c.owed).toBeUndefined();
  });
});

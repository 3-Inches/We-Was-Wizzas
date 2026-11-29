// @vitest-environment jsdom
// Batch G, item 9 (#90's review, F8): the Unlog button on one student of a lesson takes back the teacher's
// season and every student's (owner.md, Decided, 19 November 2026), and asks first, naming each.
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('idb-keyval', () => ({ get: async () => undefined, set: async () => undefined, del: async () => undefined }));
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { ensureAbility, newCharacter } from '../../engine/character/factory';
import { applySeason, newSeasonEntry } from '../../engine/longterm';
import type { Character } from '../../engine/types';
import { newSaga, useStore } from '../../store/store';
import { Unlog } from './Unlog';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | undefined;
let el: HTMLDivElement | undefined;
afterEach(async () => {
  vi.restoreAllMocks();
  if (root) await act(async () => root!.unmount());
  el?.remove();
  root = undefined;
});

/** Odo teaches Latin to Ada and Bel; Ada then reads a Latin book. The button is Ada's lesson's. */
async function draw() {
  const saga = newSaga('Test');
  saga.currentYear = 1220;
  saga.currentSeason = 'Autumn';
  const [odo, ada, bel] = ['Odo', 'Ada', 'Bel'].map((name) => {
    const c = newCharacter('companion', saga.id);
    c.name = name;
    c.creation.finalized = true;
    return c;
  });
  const taught = newSeasonEntry(1220, 'Spring', 'teach', 'Taught Latin to Ada, Bel');
  taught.link = 'T1';
  odo.seasonLog.push(taught);
  const lessons = [ada, bel].map((s) => {
    const ab = ensureAbility(s, 'dead-language', {}, 'Latin');
    const e = newSeasonEntry(1220, 'Spring', 'taught', 'Taught by Odo: Latin (+9 xp)', { [`ability:${ab.uid}`]: 9 });
    e.link = 'T1';
    applySeason(s, e, 1);
    s.seasonLog.push(e);
    return e;
  });
  const read = newSeasonEntry(1220, 'Summer', 'study-book', 'Read a Latin grammar (+6 xp)', { [`ability:${ada.abilities[0].uid}`]: 6 });
  applySeason(ada, read, 1);
  ada.seasonLog.push(read);
  localStorage.clear();
  useStore.setState({ sagas: { [saga.id]: saga }, characters: Object.fromEntries([odo, ada, bel].map((c) => [c.id, c])), covenants: {} });
  el = document.createElement('div');
  document.body.appendChild(el);
  root = createRoot(el);
  await act(async () => root!.render(<Unlog c={ada} uid={lessons[0].uid} />));
  return { odo, ada, bel, read };
}

const logOf = (c: Character) => useStore.getState().characters[c.id].seasonLog.map((e) => e.summary);
const press = async () => {
  const b = [...el!.querySelectorAll('button')].find((x) => x.textContent === 'Unlog')!;
  expect(b.disabled).toBe(false);
  await act(async () => b.click());
};

describe('the Unlog button on one student of a lesson', () => {
  it('asks first, naming the teacher and the other student; Cancel changes nothing', async () => {
    const { odo, ada, bel } = await draw();
    const ask = vi.spyOn(window, 'confirm').mockReturnValue(false);
    await press();
    expect(ask).toHaveBeenCalledTimes(1);
    expect(ask.mock.calls[0][0]).toMatch(/^Unlog Spring 1220 for Ada\? It was logged with (Odo and Bel|Bel and Odo)’s seasons, and Unlog takes each of them back too\.$/);
    expect(logOf(odo)).toHaveLength(1);
    expect(logOf(ada)).toHaveLength(2);
    expect(logOf(bel)).toHaveLength(1);
  });

  it('OK takes back all three lesson seasons, and leaves Ada’s later season', async () => {
    const { odo, ada, bel } = await draw();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    await press();
    expect(logOf(odo)).toEqual([]);
    expect(logOf(bel)).toEqual([]);
    expect(logOf(ada)).toEqual(['Read a Latin grammar (+6 xp)']);
  });
});

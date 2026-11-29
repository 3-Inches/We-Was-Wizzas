// @vitest-environment jsdom
// What each season card of a tradition does, pinned through the card (roadmap Batch H). The hedge
// traditions', the holy, the devotion and the mason's cards work a season that the clock also works for a
// living covenant's people, so their work is the engine's, shared by both. This presses each button of
// those cards as a player would (testing/seasonPress.tsx), then each choice of each of their selects with
// each button, the dice and the ids fixed, and keeps what each press changed in the troupe's records and
// what the card then showed. The snapshot was taken before the work moved out of the cards; it must not
// change when the work moves, only when a rule does.
import { describe, expect, it, vi } from 'vitest';
vi.mock('idb-keyval', () => ({ get: async () => undefined, set: async () => undefined, del: async () => undefined }));
// ids counted from 1 before each press, so a press's records compare
let ids = 0;
vi.mock('../../util/id', () => ({ uid: () => `id${String(++ids).padStart(4, '0')}` }));
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { differences } from '../../engine/testing/unlogCheck';
import type { SagaState } from '../../engine/time';
import type { Character } from '../../engine/types';
import { NOT_WORK, Season, characters, choose, fill, load, prepared, pressAll, records } from './testing/seasonPress';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** The cards whose season's work the clock shares (Batch H): a tradition's, holy work, devotion and the mason's. */
const SHARED = /^(witch-kitchen|hedge-amulet|hedge-season|hedge-refining|gruagach-season|vitki-season|holy-works|holy-seasons|mason-season)$/;

/** A seeded stream for Math.random, from the start before each press. */
let seed = 1;
const random = () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};
const reset = () => {
  ids = 0;
  seed = 1;
};

interface Pin {
  what: string;
  /** what changed in the records, path by path, in full */
  changed: string[];
  /** what the card showed after the press */
  shown: string;
}

async function pin(b: HTMLButtonElement, what: string): Promise<Pin | undefined> {
  const section = b.closest('section[data-tour]');
  const card = section?.getAttribute('data-tour') ?? '';
  if (!SHARED.test(card)) return undefined;
  const before = records();
  await act(async () => b.click());
  const after = records();
  return { what: `${card} ${what}`, changed: differences(before, after, 10000, 100000), shown: (section?.textContent ?? '').replace(/\s+/g, ' ').trim() };
}

/** Each choice of each select of the shared cards, one select at a time, with each button of the card. */
async function everyChoice(st: SagaState, c: Character): Promise<Pin[]> {
  const out: Pin[] = [];
  const el = document.createElement('div');
  document.body.appendChild(el);
  const root = createRoot(el);
  const draw = async () => {
    reset();
    await act(async () => load(st));
  };
  const cards = () => [...el.querySelectorAll('section[data-tour]')].filter((s) => SHARED.test(s.getAttribute('data-tour') ?? ''));
  try {
    localStorage.clear();
    await draw();
    await act(async () => root.render(<MemoryRouter><Season sagaId={st.saga.id} charId={c.id} /></MemoryRouter>));
    const all = [...el.querySelectorAll('select')];
    const plan: { i: number; tour: string; values: string[] }[] = [];
    for (const card of cards()) for (const s of card.querySelectorAll('select')) plan.push({ i: all.indexOf(s as HTMLSelectElement), tour: card.getAttribute('data-tour')!, values: [...(s as HTMLSelectElement).options].map((o) => o.value) });
    for (const p of plan)
      for (const v of p.values) {
        const card = () => el.querySelector(`section[data-tour="${p.tour}"]`);
        const n = card()?.querySelectorAll('button').length ?? 0;
        for (let j = 0; j < n; j++) {
          await draw();
          await act(async () => choose(el, p.i, v));
          await act(async () => fill(el));
          const b = card()?.querySelectorAll('button')[j] as HTMLButtonElement | undefined;
          if (!b || b.disabled || NOT_WORK.test(b.textContent?.trim() ?? '')) continue;
          const r = await pin(b, `select ${p.i}=${v} [${b.textContent?.trim()}]`);
          if (r) out.push(r);
        }
      }
  } finally {
    await act(async () => root.unmount());
    el.remove();
  }
  return out;
}

describe('the season cards a tradition works, pressed', () => {
  it('do what they did before their work moved to the engine', async () => {
    window.confirm = () => true;
    window.alert = () => undefined;
    Element.prototype.scrollIntoView = () => undefined;
    vi.spyOn(Math, 'random').mockImplementation(random);
    const seen = new Set<string>();
    const all: Record<string, Pin[]> = {};
    for (const [name, st] of prepared())
      for (const c of characters(st, seen)) {
        const pins = [...(await pressAll(st, c, pin, reset)).filter((p): p is Pin => !!p), ...(await everyChoice(st, c))];
        if (pins.length) all[`${name}: ${c.name} (${c.type})`] = pins;
      }
    // every card shared with the clock was pressed, and logged a season
    const cards = new Set(Object.values(all).flat().filter((p) => p.changed.some((l) => /seasonLog/.test(l))).map((p) => p.what.split(' ')[0]));
    expect([...cards].sort()).toEqual(['gruagach-season', 'hedge-amulet', 'hedge-refining', 'hedge-season', 'holy-seasons', 'holy-works', 'mason-season', 'vitki-season', 'witch-kitchen']);
    expect(all).toMatchSnapshot();
  }, 600000);
});

// @vitest-environment jsdom
// Unlog takes back a season whole (roadmap Batch A, 5.12 and the check after it; audit 3, B1). A season
// done from a card is logged by the card's own code, so this presses the cards' buttons as a player
// would: a character's season in full is drawn on Game Table › Seasons, each button that logs a season
// is pressed (and each choice of the season cards' selects tried first), and the season is unlogged as
// the Unlog button does it. The character, the others and the covenants must be as they were. It finds
// the buttons itself, so a new card is checked without a change here. Two roads take more than one press
// and are walked step by step at the end: an Initiation, and After a story. The clock's own seasons are
// checked in src/engine/unlogEverySeason.test.ts. Each season logged must also be told as its own (`told`),
// but for the cards on PLAIN_SEASON (Batch F, item 5; audit 3, B2).
import { describe, expect, it, vi } from 'vitest';
vi.mock('idb-keyval', () => ({ get: async () => undefined, set: async () => undefined, del: async () => undefined }));
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { deriveCharacter } from '../../engine/character/derive';
import { characterContext } from '../../engine/context';
import { differences } from '../../engine/testing/unlogCheck';
import { canUnlog, unlogSeason } from '../../engine/unlog';
import { gameDataFor } from '../../store/hooks';
import { useStore } from '../../store/store';
import { seasonCards } from './seasonCards';
import { AfterStoryCard } from './AfterStoryCard';
import { Season, characters, load, prepared, pressAll as walk, records } from './testing/seasonPress';
import type { SagaState } from '../../engine/time';
import type { Character } from '../../engine/types';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/**
 * The cards that rightly log a plain season, with the activities they log: the Chronicle tells each with
 * its stock phrases (`DID`, src/engine/chronicle.ts). Every other card gives its season a phrase of its own
 * (`told`), as `useSeasonWork` does.
 */
const PLAIN_SEASON: Record<string, string[]> = {
  'plan-season': ['adventure', 'exposure', 'other', 'practice', 'study-book', 'study-vis', 'taught', 'trained', 'worship'],
  'workshop-season': ['work'],
  // After a story's experience (AfterStoryCard)
  'table-story': ['adventure'],
  writing: ['write-book', 'copy-book'],
};

interface Pressed {
  /** what was pressed, for the message */
  what: string;
  /** where a season, unlogged, did not leave things as they were */
  problems: string[];
  /** the seasons logged (their summaries), or none */
  seasons: string[];
  /** the seasons logged with no phrase of their own for the Chronicle (`told`), by the card that logged them */
  untold: { card: string; activity: string; labKind?: string; summary: string }[];
}

/** Press a button: if it logged a season, unlog it as the Unlog button does, and say what is not as it was. */
async function pressed(b: HTMLButtonElement, what: string): Promise<Pressed> {
  const before = records();
  // the card that logs it, read before the press redraws it
  const card = b.closest('section[data-tour]')?.getAttribute('data-tour') ?? '(no card)';
  await act(async () => b.click());
  const after = records();
  const logged = after.characters.flatMap((x) => x.seasonLog.filter((e) => !before.characters.find((y) => y.id === x.id)?.seasonLog.some((y) => y.uid === e.uid)).map((e) => ({ x, e })));
  if (!logged.length) return { what, problems: [], seasons: [], untold: [] };
  const seasons = logged.map(({ e }) => e.summary);
  const untold = logged.filter(({ e }) => !e.told).map(({ e }) => ({ card, activity: e.activity, ...(e.labKind ? { labKind: e.labKind } : {}), summary: e.summary }));
  // a season whose work made something stays logged, and says why: nothing to compare
  if (logged.some(({ e }) => !canUnlog(e).ok)) return { what, problems: logged.every(({ e }) => canUnlog(e).ok || canUnlog(e).why) ? [] : ['cannot be unlogged, and says not why'], seasons, untold };
  for (const { x, e } of logged.reverse()) {
    const r = unlogSeason(x, e.uid, after.covenants);
    if (!r.ok) return { what, problems: [`Unlog refused: ${r.why}`], seasons, untold };
  }
  return { what, problems: differences(before, after), seasons, untold };
}

/** Press every button of `c`'s season in full that might be work, and each choice of the season-work cards (testing/seasonPress.tsx). */
const pressAll = (st: SagaState, c: Character) => walk(st, c, pressed);

describe('a season done from a card, unlogged, leaves everyone as they were', () => {
  it('on one character of each kind in each practice saga, pressing every button of their season in full', async () => {
    window.confirm = () => true;
    window.alert = () => undefined;
    Element.prototype.scrollIntoView = () => undefined;
    const out: Pressed[] = [];
    const seen = new Set<string>();
    for (const [name, st] of prepared()) for (const c of characters(st, seen)) {
      for (const r of await pressAll(st, c)) out.push({ ...r, what: `${name}: ${c.name} (${c.type}): ${r.what}` });
    }
    const problems = out.flatMap((r) => r.problems.map((p) => `${r.what}: ${p}`));
    expect(problems).toEqual([]);
    // each season logged is told as its own (audit 3, B2), but for the cards that log a plain season, which the Chronicle's stock phrases tell
    const untold = out.flatMap((r) => r.untold.filter((u) => !PLAIN_SEASON[u.card]?.includes(u.activity)).map((u) => `${r.what}: ${u.card} logged ${u.activity} (${u.summary}) with no phrase of its own`));
    expect(untold).toEqual([]);
    expect(out.some((r) => r.untold.length), 'a plain season was logged, so the list is looked at').toBe(true);
    // the kinds of season it reached, by how each is logged, so a change that stops reaching one is noticed
    const reached = new Set(out.filter((r) => r.seasons.length).map((r) => r.seasons[0].replace(/[:(].*/, '').trim()));
    for (const k of ['Lab', 'Taught Ansel, the apprentice', 'Read a summa', 'Practice', 'Exposure', 'Studied Creo vis', 'Worship', 'On campaign with an army', 'Wrote', 'Devotion', 'Building', 'Holy work', 'Elemental refining', 'Gruagach', 'Learned magic', 'Vitki', "Witch's kitchen"])
      expect([...reached], k).toContain(k);
    expect([...reached].some((k) => /^Worked as/.test(k)), 'a season in the workshop').toBe(true);
    // and the seasons whose rolls wait for the season's end, or that change a tradition's own record
    const whole = new Set(out.flatMap((r) => r.seasons));
    for (const k of ["Witch's kitchen: a curse woven", "Witch's kitchen: a fetish", 'Gruagach: inventing', 'Learned magic: inventing', 'Vitki: learning rune scripts', 'Devotion: the search for the Book of Solomon', 'Devotion: a ring of Solomon first recited'])
      expect([...whole].some((x) => x.startsWith(k)), k).toBe(true);
  }, 120000);

  it('an Initiation, chosen step by step on the Mysteries card, and After a story’s experience', async () => {
    window.confirm = () => true;
    window.alert = () => undefined;
    Element.prototype.scrollIntoView = () => undefined;
    const [, st] = prepared().find(([n]) => n === 'tmre')!;
    const data = gameDataFor(st.saga);
    const out: Pressed[] = [];
    const el = document.createElement('div');
    document.body.appendChild(el);
    const root: Root = createRoot(el);
    const sel = (re: RegExp) => [...el.querySelectorAll('select')].find((x) => [...x.querySelectorAll('optgroup, option')].some((o) => re.test((o as HTMLOptGroupElement).label ?? '') || re.test(o.textContent ?? ''))) as HTMLSelectElement | undefined;
    const btn = (re: RegExp) => [...el.querySelectorAll('button')].find((b) => re.test(b.textContent ?? '')) as HTMLButtonElement | undefined;
    const set = async (x: HTMLSelectElement | undefined, v: string) => {
      if (!x) return;
      await act(async () => {
        Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!.call(x, v);
        x.dispatchEvent(new Event('change', { bubbles: true }));
      });
    };
    try {
      // the Initiate: one whose season in full draws the Mysteries card
      const initiate = st.characters.find((c) => {
        if (!c.creation.finalized || c.wounds.dead) return false;
        const d = deriveCharacter(c, data, st.saga.houseRules);
        return seasonCards(c, d, st.saga, characterContext(c, st.covenants, data).covenant).shown.some((x) => x.card === 'mysteries');
      })!;
      expect(initiate, 'a character who may be Initiated').toBeDefined();
      localStorage.clear();
      load(st);
      await act(async () => root.render(<MemoryRouter><Season sagaId={st.saga.id} charId={initiate.id} /></MemoryRouter>));
      await act(async () => btn(/Plan an Initiation/)!.click());
      // each Virtue the card offers, with each Mystagogue, until one can be Initiated; an Ordeal with a Flaw when there is one
      const virtues = [...(sel(/Other Virtues a cult may Initiate/)?.options ?? [])].map((o) => o.value).filter(Boolean);
      let done = false;
      for (const v of virtues) {
        if (done) break;
        await set(sel(/Other Virtues a cult may Initiate/), v);
        const mystagogues = [...(sel(/self-Initiation|the Initiate/i)?.options ?? [])].map((o) => o.value);
        for (const m of mystagogues.length ? mystagogues : ['self']) {
          await set(sel(/self-Initiation|the Initiate/i), m);
          const ordeal = sel(/The Initiate .*Flaw/);
          const withFlaw = [...(ordeal?.options ?? [])].find((o) => /Flaw/.test(o.textContent ?? ''));
          if (withFlaw) {
            await set(ordeal, withFlaw.value);
            const pick = [...el.querySelectorAll('select')].find((x) => x !== ordeal && [...x.options].some((o) => o.value && data.vfById.get(o.value)?.kind === 'flaw'));
            if (pick) await set(pick, [...pick.options].find((o) => o.value)!.value);
          }
          const go = btn(/^Initiate \(/);
          if (go && !go.disabled) {
            out.push(await pressed(go, `Initiation into ${v}`));
            done = true;
            break;
          }
        }
      }
      expect(done, 'an Initiation the card could make').toBe(true);
      expect(out[0].seasons.length, 'the Initiation logged a season').toBeGreaterThan(0);
      // with an Ordeal's Flaw, which Unlog must take back too
      expect(out[0].seasons[0]).toMatch(/Ordeal: /);
      await act(async () => root.unmount());

      // After a story: one character took part, and gains Adventure experience
      const root2: Root = createRoot(el);
      load(st);
      const people = useStore.getState().characters;
      const who = Object.values(people).find((c) => c.creation.finalized && !c.wounds.dead && c.type === 'magus')!;
      const derived = new Map([[who.id, deriveCharacter(who, data, st.saga.houseRules)]]);
      await act(async () => root2.render(<MemoryRouter><AfterStoryCard people={[who]} derived={derived} year={st.saga.currentYear} season={st.saga.currentSeason} /></MemoryRouter>));
      await set(el.querySelector('[data-tour="story-count"]') as HTMLSelectElement, '1');
      await set(el.querySelector('select[aria-label^="Who took part"]') as HTMLSelectElement, who.id);
      const story = await pressed(btn(/^\+ xp$/)!, 'After a story');
      expect(story.seasons[0]).toMatch(/^Adventure: /);
      out.push(story);
      await act(async () => root2.unmount());
    } finally {
      el.remove();
    }
    expect(out.flatMap((r) => r.problems.map((p) => `${r.what}: ${p}`))).toEqual([]);
    expect(out.flatMap((r) => r.untold.filter((u) => !PLAIN_SEASON[u.card]?.includes(u.activity)).map((u) => `${r.what}: ${u.card} logged ${u.activity} with no phrase of its own`))).toEqual([]);
  }, 60000);
});

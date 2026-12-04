// For the tests that press every button of a character's season in full (unlogEverySeason.test.tsx, which
// unlogs each season the press logged, and seasonCardsPinned.test.tsx, which keeps what each press did):
// the practice sagas made ready, a character of each kind, and the walk over each card's buttons and choices.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { deriveCharacter } from '../../../engine/character/derive';
import { ensureAbility } from '../../../engine/character/factory';
import { characterContext } from '../../../engine/context';
import { holyWorksOpen } from '../../../engine/holy';
import { sagaFixtures } from '../../../engine/testing/unlogCheck';
import type { SagaState } from '../../../engine/time';
import type { Character } from '../../../engine/types';
import { isTrade, newWorkshop } from '../../../engine/workshop';
import { gameDataFor, useSagaCharacters } from '../../../store/hooks';
import { useStore } from '../../../store/store';
import { useCharEditor } from '../../character/useChar';
import { seasonCards } from '../seasonCards';
import { SeasonInFull } from '../SeasonInFull';

export function Season({ sagaId, charId }: { sagaId: string; charId: string }) {
  const ed = useCharEditor({ sagaId, charId });
  const chars = useSagaCharacters(sagaId);
  return <SeasonInFull ed={ed} chars={chars} />;
}

/** Buttons that only fold, show, step a number or explain: never a season's work. */
export const NOT_WORK = /^(▾ Fold|▸ Show|More|Less|Read the rules|How |−|\+|✕|\d+$)/;
/** The cards whose selects choose the season's work: a character's own work, and Plan a season. */
export const WORK_CARDS = /^(witch-kitchen|hedge-|gruagach-season|vitki-season|holy-|mason-season|workshop-season|lab-projects|original-research|longevity|apprentice|plan-season)/;

/** What the troupe would keep: the saga's characters and covenants, and the saga. */
export const records = () => {
  const s = useStore.getState();
  return structuredClone({ saga: Object.values(s.sagas)[0], characters: Object.values(s.characters), covenants: Object.values(s.covenants) });
};
export type Records = ReturnType<typeof records>;

/**
 * The practice sagas, each with what its characters may begin elsewhere set up, so their season's work
 * shows: an apprentice for a magus, a workshop for one with a trade, a holy work begun, a mason; a charm
 * under way for a learned magician, vis for a folk witch's fetish, and Ars Notoria, a Devotion to a saint and a
 * spiritual path for a companion, whose First Ring is recited in spring (every practice saga's season).
 */
export function prepared(): [string, SagaState][] {
  return sagaFixtures().map(([name, f]) => {
    const st: SagaState = structuredClone(f);
    const data = gameDataFor(st.saga);
    const alive = st.characters.filter((c) => c.creation.finalized && !c.wounds.dead);
    const magus = alive.find((c) => c.type === 'magus' && !c.apprentice);
    if (magus) magus.apprentice = { name: 'Ansel', gender: 'Male', since: st.saga.currentYear - 2, age: 10, seasons: 4 };
    const crafter = alive.find((c) => !c.workshop && c.abilities.some((a) => isTrade(a.abilityId)));
    if (crafter) crafter.workshop = newWorkshop(crafter.abilities.find((a) => isTrade(a.abilityId))!.uid, false);
    for (const c of alive) {
      const open = holyWorksOpen(deriveCharacter(c, data, st.saga.houseRules));
      if (open.length && !c.holy?.works?.length) c.holy = { ...(c.holy ?? {}), works: [{ uid: `w-${c.id}`, kind: open[0], name: 'A work', progress: 0, seasons: 0, target: open[0] === 'shinnui' ? 1 : 10 }] };
    }
    const mason = alive.find((c) => c.type === 'grog' && c.covenantId);
    if (mason) ensureAbility(mason, 'craft-type', { laterLife: 75 }, 'Mason');
    for (const c of alive) {
      const known = c.learned?.charms?.[0];
      if (known && !c.learned?.inventing) c.learned = { ...c.learned, inventing: { charm: { ...known, uid: `inv-${c.id}`, name: 'A charm under way', source: 'play' }, progress: 0, seasons: 0 } };
      if (c.virtues.some((v) => v.defId === 'folk-witch')) c.purse = { pounds: c.purse?.pounds ?? 0, vis: [...(c.purse?.vis ?? []), { art: 'In', pawns: 3 }, { art: 'Au', pawns: 3 }, { art: 'An', pawns: 3 }] };
    }
    const reader = alive.find((c) => c.type === 'companion' && st.saga.currentSeason === 'Spring');
    if (reader) ensureAbility(reader, 'ars-notoria', { laterLife: 5 });
    // and a Devotion to a saint and a spiritual path, so the seasons of devotion are all offered
    if (reader) Object.assign(reader, { devotions: [{ uid: `dev-${reader.id}`, saint: 'peter', points: 3 }], spiritualPath: { revelation: 'Ascent', total: 0, components: [] } });
    // a standing army, so a season on campaign is offered (LoM line 4082)
    if (!(st.saga.armies ?? []).some((a) => !a.draft && !a.disbanded))
      st.saga.armies = [...(st.saga.armies ?? []), { id: 'press-army', name: 'The count’s host', lord: { name: 'The count' }, side: 'troupe', year: st.saga.currentYear, season: st.saga.currentSeason, groups: { infantry: 4, baggage: 1 }, raised: [] }];
    return [name, st];
  });
}

/** One character for each kind and set of their own season cards, across the sagas: a second like them adds nothing. */
export function characters(st: SagaState, seen: Set<string>): Character[] {
  const data = gameDataFor(st.saga);
  return st.characters.filter((c) => {
    if (!c.creation.finalized || c.wounds.dead) return false;
    const d = deriveCharacter(c, data, st.saga.houseRules);
    const own = seasonCards(c, d, st.saga, characterContext(c, st.covenants, data).covenant).shown.filter((s) => s.group === 'own').map((s) => s.card);
    // the hedge traditions share a card, drawn as each tradition's own: each practice saga has its tradition
    const key = `${c.type} ${own.join(',')}${own.includes('hedge') ? ` ${st.saga.id}` : ''}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** The saga as it was, back in the store. */
export function load(st: SagaState) {
  useStore.setState({
    sagas: { [st.saga.id]: structuredClone(st.saga) },
    characters: Object.fromEntries(st.characters.map((x) => [x.id, structuredClone(x)])),
    covenants: Object.fromEntries(st.covenants.map((x) => [x.id, structuredClone(x)])),
  });
}

/** Set a select as a player would. */
export function choose(el: HTMLElement, i: number, value: string) {
  const sel = el.querySelectorAll('select')[i] as HTMLSelectElement | undefined;
  if (!sel) return;
  Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!.call(sel, value);
  sel.dispatchEvent(new Event('change', { bubbles: true }));
}

/** Fill each empty text field of the season-work cards as a player would (a curse's target, a charm's name), so its button can be pressed. */
export function fill(el: Element) {
  el.querySelectorAll('input:not([type]), input[type="text"]').forEach((i) => {
    const input = i as HTMLInputElement;
    // not Plan a season's, which names the season logged
    const tour = input.closest('section')?.getAttribute('data-tour') ?? '';
    if (input.value || !WORK_CARDS.test(tour) || tour === 'plan-season') return;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, 'Wulfstan');
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

/**
 * Draw `c`'s season in full once, and press each button that might be work, the saga put back as it was
 * before each; then each choice of each select in the season-work cards, with each button of that card.
 * Buttons that fold or step a number are not pressed, so the cards' own state stays as drawn. `press`
 * presses the button and says what it did; `before` is called as the saga is put back, before each press.
 */
export async function pressAll<T>(st: SagaState, c: Character, press: (b: HTMLButtonElement, what: string) => Promise<T>, before?: () => void): Promise<T[]> {
  const out: T[] = [];
  localStorage.clear();
  before?.();
  load(st);
  const el = document.createElement('div');
  document.body.appendChild(el);
  const root: Root = createRoot(el);
  const button = (i: number, within?: Element | null) => (within ?? el).querySelectorAll('button')[i] as HTMLButtonElement | undefined;
  const work = (b?: HTMLButtonElement) => !!b && !b.disabled && !NOT_WORK.test(b.textContent?.trim() ?? '');
  const reload = async () => {
    before?.();
    await act(async () => load(st));
  };
  try {
    await act(async () => root.render(<MemoryRouter><Season sagaId={st.saga.id} charId={c.id} /></MemoryRouter>));
    // the saga is put back only after a press: a button not pressed changed nothing
    let dirty = false;
    const n = el.querySelectorAll('button').length;
    for (let i = 0; i < n; i++) {
      if (dirty) await reload();
      if (dirty || i === 0) await act(async () => fill(el));
      dirty = false;
      const b = button(i);
      if (!work(b)) continue;
      out.push(await press(b!, `[${b!.textContent?.trim()}]`));
      dirty = true;
    }
    // the first select of each season-work card chooses the kind of work (the kitchen's, Plan a season's activity):
    // each choice, then each button of the card that the choice changes, enables or brings
    const selects: { i: number; options: string[]; drawn: string[] }[] = [];
    const label = (b?: HTMLButtonElement) => (work(b) ? b!.textContent!.trim() : '');
    const cards = new Set<Element>();
    el.querySelectorAll('select').forEach((s, i) => {
      const card = s.closest('section');
      if (!card || cards.has(card) || !WORK_CARDS.test(card.getAttribute('data-tour') ?? '')) return;
      cards.add(card);
      selects.push({ i, options: [...s.options].map((o) => o.value), drawn: [...card.querySelectorAll('button')].map((b) => label(b as HTMLButtonElement)) });
    });
    for (const s of selects)
      for (const value of s.options) {
        const card = () => el.querySelectorAll('select')[s.i]?.closest('section');
        dirty = true;
        for (let j = 0; j < (card()?.querySelectorAll('button').length ?? 0); j++) {
          if (dirty) {
            await reload();
            await act(async () => choose(el, s.i, value));
            await act(async () => fill(el));
          }
          dirty = false;
          const b = button(j, card());
          if (!work(b) || label(b) === s.drawn[j]) continue;
          out.push(await press(b!, `${value} [${b!.textContent?.trim()}]`));
          dirty = true;
        }
      }
  } finally {
    await act(async () => root.unmount());
    el.remove();
  }
  return out;
}

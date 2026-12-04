// The tutorials point at real controls and real pages: every target named in a step is marked in
// the app's source, every wizard step exists, and every page a step goes to is a route. The Guide
// links every area of Game mechanics.
import { describe, expect, it } from 'vitest';
import mechanics from '../../data/generated/mechanics/index.json';
import { STEPS } from '../character/wizardSteps';
import { COURSE, DETOUR_OFFERS, TOUR_BY_ID, TOURS, nextTour, stepFor, tourNeeds } from './tours';
import { ACTIONS, makePractice } from './actions';
import { newCovenant } from '../../engine/covenant';
import { useStore } from '../../store/store';
import { SAGA_TABS, TABLE_TABS, DICE_SUBS } from '../routes';
import { TOOLKIT_GUIDE } from '../../data/toolkitGuide';
import { gameDataFor } from '../../store/hooks';
import { deriveCharacter } from '../../engine/character/derive';
import { validateCharacter } from '../../engine/character/validate';
import { DEFAULT_HOUSE_RULES, type Character, type Saga } from '../../engine/types';
import { generateCharacter } from '../../engine/generate/character';
import { witchPowers } from '../../engine/folkWitch';
import { faerieArts } from '../../engine/faerieWizardry';

const sources = Object.values(import.meta.glob('../**/*.tsx', { query: '?raw', import: 'default', eager: true }) as Record<string, string>).join('\n');

/** The data-tour names the app marks: written out, or made from a tab, wizard step or character type. */
function marked(name: string): boolean {
  if (sources.includes(`data-tour="${name}"`) || sources.includes(`tour="${name}"`)) return true;
  // a card of the Guide's toolkit page, whose text is data
  if (TOOLKIT_GUIDE.sections.some((s) => s.tour === name)) return true;
  const [, kind, id] = name.match(/^(tab|step|create)-(.+)$/) ?? [];
  if (kind === 'tab') return sources.includes(`id: '${id}'`) || sources.includes(`id: '${id}' as`) || (TABLE_TABS as readonly string[]).includes(id) || (SAGA_TABS as readonly string[]).includes(id) || (DICE_SUBS as readonly string[]).includes(id);
  if (kind === 'step') return STEPS.some((s) => s.id === id);
  if (kind === 'create') return ['magus', 'companion', 'mythic', 'grog'].includes(id);
  return false;
}

// the pages a step may open (not the old addresses of pages that moved, which only lead on)
const ROUTES = [/^\/$/, /^\/help$/, /^\/dice$/, /^\/reference$/, /^\/mechanics$/, /^\/saga\/S$/, /^\/saga\/S\/(spells|enchant|build|table|tribunal|people|covenants)$/, /^\/saga\/S\/character\/C(\/create|\/guided)?$/, /^\/saga\/S\/covenant\/V$/];

describe('tutorials', () => {
  it('point only at controls the app marks', () => {
    for (const t of TOURS)
      for (const s of t.steps)
        for (const name of [s.target ?? [], ...(s.variants ?? []).map((v) => v.target ?? [])].flat()) expect(marked(name), `${t.id}: ${s.title} → ${name}`).toBe(true);
  });

  it('open real wizard steps and go to real pages', () => {
    const ctx = { sagaId: 'S', charId: 'C', covId: 'V' };
    for (const t of TOURS) {
      expect(t.steps.length, t.id).toBeGreaterThan(2);
      for (const s of t.steps) {
        if (s.wizard) expect(STEPS.some((w) => w.id === s.wizard), `${t.id}: ${s.wizard}`).toBe(true);
        const at = s.at?.(ctx);
        if (at) expect(ROUTES.some((r) => r.test(at.split('?')[0])), `${t.id}: ${at}`).toBe(true);
        // a step that needs something says so, and finds no page without it
        if (s.needs) expect(s.at?.({}), `${t.id}: ${s.title}`).toBeUndefined();
      }
    }
  });

  it('offer only real actions and real side trips', () => {
    for (const t of TOURS)
      for (const s of t.steps) {
        for (const a of s.actions ?? []) expect(ACTIONS[a.id], `${t.id}: ${a.id}`).toBeTypeOf('function');
        if (s.detour) expect(TOUR_BY_ID.has(s.detour.tour), `${t.id}: ${s.detour.tour}`).toBe(true);
      }
    for (const o of DETOUR_OFFERS) expect(TOUR_BY_ID.has(o.tour)).toBe(true);
  });

  it('are joined by a Guide that links every area of Game mechanics', () => {
    const guide = Object.values(import.meta.glob('../pages/HelpPage.tsx', { query: '?raw', import: 'default', eager: true }) as Record<string, string>)[0];
    const areas = (mechanics as { areas: { id: string }[] }).areas.map((a) => a.id);
    expect(areas.filter((a) => !guide.includes(`'/mechanics/${a}'`))).toEqual([]);
  });

  it('are listed once each, the tour of the toolkit first', () => {
    expect(new Set(TOURS.map((t) => t.id)).size).toBe(TOURS.length);
    expect(TOURS[0].id).toBe('toolkit');
  });

  it('run in one course, each once, the next always offered; one that needs a character it does not make can make a practice one', () => {
    expect([...COURSE].sort()).toEqual(TOURS.map((t) => t.id).sort());
    expect(COURSE[0]).toBe('toolkit');
    for (const id of COURSE.slice(0, -1)) expect(nextTour(id)?.id).toBe(COURSE[COURSE.indexOf(id) + 1]);
    expect(nextTour(COURSE.at(-1)!)).toBeUndefined();
    for (const t of TOURS) if (tourNeeds(t).character) expect(t.practice, t.id).toBeTruthy();
    // what is made comes before what uses it: the covenant and characters before magic and play
    expect(COURSE.indexOf('covenant')).toBeLessThan(COURSE.indexOf('lab'));
    expect(COURSE.indexOf('magus')).toBeLessThan(COURSE.indexOf('spell'));
  });

  it('make practice ones to work on: a master craftsman with a livelihood, a magus with a laboratory, a companion in creation', () => {
    const st = useStore.getState();
    const cg = makePractice(TOUR_BY_ID.get('city-guild')!, {});
    const smith = useStore.getState().characters[cg.charId!];
    expect(smith).toMatchObject({ type: 'companion', creation: { finalized: true }, covenantId: cg.covId });
    expect(smith.workshop?.abilityUid).toBeTruthy();
    const lab = makePractice(TOUR_BY_ID.get('lab')!, { sagaId: cg.sagaId });
    const magus = useStore.getState().characters[lab.charId!];
    expect(magus.type).toBe('magus');
    // the saga's covenant is used, not a second one made
    expect(lab.covId).toBe(cg.covId);
    expect(useStore.getState().covenants[cg.covId!].labs.some((l) => l.ownerId === magus.id)).toBe(true);
    const draft = makePractice(TOUR_BY_ID.get('guided')!, { sagaId: cg.sagaId });
    expect(useStore.getState().characters[draft.charId!].creation.finalized).toBe(false);
    expect(st.sagas[cg.sagaId] ?? useStore.getState().sagas[cg.sagaId]).toBeTruthy();
  });

  it('make the Divine tutorial a practice wonder-worker with Confidence to spend, so its Entreat leaves the Faith Point', () => {
    // seeds 24 and 129 gave Low Self-Esteem before the spec turned it away (2 builds in 200): with no
    // Confidence the Entreat spent the one Faith Point, and the prayer cards after it were not drawn
    const p = TOUR_BY_ID.get('divine')!.practice!;
    const data = gameDataFor(undefined);
    const saga = { id: 's', name: 'T', tribunal: 'Rhine', enabledBooks: [], houseRules: DEFAULT_HOUSE_RULES, currentYear: 1220, options: {} } as unknown as Saga;
    for (const seed of [24, 129]) {
      const { c } = generateCharacter({ type: p.type, role: p.role, answers: p.answers, variety: 'focused', npc: false, finished: true, seed }, { data, saga, rules: DEFAULT_HOUSE_RULES });
      expect(c.virtues.map((v) => v.defId), `seed ${seed}`).not.toContain('low-self-esteem-flaw');
    }
  });

  it('keep practice ones apart from the troupe’s own, in order whatever is chosen first, and never make one twice', () => {
    const st = useStore.getState();
    const saga = st.createSaga('Our saga');
    const ours = newCovenant(saga.id, 1220);
    ours.name = 'Our covenant';
    st.putCovenant(ours);
    const tour = TOUR_BY_ID.get('city-guild')!;
    // the practice character first, with the troupe's covenant chosen: it goes to a practice covenant, not ours
    const a = makePractice(tour, { sagaId: saga.id, covId: ours.id }, { character: true });
    expect(a.covId).not.toBe(ours.id);
    expect(useStore.getState().covenants[ours.id].memberIds).toEqual([]);
    expect(useStore.getState().characters[a.charId!].covenantId).toBe(a.covId);
    // then a practice covenant: the same one, not another
    const b = makePractice(tour, { sagaId: saga.id, charId: a.charId, covId: ours.id }, { covenant: true });
    expect(b.covId).toBe(a.covId);
    // the practice character again: the same one
    const again = makePractice(tour, { sagaId: saga.id, charId: a.charId, covId: b.covId }, { character: true });
    expect(again.charId).toBe(a.charId);
    expect(again.notice).toMatch(/made before/);
    // one practice master craftsman (the grogs the practice covenant brings are its people, not a second one)
    const practiceChars = Object.values(useStore.getState().characters).filter((c) => c.sagaId === saga.id && (c.notes ?? '').includes(`(${tour.title})`));
    expect(practiceChars).toHaveLength(1);
    // the practice covenant has people to work with: grogs to send to market, craftsmen with Labor
    // Points banked to spend, and silver in the treasury, bought as a starting reserve
    const pc = useStore.getState().covenants[a.covId!];
    const grogs = Object.values(useStore.getState().characters).filter((c) => c.covenantId === pc.id && c.type === 'grog');
    expect(grogs.length).toBeGreaterThanOrEqual(3);
    const crafts = pc.specialists.filter((x) => x.role === 'craftsman');
    expect(crafts.map((x) => x.craft)).toEqual(expect.arrayContaining(['carpenter', 'blacksmith']));
    expect(crafts.every((x) => (x.workshop?.laborPoints ?? 0) >= 50)).toBe(true);
    expect(pc.finances.treasury).toBeGreaterThanOrEqual(50);
    expect(pc.finances.startingReserve).toBeGreaterThanOrEqual(50);
    expect(Object.values(useStore.getState().covenants).filter((c) => c.sagaId === saga.id)).toHaveLength(2);
    // one put in the troupe's covenant by an older version moves to the practice covenant when one is asked for
    const stray = structuredClone(useStore.getState().characters[a.charId!]);
    stray.covenantId = ours.id;
    const o2 = structuredClone(useStore.getState().covenants[ours.id]);
    o2.memberIds = [stray.id];
    const p2 = structuredClone(useStore.getState().covenants[a.covId!]);
    p2.memberIds = [];
    useStore.getState().putRecords({ characters: [stray], covenants: [o2, p2] }, 'old state');
    const moved = makePractice(tour, { sagaId: saga.id, charId: stray.id, covId: ours.id }, { covenant: true });
    expect(moved.covId).toBe(a.covId);
    expect(useStore.getState().covenants[ours.id].memberIds).toEqual([]);
    expect(useStore.getState().characters[stray.id].covenantId).toBe(a.covId);
    expect(moved.notice).toMatch(/moved to/);
  });

  it('make practice ones for hedge magic, Faerie and the Mysteries the ordinary way, that the tutorial follows, passing the rules check', () => {
    const saga = useStore.getState().createSaga('Practice');
    for (const id of ['hedge', 'faerie', 'mysteries']) {
      const t = TOUR_BY_ID.get(id)!;
      const r = makePractice(t, { sagaId: saga.id }, { character: true });
      const ch = useStore.getState().characters[r.charId!];
      expect(t.suits?.(ch), id).toBe(true);
      expect(ch.creation.finalized, id).toBe(true);
      const data = gameDataFor(saga);
      const d = deriveCharacter(ch, data, DEFAULT_HOUSE_RULES);
      expect(validateCharacter(d, data, DEFAULT_HOUSE_RULES).filter((i) => i.severity === 'error' || i.severity === 'warning').map((i) => i.message), id).toEqual([]);
      // made by Quick build as a player would make one: nothing given free "for practice"
      expect(ch.virtues.filter((v) => v.freeReason === 'For practice').map((v) => v.defId), id).toEqual([]);
      if (id === 'hedge') {
        expect(witchPowers(ch, d).find((p) => p.id === 'witch-healing')?.score, id).toBeGreaterThanOrEqual(1);
        expect(stepFor(t.steps.find((s) => s.title === 'Cast or use')!, ch).target).toBe('witch-power');
      }
      if (id === 'faerie') {
        expect(faerieArts(d)).toMatchObject({ methods: ['evocation'], powers: expect.arrayContaining(['weal']) });
        expect(ch.virtues.some((v) => v.defId === 'summoning'), id).toBe(true);
        // a Faerie Sympathy or more ("This Virtue may be taken more than once", RoP: Faerie line 6372; a
        // random build takes two Minor ones about one time in twelve), each with its own Trait on the sheet
        // at +3 for the Major Virtue, +1 for the Minor (line 6369)
        const sympathies = ch.virtues.filter((v) => v.defId === 'faerie-sympathy');
        expect(sympathies.length).toBeGreaterThanOrEqual(1);
        expect(new Set(sympathies.map((v) => v.param?.toLowerCase())).size).toBe(sympathies.length);
        expect(ch.sympathy).toHaveLength(sympathies.length);
        expect(ch.sympathy).toMatchObject(sympathies.map((v) => ({ trait: v.param, score: v.size === 'Major' ? 3 : 1 })));
      }
      if (id === 'mysteries') {
        expect(['cabal-legacy-flaw', 'hermetic-dream-interpreter', 'divination-and-augury'].filter((x) => !ch.virtues.some((v) => v.defId === x)), id).toEqual([]);
        expect(d.abilities.find((a) => a.abilityId === 'divination')?.score, id).toBeGreaterThanOrEqual(1);
      }
    }
  });

  it('follow a hedge character’s own tradition: each tradition’s practice saga is shown its own cards', () => {
    const t = TOUR_BY_ID.get('hedge')!;
    const step = (title: string) => t.steps.find((s) => s.title === title)!;
    const fixtures = import.meta.glob('../../../scripts/qa/fixtures/*.saga.json', { eager: true, import: 'default' }) as Record<string, { characters: Character[] }>;
    const who = (file: string, id: string) => Object.entries(fixtures).find(([k]) => k.endsWith(`/${file}.saga.json`))![1].characters.find((c) => c.id === id)!;
    const cases: [string, string, string, string][] = [
      ['witch', '2f21ffa5c86f', 'witch-power', 'witch-kitchen'],
      ['learned', '70fe0036f986', 'hedge-charm', 'hedge-season'],
      ['elem', '1f8d2137a573', 'hedge-elemental', 'hedge-refining'],
      ['gru', 'bf5f92f9a31e', 'gruagach-cast', 'gruagach-season'],
      ['vit', 'bd0eb3c7df9e', 'vitki-cast', 'vitki-season'],
      ['vit', '21208df916be', 'nightwalker', 'table-plan'],
    ];
    for (const [file, id, cast, season] of cases) {
      const c = who(file, id);
      expect(t.suits!(c), file).toBe(true);
      expect([stepFor(step('Cast or use'), c).target].flat()[0], file).toBe(cast);
      expect([stepFor(step('A season’s work'), c).target].flat()[0], file).toBe(season);
    }
    // a character of none of them sees the step as written
    expect(stepFor(step('Cast or use'), undefined)).toBe(step('Cast or use'));
  });

  it('go on by themselves only where the step asks for a button press', () => {
    for (const t of TOURS) for (const s of t.steps) if (s.advance) expect(/[Pp]ress \*\*/.test(s.body), `${t.id}: ${s.title}`).toBe(true);
  });
});

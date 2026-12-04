// A populated saga for testing: generated magi with labs good and harsh, companions who keep other
// hours (a physician, a monk under a Rule, one who never sleeps), grogs and covenfolk bought with Build
// Points, a library, vis, an aura with Hooks and an alignment, a nearby abbey whose Dominion follows its
// congregation, and lab work in hand of every sort (invention by experiment and from Laboratory Texts,
// an item to prepare and enchant, a Longevity Ritual and a lapsed one, vis extraction, the lab itself
// improved). Seeded: the same seed gives the same saga. Used by the long-play test, and exported for
// the browser sweep by `npm run qa:saga`.

import { raiseArmy, vassalForces } from '../battle';
import { characterBotchDice } from '../botchDice';
import { battleRoll, beginEvent, deploymentParts, eventResult, newBattle, sheetScores } from '../battlefield';
import type { GameData } from '../../data';
import { newSaga } from '../../store/store';
import { newEffect, newItem } from '../../ui/items/ItemEditor';
import { planBook } from '../books';
import { deriveCharacter } from '../character/derive';
import { addVirtue, removeVirtue } from '../character/factory';
import { validateCharacter } from '../character/validate';
import { vfProblems } from '../character/restrictions';
import { newCovenant } from '../covenant';
import { generateCharacter } from '../generate/character';
import { fillCovenant } from '../generate/covenant';
import { seeded } from '../generate/random';
import { newLab } from '../lab';
import { newProject } from '../projects';
import { advanceSeasons, DEFAULT_ADVANCE, type SagaState } from '../time';
import { tribunalBook } from '../../data/livingCovenants';
import { buildLivingCovenant } from '../living';
import { OPTIONAL_RULES } from '../optional';
import { DEFAULT_HOUSE_RULES, type Character, type Covenant, type LabProject } from '../types';

export interface TestSagaOptions {
  seed: number;
  tribunal?: string;
  name?: string;
  /** seasons to play before handing it over */
  seasons?: number;
  /** living covenants of the Tribunal's book to build in too (their ids: 'heorot', 'triamore'…) */
  living?: string[];
  /** every optional rule on but inflation, as the owner plays (app/docs/owner.md); else the five most used */
  allOptional?: boolean;
}

const ALIGNMENTS: NonNullable<Covenant['auraAlignment']>[] = [{ kind: 'art', art: 'Co' }, { kind: 'healing' }, { kind: 'art', art: 'Ig' }, { kind: 'emotion', text: 'Fearful' }];

/**
 * A companion under a Rule (the Regular Flaw), as the rules check allows. Quick build is asked for the Flaw, so
 * it comes within the character's Flaw points and once; a draw that leaves it out is drawn again. Added after
 * the build only where the rules check allows it (vfProblems, as the picker asks, and the Flaw points), never twice:
 * a Flaw added on top of a full build once gave a monk 11 points of Flaws, and one who had drawn it already
 * took it twice (Ida in the gruagach practice saga, Batch J).
 */
function monkUnderRule(data: GameData, g: Parameters<typeof generateCharacter>[1], avoidNames: string[], seed: number): Character {
  const ask = { type: 'companion' as const, variety: 'varied' as const, npc: true, answers: { 'vf:regular-flaw': 10 }, avoidNames };
  let c: Character | undefined;
  for (let k = 0; k < 8 && !c?.virtues.some((v) => v.defId === 'regular-flaw'); k++) c = generateCharacter({ ...ask, seed: seed + k * 1000 }, g).c;
  const def = data.vfById.get('regular-flaw')!;
  const errors = (x: Character) => validateCharacter(deriveCharacter(x, data, g.rules), data, g.rules).filter((i) => i.severity === 'error').map((i) => i.id);
  if (!c!.virtues.some((v) => v.defId === 'regular-flaw') && !vfProblems(deriveCharacter(c!, data, g.rules), data, def, undefined, { rules: g.rules, size: 'Minor' }).some((p) => p.severity === 'error')) {
    // a finished character's picker does not hold it to the Flaw points: the rules check does
    const before = errors(c!);
    const cv = addVirtue(c!, data, def.id, 'Minor');
    if (errors(c!).some((id) => !before.includes(id))) removeVirtue(c!, data, cv.uid);
  }
  return c!;
}

export function buildTestSaga(data: GameData, o: TestSagaOptions): SagaState {
  const rules = DEFAULT_HOUSE_RULES;
  const saga = newSaga(o.name ?? `Test saga ${o.seed}`);
  saga.tribunal = o.tribunal ?? 'Rhine';
  saga.currentYear = 1220;
  saga.currentSeason = 'Spring';
  saga.options = o.allOptional
    ? Object.fromEntries(OPTIONAL_RULES.filter((r) => r.id !== 'inflation').map((r) => [r.id, true]))
    : { illness: true, labRoutines: true, originalResearch: true, rhineGilds: true, auraVariation: true };
  const g = { data, saga, rules };
  const chars: Character[] = [];
  const names: string[] = [];
  const mk = (x: Parameters<typeof generateCharacter>[0]) => {
    const r = generateCharacter({ ...x, avoidNames: names }, g);
    names.push(r.c.name);
    chars.push(r.c);
    return r.c;
  };
  const s = o.seed * 100;
  const magi = [0, 1, 2].map((i) => mk({ type: 'magus', variety: 'varied', npc: true, seed: s + i, spells: { maxLevel: 25 }, familiar: i !== 2, yearsPostGauntlet: 5 + 10 * i }));
  mk({ type: 'companion', role: 'physician', variety: 'varied', npc: true, seed: s + 11 });
  const monk = monkUnderRule(data, g, names, s + 12);
  names.push(monk.name);
  chars.push(monk);
  const owl = mk({ type: 'companion', variety: 'varied', npc: true, seed: s + 13 });
  owl.seasons = { sleepless: true };

  let cov = newCovenant(saga.id, 1220);
  cov.name = 'Testhold';
  cov.aura = 5;
  cov.buildPoints = 500;
  cov.memberIds = chars.filter((c) => c !== monk).map((c) => c.id);
  magi.forEach((c, i) => {
    const lab = newLab(`${c.name}'s lab`, c.id);
    lab.refinement = 1;
    // the second lab is unsafe and warped, the third has Flaws that rule out work and halve Arts
    if (i === 1) lab.customMods = { Safety: -2, Warping: 2 };
    if (i === 2) lab.virtues = [{ uid: 'mx', defId: 'missing-equipment-flaw', alt: 'Longevity Rituals+Vis Extraction' }, { uid: 'cr', defId: 'cramped-flaw' }];
    cov.labs.push(lab);
  });
  // a manor gained in play that owes a knight's service, met by a mercenary knight (Lords of Men ch.6)
  cov.income.push({ uid: 'manor', name: 'Hillside manor', type: 'Agriculture', level: 'Lesser', pounds: 40, inPlay: true, manor: { knights: 1, way: 'mercenary' } });
  cov.visSources = [{ uid: 'vs', name: 'Spring of Vim', art: 'Vi', pawnsPerYear: 6 }];
  cov.visStocks = [{ art: 'Cr', pawns: 20 }, { art: 'Co', pawns: 10 }, { art: 'Vi', pawns: 20 }];
  const hook = (name: string, kind: 'hook' | 'boon', size: 'Minor' | 'Major' = 'Minor') => {
    const def = data.hooksBoons.find((h) => h.name === name && h.kind === kind);
    cov.hooksBoons.push({ uid: `${kind}-${name}`, defId: def?.id, name, kind, size } as Covenant['hooksBoons'][number]);
  };
  hook('Flickering Aura', 'hook');
  hook('Weak Aura', 'hook');
  hook('Favorable Aura', 'boon');
  cov.auraAlignment = ALIGNMENTS[o.seed % ALIGNMENTS.length];
  const flawed = data.hooksBoons.find((h) => /flawed resource/i.test(h.name));
  if (flawed) cov.hooksBoons.push({ uid: 'fr', defId: flawed.id, name: flawed.name, kind: 'hook', size: 'Minor', earmark: ['specialist', 'book'] } as never);
  const fill = fillCovenant(cov, chars, g, {
    staff: true, teacher: true, goodTeacher: true, craftsmen: true, bookmakers: true, drill: true, soldiers: true, horses: true, gear: true, yearly: true, grogs: 4, counts: true, bought: true,
    library: { arts: true, abilities: true, labTexts: true, mundane: true }, rest: 'split', seed: o.seed,
  });
  cov = fill.cov;
  for (const gr of fill.grogs) {
    chars.push(gr.c);
    if (!cov.memberIds.includes(gr.c.id)) cov.memberIds.push(gr.c.id);
  }

  // the abbey nearby: a Dominion its congregation has kept for some years, where the monk lives
  const abbey = newCovenant(saga.id, 1205);
  abbey.name = 'St. Test Abbey';
  abbey.auraRealm = 'Divine';
  abbey.aura = 4;
  abbey.memberIds = [monk.id];
  abbey.auraTrack = { botchDice: 0, latent: 0, impinging: [], notes: [], dominion: { since: 1212, significant: true } };
  for (const c of chars) c.covenantId = c === monk ? abbey.id : cov.id;

  // lab work in hand
  const [m1, m2, m3] = magi;
  const known = (c: Character) => new Set(c.spells.map((x) => x.spellId));
  const spell = (level: number, not?: Set<string | undefined>) => data.spells.find((x) => x.level === level && !x.ritual && !x.general && !not?.has(x.id))!;
  const sp = spell(20, known(m1));
  const invent = { ...newProject('invent'), spell: sp, technique: sp.technique, form: sp.form, level: 20, name: `Invent ${sp.name}`, experiment: { risk: 1 } };
  // two spells of one Technique and Form from Laboratory Texts, learned in one season
  const low = data.spells.filter((x) => !!x.level && x.level <= 10 && !x.ritual && !x.general && !known(m1).has(x.id));
  // in the Technique and Form the magus knows best, of those with two such texts
  const xp = (a: string) => Object.values(m1.arts[a as keyof typeof m1.arts] ?? {}).reduce((t: number, n) => t + (Number(n) || 0), 0);
  const pairs = [...new Set(low.map((x) => x.technique + x.form))].filter((k) => low.filter((x) => x.technique + x.form === k).length >= 2);
  const arts = pairs.sort((a, b) => xp(b.slice(0, 2)) + xp(b.slice(2)) - xp(a.slice(0, 2)) - xp(a.slice(2)))[0];
  const pair = low.filter((x) => x.technique + x.form === arts).slice(0, 2);
  const texts: LabProject[] = pair.map((x) => ({ ...newProject('invent'), spell: x, technique: x.technique, form: x.form, level: x.level!, name: `Learn ${x.name}`, fromText: true }));
  if (texts.length === 2) texts[0].alongside = [texts[1].uid];
  m1.projects = [invent, ...texts];
  m1.standing = { kind: 'lab', projectUid: invent.uid };
  const staff = { ...newItem('invested'), name: 'Oak staff', material: 'wood', size: 'large' as const };
  const light = { ...newEffect(), name: 'Light of the staff', technique: 'Cr' as const, form: 'Ig' as const, modifiedLevel: 10, baseLevel: 10, pending: true };
  staff.effects.push(light);
  m2.items.push(staff);
  m2.projects = [{ ...newProject('open'), itemUid: staff.uid, name: 'Prepare Oak staff' }, { ...newProject('instill'), itemUid: staff.uid, effectUid: light.uid, name: 'Instill Light' }, { ...newProject('longevity'), experiment: { risk: 2 } }];
  m2.purse = { pounds: 5, vis: [{ art: 'Vi', pawns: 30 }, { art: 'Cr', pawns: 20 }, { art: 'Ig', pawns: 5 }] };
  m3.longevityLapsed = { labTotal: 35, bonus: 7, extraVis: 0, lapsedYear: 1219 };
  m3.longevity = undefined;
  // the third improves a lab its Flaws hold back: the Refinement, the Cramped Flaw put right, a Virtue
  const refine = { ...newProject('refine'), removeUid: 'cr' };
  m3.projects = [refine, { ...newProject('install'), labVirtue: { defId: 'superior-lighting' }, name: 'Install Superior Lighting' }, newProject('extract')];
  m3.standing = { kind: 'lab', projectUid: refine.uid };
  m3.purse = { pounds: 2, vis: [{ art: 'Cr', pawns: 8 }, { art: 'Co', pawns: 4 }, { art: 'Vi', pawns: 6 }] };

  // writing in hand: the physician writes a tractatus in free seasons; the scriptorium copies the library's first summa
  const doc = chars.find((c) => c.type === 'companion' && c !== monk && c !== owl);
  if (doc) {
    const d = deriveCharacter(doc, data, rules);
    const best = d.abilities.filter((a) => a.abilityId !== 'living-language' && a.abilityId !== 'dead-language').sort((a, b) => b.score - a.score)[0];
    const lang = doc.abilities.filter((a) => a.abilityId === 'living-language').map((a) => ({ a, score: d.abilityByUid.get(a.uid)?.total ?? 0 })).sort((x, y) => y.score - x.score)[0];
    if (best && best.score >= 2 && lang && lang.score >= 5) {
      const r = planBook(d, { kind: 'tractatus', isArt: false, score: best.score, com: d.characteristics.Com.value, language: lang.score, extended: { scribe: true }, resonant: false });
      doc.writing = [{
        uid: 'w1', kind: 'tractatus', title: `On ${best.name}`, subjectType: 'ability', subject: best.abilityId, exposure: `ability:${best.uid}`, language: lang.a.param ?? 'Latin', level: 0,
        quality: r.quality, textQuality: r.textQuality, make: { scribe: true }, points: 0, needed: 1, rate: 1, authorScore: best.score, started: { year: 1220, season: 'Spring' },
      }];
      doc.standing = { kind: 'write', projectUid: 'w1' };
    }
  }
  const summa = cov.library.find((b) => b.kind === 'summa');
  if (summa) cov.scriptorium = [{ uid: 'sc1', sourceUid: summa.uid, points: 0 }];

  // at war (Lords of Men, Raising an Army): a count's host on the troupe's side, raised with a loan the year
  // before and since disbanded, a baron's standing host, and the enemy's, for the Massed combat page
  const when = { year: 1220, season: 'Spring' as const };
  const host = raiseArmy({ name: 'The count’s host', lord: { name: 'Count Otto' }, side: 'troupe', title: 'earl', wealth: 'wealthy', homeGround: true, parts: [{ source: 'vassals', groups: vassalForces('earl', 'wealthy', true) }, { source: 'mercenaries', groups: { infantry: 10 } }], hired: { pounds: 20, from: 'budget', loan: { becomes: 'average', pounds: 750 } } }, { year: 1219, season: 'Autumn' }, 'army-count');
  host.disbanded = { year: 1219, season: 'Winter' };
  const baron = raiseArmy({ name: 'Baron Ulf’s levy', lord: { name: 'Baron Ulf' }, side: 'troupe', title: 'baron', wealth: 'average', homeGround: false, parts: [{ source: 'vassals', groups: vassalForces('baron', 'average', false) }] }, when, 'army-ulf');
  const enemy = raiseArmy({ name: 'The raiders', lord: { name: 'Duke Hugo' }, side: 'enemy', title: 'duke', wealth: 'average', homeGround: false, parts: [{ source: 'mercenaries', groups: { knights: 4, archers: 20 } }] }, when, 'army-raiders');
  saga.armies = [baron, enemy, host];
  // and a battle (Heroic Endeavors): one fought and won that season, told in the Chronicle, and one under
  // way, both sides deployed, one event won and the next begun
  const roll = seeded(o.seed + 41);
  const os = sheetScores(deriveCharacter(owl, data, rules));
  const fight = (id: string, name: string) => {
    const b = newBattle(saga.armies, when, id);
    b.name = name;
    b.heroes = [owl.id, magi[0].id];
    b.troupe.commander = { characterId: owl.id, name: owl.name };
    b.enemy.commander = { name: 'Duke Hugo', int: 1, areaLore: 3, presence: 1, leadership: 4 };
    b.troupe.deployment = { commander: battleRoll({ name: owl.name, characterId: owl.id }, deploymentParts(os), characterBotchDice(owl, 1), undefined, roll) };
    b.enemy.deployment = { commander: battleRoll({ name: 'Duke Hugo' }, deploymentParts({ int: 1, areaLore: 3, presence: 1, leadership: 4, stamina: 0 }), characterBotchDice(undefined, 1), undefined, roll) };
    const input = { stamina: os.stamina, leadership: os.leadership, advantage: 0, weight: 0, maneuver: 'heroic' as const, size: 'alone' as const, enemy: 'special' as const, baggage: 0 };
    const e = beginEvent({ ease: 9, characterId: owl.id, name: owl.name, maneuver: 'heroic', size: 'alone', enemy: 'special', weight: 0, input });
    b.events.push(e);
    eventResult(b, saga.armies!, e, true);
    return b;
  };
  const fought = fight('battle-mill', 'The mill at Hagen');
  fought.outcome = 'won';
  const open = fight('battle-ford', 'The ford at Elsheim');
  open.events.push(beginEvent({ ease: 9, characterId: magi[0].id, name: magi[0].name, maneuver: 'attack', size: 'even', enemy: 'standard', weight: 0, input: { stamina: 0, leadership: 0, advantage: 0, weight: 0, maneuver: 'attack', size: 'even', enemy: 'standard', baggage: 0 } }));
  saga.battles = [fought, open];

  const state: SagaState = { saga, characters: chars, covenants: [cov, abbey] };
  // the Tribunal's living covenants, from its book
  const book = tribunalBook(saga.tribunal);
  for (const id of o.living ?? []) {
    const def = book?.covenants.find((x) => x.id === id);
    if (!book || !def) continue;
    const b = buildLivingCovenant(book, def, g, { seed: o.seed, avoidNames: state.characters.map((c) => c.name) });
    state.characters.push(...b.chars);
    state.covenants.push(b.cov);
  }
  return o.seasons ? advanceSeasons(state, data, o.seasons, { ...DEFAULT_ADVANCE, rng: seeded(o.seed) }).state : state;
}

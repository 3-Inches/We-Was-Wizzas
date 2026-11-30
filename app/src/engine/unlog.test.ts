// Unlogging a season takes back all it changed: Labor Points and the workshop's count, the vis it
// spent, a lab project's progress; and a season that finished something stays logged.
import { describe, expect, it } from 'vitest';
import { buildGameData } from '../data';
import { ensureAbility, newCharacter } from './character/factory';
import { deriveCharacter } from './character/derive';
import { newSeasonEntry, applySeason } from './longterm';
import { newProject } from './projects';
import { DEFAULT_HOUSE_RULES } from './types';
import { canUnlogLinked, labUndo, unlogAtTable, unlogLinked, unlogName, unlogQuestion, unlogSeason } from './unlog';
import { purseOf } from './vis';
import { workshopSeason } from './workshop';
import { newCovenant } from './covenant';
import { buildSeason } from './greatProjects';

const data = buildGameData();

describe('unlogging a season', () => {
  it('takes back a season at the bench: its Labor Points, its count and its experience', () => {
    const c = newCharacter('companion', 's');
    const craft = ensureAbility(c, 'craft-type', { laterLife: 75 }, 'Blacksmith');
    c.workshop = { abilityUid: craft.uid, primary: 'Dex', innovation: 0, rawMaterials: 0, laborPoints: 10, assistants: [], manual: 0, craftLevelMod: 0, seasonsWorked: 0, reputationXp: 0, shoddyStreak: 0 };
    workshopSeason(c, deriveCharacter(c, data, DEFAULT_HOUSE_RULES), 1220, 'Spring');
    expect(c.workshop.laborPoints).toBeGreaterThan(10);
    expect(c.workshop.seasonsWorked).toBe(1);
    expect(craft.xp.play).toBe(2);
    const r = unlogSeason(c, c.seasonLog[0].uid);
    expect(r.ok).toBe(true);
    expect(c.workshop.laborPoints).toBe(10);
    expect(c.workshop.seasonsWorked).toBe(0);
    expect(craft.xp.play ?? 0).toBe(0);
    expect(c.seasonLog).toHaveLength(0);
  });

  it('puts a great building back as it was before a mason’s season, or takes away one the season began', () => {
    const c = newCharacter('companion', 's');
    const cov = newCovenant('s', 1220);
    const tower = { uid: 't', name: 'The tower', height: 40, weakest: 'standard' as const, latest: 'standard' as const, damage: 0 };
    cov.buildings = [buildSeason(tower, 5, 'shoddy').building!, { ...tower, uid: 'n' }];
    const e = newSeasonEntry(1220, 'Spring', 'other', 'Building: The tower');
    e.undo = { building: { covenantId: cov.id, uid: 't', before: tower } };
    const f = newSeasonEntry(1220, 'Summer', 'other', 'Building: a new one');
    f.undo = { building: { covenantId: cov.id, uid: 'n' } };
    c.seasonLog.push(e, f);
    expect(unlogSeason(c, f.uid, [cov]).covenants).toEqual([cov]);
    unlogSeason(c, e.uid, [cov]);
    expect(cov.buildings).toEqual([tower]);
  });

  it('gives back the vis a season spent and puts a lab project back as it was', () => {
    const before = newCharacter('magus', 's');
    const p = newProject('invent');
    before.projects = [p];
    purseOf(before).vis = [{ art: 'Cr', pawns: 6 }];
    const after = structuredClone(before);
    after.projects![0].progress = 12;
    after.projects![0].seasons = 1;
    purseOf(after).vis = [{ art: 'Cr', pawns: 2 }];
    after.warpingPoints = 1;
    const e = newSeasonEntry(1220, 'Spring', 'other', 'Lab: a spell');
    e.undo = labUndo(before, after, p.uid);
    applySeason(after, e, 1);
    after.seasonLog.push(e);
    expect(e.undo.vis).toEqual({ from: 'purse', taken: [{ art: 'Cr', pawns: 4 }] });
    expect(unlogSeason(after, e.uid).ok).toBe(true);
    expect(after.projects![0].progress).toBe(0);
    expect(after.projects![0].seasons).toBe(0);
    expect(purseOf(after).vis.find((v) => v.art === 'Cr')?.pawns).toBe(6);
    expect(after.warpingPoints).toBe(0);
  });

  it('leaves a season that finished its work on the log', () => {
    const before = newCharacter('magus', 's');
    const p = newProject('invent');
    before.projects = [p];
    const after = structuredClone(before);
    after.projects![0].done = true;
    const e = newSeasonEntry(1220, 'Spring', 'other', 'Lab: a spell');
    e.undo = labUndo(before, after, p.uid);
    after.seasonLog.push(e);
    const r = unlogSeason(after, e.uid);
    expect(r.ok).toBe(false);
    expect(r.why).toMatch(/finished/);
    expect(after.seasonLog).toHaveLength(1);
  });

  it('gives a covenant its vis back, and strikes a tractatus reader off again', () => {
    const c = newCharacter('magus', 's');
    const cov = { id: 'cv', visStocks: [] as { art: 'Vi'; pawns: number }[], library: [{ uid: 'b', readBy: [c.id] }] } as never as import('./types').Covenant;
    const e = newSeasonEntry(1220, 'Spring', 'study-vis', 'Studied Vim vis');
    e.undo = { vis: { from: 'covenant', covenantId: 'cv', taken: [{ art: 'Vi', pawns: 3 }] }, tractatus: { covenantId: 'cv', bookUid: 'b' } };
    c.seasonLog.push(e);
    const r = unlogSeason(c, e.uid, [cov]);
    expect(r.covenants).toEqual([cov]);
    expect(cov.visStocks).toEqual([{ art: 'Vi', pawns: 3 }]);
    expect(cov.library[0].readBy).toEqual([]);
  });
});

describe('a season logged with another’s is unlogged with it (owner.md, Decided, 19 November 2026)', () => {
  const pair = () => {
    const magus = newCharacter('magus', 's1');
    magus.name = 'Flavia';
    const helper = newCharacter('companion', 's1');
    helper.name = 'Bertram';
    const mt = ensureAbility(helper, 'magic-theory', {});
    const lab = newSeasonEntry(1220, 'Spring', 'other', 'Lab: a spell');
    lab.link = 'L1';
    magus.seasonLog.push(lab);
    const help = newSeasonEntry(1220, 'Spring', 'other', 'Helped Flavia in the lab', { [`ability:${mt.uid}`]: 2 });
    help.link = 'L1';
    applySeason(helper, help, 1);
    helper.seasonLog.push(help);
    return { magus, helper, lab, help, mt };
  };

  it('unlogging the helper’s season takes back the magus’s too, and says whose', () => {
    const { magus, helper, help, mt } = pair();
    const r = unlogLinked(helper, help.uid, [], [magus, helper]);
    expect(r.ok).toBe(true);
    expect(r.with).toEqual(['Flavia']);
    expect(helper.seasonLog).toHaveLength(0);
    expect(magus.seasonLog).toHaveLength(0);
    expect(helper.abilities.find((a) => a.uid === mt.uid)?.xp.play ?? 0).toBe(0);
    expect(r.characters.map((c) => c.name).sort()).toEqual(['Bertram', 'Flavia']);
  });

  it('a linked season that cannot be unlogged holds this one too', () => {
    const { magus, helper, lab, help } = pair();
    lab.undo = { final: 'The spell was learned.' };
    const can = canUnlogLinked(help, helper, [magus, helper]);
    expect(can.ok).toBe(false);
    expect(can.why).toMatch(/Flavia’s season/);
    expect(unlogLinked(helper, help.uid, [], [magus, helper]).ok).toBe(false);
    expect(helper.seasonLog).toHaveLength(1);
  });

  it('the reason a linked season holds this one names a character not yet named by kind and covenant', () => {
    const { magus, helper, lab, help } = pair();
    lab.undo = { final: 'The spell was learned.' };
    magus.name = '';
    magus.covenantId = 'cov1';
    expect(canUnlogLinked(help, helper, [magus, helper], [{ id: 'cov1', name: 'Durenmar' }]).why).toMatch(/^It was logged with a magus of Durenmar’s season, which cannot be unlogged yet/);
  });
});

// Batch G, item 9 (#90's review, F8): a lesson to several students shares one link
describe('unlogging one student of a lesson', () => {
  const lesson = () => {
    const teacher = newCharacter('companion', 's1');
    teacher.name = 'Odo';
    const [ada, bel] = ['Ada', 'Bel'].map((name) => {
      const s = newCharacter('companion', 's1');
      s.name = name;
      return s;
    });
    const taught = newSeasonEntry(1220, 'Spring', 'teach', 'Taught Latin to Ada, Bel');
    taught.link = 'T1';
    teacher.seasonLog.push(taught);
    const latin = [ada, bel].map((s) => {
      const ab = ensureAbility(s, 'dead-language', {}, 'Latin');
      const e = newSeasonEntry(1220, 'Spring', 'taught', 'Taught by Odo: Latin (+9 xp)', { [`ability:${ab.uid}`]: 9 });
      e.link = 'T1';
      applySeason(s, e, 1);
      s.seasonLog.push(e);
      return { ab, e };
    });
    // Ada logged a later season: she read a book on the same Latin
    const read = newSeasonEntry(1220, 'Summer', 'study-book', 'Read a Latin grammar (+6 xp)', { [`ability:${latin[0].ab.uid}`]: 6 });
    applySeason(ada, read, 1);
    ada.seasonLog.push(read);
    return { teacher, ada, bel, taught, latin, read };
  };

  it('asks first, naming the teacher and every other student; a season logged alone asks nothing', () => {
    const { teacher, ada, bel, latin } = lesson();
    const can = canUnlogLinked(latin[0].e, ada, [teacher, ada, bel]);
    expect(can.with).toEqual(['Odo', 'Bel']);
    expect(unlogQuestion(latin[0].e, ada, can.with)).toBe('Unlog Spring 1220 for Ada? It was logged with Odo and Bel’s seasons, and Unlog takes each of them back too.');
    expect(unlogQuestion(latin[0].e, ada, ['Odo'])).toMatch(/with Odo’s season, and Unlog takes it back too\.$/);
    expect(unlogQuestion(latin[0].e, ada, [])).toBeUndefined();
  });

  it('names a linked character not yet named by kind and covenant, not as “another character”', () => {
    const { teacher, ada, bel, latin } = lesson();
    bel.name = '';
    bel.type = 'grog';
    bel.covenantId = 'cov1';
    teacher.name = ' ';
    const covs = [{ id: 'cov1', name: 'Durenmar' }];
    const can = canUnlogLinked(latin[0].e, ada, [teacher, ada, bel], covs);
    expect(can.with).toEqual(['a companion of the troupe', 'a grog of Durenmar']);
    expect(unlogQuestion(latin[0].e, ada, can.with)).toBe('Unlog Spring 1220 for Ada? It was logged with a companion of the troupe and a grog of Durenmar’s seasons, and Unlog takes each of them back too.');
    // the covenant not at hand: "of the covenant"
    expect(canUnlogLinked(latin[0].e, ada, [teacher, ada, bel]).with[1]).toBe('a grog of the covenant');
    expect(unlogName({ name: '', type: 'mythic', covenantId: 'cov1' }, covs)).toBe('a Mythic Companion of Durenmar');
    expect(unlogName({ name: 'Bel', type: 'grog' }, covs)).toBe('Bel');
  });

  it('takes back the teacher’s and both students’ lesson, and leaves the student’s later season', () => {
    const { teacher, ada, bel, latin, read } = lesson();
    const r = unlogAtTable(ada, latin[0].e.uid, [], [teacher, ada, bel]);
    expect(r.ok).toBe(true);
    expect(r.with).toEqual(['Odo', 'Bel']);
    const by = (n: string) => r.characters.find((c) => c.name === n)!;
    expect(by('Odo').seasonLog).toHaveLength(0);
    expect(by('Bel').seasonLog).toHaveLength(0);
    expect(by('Ada').seasonLog.map((e) => e.uid)).toEqual([read.uid]);
    expect(by('Ada').abilities.find((a) => a.uid === latin[0].ab.uid)?.xp.play).toBe(6);
    // the troupe's own records are copies: nothing changed until they are saved
    expect(ada.seasonLog).toHaveLength(2);
  });

  it('checks the linked seasons against the student’s own later seasons too', () => {
    // no season the toolkit logs today puts a record on both a teacher's lesson and a student's later
    // season, so the case is made by hand: the teacher's season and Ada's later one hold the same record
    const { teacher, ada, bel, taught, latin, read } = lesson();
    taught.undo = { records: [{ field: 'learned', key: 'charm' }] };
    read.undo = { records: [{ field: 'learned', key: 'charm' }] };
    const r = unlogAtTable(ada, latin[0].e.uid, [], [teacher, ada, bel]);
    expect(r.ok).toBe(false);
    expect(r.why).toMatch(/Odo’s season, which cannot be unlogged yet: .*Ada’s Summer 1220 \(Read a Latin grammar/);
  });
});

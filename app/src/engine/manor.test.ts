// A manor as a covenant's source of income (Lords of Men ch.6). The book's figures: "If a covenant has a
// manor and does not owe knight-service on it, then it is a lesser income source" (LoM line 3030); the
// service "might be paid out in scutage … which costs up to three pounds per year, met by hiring a
// mercenary knight, which costs two pounds, or met by sending a knight of the lord's mesnie. Mesnie
// knights cost about five pounds per year to maintain … but many lords pay much more as largesse" (line 3034).
// "The scutage in England is usually two pounds per knight in 1220" (line 943). The cost is a yearly payment
// to the liege, one of the "taxes to a feudal overlord" Covenants spends among its Tithes (Covenants line 3791).

import { describe, expect, it } from 'vitest';
import { buildGameData } from '../data';
import { newSaga } from '../store/store';
import { writeChronicle } from './chronicle';
import { deriveCovenant, newCovenant } from './covenant';
import { computeIncome } from './covenantRules';
import { planYearEnd } from './covenantYear';
import { knightServiceCost, poundsPerKnight } from './manor';
import { advanceSeasons, DEFAULT_ADVANCE } from './time';
import type { Covenant, IncomeSource, ManorRecord } from './types';

const data = buildGameData();

/** A covenant whose only source is a manor gained in play, at the Lesser level the book gives it. */
function withManor(manor: ManorRecord | undefined, more: Partial<IncomeSource> = {}): Covenant {
  const c = newCovenant('s', 1220);
  c.income = [{ uid: 'm', name: 'Hillside manor', type: 'Agriculture', level: 'Lesser', pounds: 40, inPlay: true, ...(manor ? { manor } : {}), ...more }];
  return c;
}
const line = (c: Covenant) => computeIncome(c, 6).lines[0];
const service = (c: Covenant) => computeIncome(c, 6).service;
const spent = (c: Covenant) => deriveCovenant(c, data, []).finances;

describe('a manor as a source of income (LoM line 3030)', () => {
  it('owes no knight service: a Lesser source, 40 £, with nothing owed', () => {
    const c = withManor({ knights: 0, way: 'scutage' });
    expect(line(c).received).toBe(40);
    expect(line(c).service).toBeUndefined();
    expect(service(c)).toBe(0);
    expect(line(c).notes.join(' ')).not.toMatch(/Knight service/);
    expect(spent(c).expenditures.some((e) => e.label === 'Knight service')).toBe(false);
  });

  it('a source that is not a manor is as it was (an old save)', () => {
    expect(line(withManor(undefined)).received).toBe(40);
    expect(service(withManor(undefined))).toBe(0);
  });

  it('scutage is England’s usual two pounds a knight, and up to three though more is entered', () => {
    expect(service(withManor({ knights: 1, way: 'scutage' }))).toBe(2);
    expect(service(withManor({ knights: 1, way: 'scutage', pounds: 3 }))).toBe(3);
    expect(poundsPerKnight({ knights: 1, way: 'scutage', pounds: 5 })).toBe(3);
  });

  it('a scutage not levied this year costs nothing, and is not told as paid', () => {
    const c = withManor({ knights: 1, way: 'scutage', pounds: 0 });
    expect(line(c).service).toBeUndefined();
    expect(service(c)).toBe(0);
    expect(planYearEnd(c, deriveCovenant(c, data, [])).lines.join(' ')).not.toMatch(/knight service/);
  });

  it('a mercenary knight costs two pounds', () => {
    const c = withManor({ knights: 1, way: 'mercenary' });
    expect(line(c).service?.pounds).toBe(2);
    expect(service(c)).toBe(2);
    expect(line(c).notes).toContain('Knight service, 1 knight by a mercenary knight: 2 £ a year, spent with the year’s tithes and taxes'.replace('’', "'"));
  });

  it('a knight of the mesnie costs about five pounds, and a lord may pay much more', () => {
    expect(service(withManor({ knights: 1, way: 'mesnie' }))).toBe(5);
    // "many lords pay much more as largesse": the mesnie has no cap, unlike scutage
    expect(service(withManor({ knights: 1, way: 'mesnie', pounds: 8 }))).toBe(8);
  });

  it('counts each whole knight owed', () => {
    const c = withManor({ knights: 2, way: 'mercenary' });
    expect(knightServiceCost(c.income[0])?.pounds).toBe(4);
    expect(service(c)).toBe(4);
    // half a knight from an old or hand-made save owes nothing, and says nothing
    expect(knightServiceCost({ manor: { knights: 0.5, way: 'mercenary' } })).toBeUndefined();
  });

  it('the service is a payment to the liege, spent among the tithes and taxes, not taken from what the manor brings in', () => {
    // Covenants line 3791: "taxes to a feudal overlord" are among the Tithes expenditure
    const c = withManor({ knights: 1, way: 'mercenary' });
    expect(line(c).received).toBe(40);
    const without = spent(withManor({ knights: 0, way: 'mercenary' }));
    const f = spent(c);
    expect(f.income).toBe(40);
    expect(f.expenditures.find((e) => e.label === 'Knight service')?.pounds).toBe(2);
    expect(f.totalExpenditure).toBeGreaterThan(without.totalExpenditure);
  });

  it('is owed whatever the year brings: a Slump halves the harvest, not the service, and the income stays above nothing', () => {
    // 40 × 0.5 = 20 received; 5 knights of the mesnie, 25 £, are spent, not taken from the 20
    const c = withManor({ knights: 5, way: 'mesnie' }, { modification: 'Slump' });
    expect(line(c).received).toBe(20);
    expect(service(c)).toBe(25);
  });

  it('the Indebted Hook’s interest is a share of what the sources bring in, the service left out', () => {
    const c = withManor({ knights: 5, way: 'mesnie' }, { modification: 'Slump' });
    c.hooksBoons.push({ uid: 'ind', kind: 'hook', name: 'Indebted', size: 'Major', key: 'hook-Major-indebted' } as never);
    const r = computeIncome(c, 6);
    // three quarters of the 20 £ received (Covenants, Indebted), not of 20 less the 25 £ owed
    expect(r.debt).toBe(15);
  });

  it('the tithe is a tenth of the whole harvest', () => {
    // LoM line 3032: the knight "tithes two pounds per year" of a manor's twenty
    const l = line(withManor({ knights: 1, way: 'scutage' }, { tithed: true }));
    expect(l.tithe).toBe(4);
    expect(l.received).toBe(36);
  });

  it('is in what closing the year would do', () => {
    const c = withManor({ knights: 1, way: 'mercenary' });
    const dc = deriveCovenant(c, data, []);
    const plan = planYearEnd(c, dc);
    expect(plan.income).toBe(40);
    expect(plan.lines).toContain("Hillside manor: knight service, 1 knight by a mercenary knight: 2 £, among the year's expenditure.");
  });
});

describe('the Chronicle tells of the knight service met', () => {
  it('writes a sentence for each way, without he or she', () => {
    const story = (way: ManorRecord['way'], knights = 1) =>
      writeChronicle(
        { year: 1221, season: 'Winter', covenants: [{ name: 'Testhold', realm: 'Magic', service: [{ name: 'Hillside manor', knights, way }], balance: 5, treasury: 50 }], people: [], news: [] },
        () => 0.5,
      )
        .map((s) => s.text)
        .join(' ');
    expect(story('scutage')).toMatch(/The scutage owed for Hillside manor went to its liege/);
    expect(story('mercenary', 2)).toMatch(/2 hired knights served the year’s due for Hillside manor/);
    expect(story('mesnie')).toMatch(/A knight of the covenant’s household rode out/);
    expect(story('mesnie')).not.toMatch(/\b(he|she|his|her|him)\b/i);
  });

  it('closing a year with a manor owing service says what it cost, and tells it', () => {
    const s = newSaga('T');
    s.currentYear = 1220;
    s.currentSeason = 'Autumn';
    const cov = withManor({ knights: 1, way: 'scutage' });
    cov.sagaId = s.id;
    cov.name = 'Testhold';
    const { reports } = advanceSeasons({ saga: s, characters: [], covenants: [cov] }, data, 2, { ...DEFAULT_ADVANCE, yearEnd: { ...DEFAULT_ADVANCE.yearEnd, rollIncome: false } });
    const winter = reports.find((r) => r.season === 'Winter')!;
    expect(winter.story!.map((x) => x.text).join(' ')).toMatch(/The scutage owed for Hillside manor/);
    expect(winter.lines.some((l) => /knight service, 1 knight by scutage: 2 £/.test(l.text))).toBe(true);
  });
});

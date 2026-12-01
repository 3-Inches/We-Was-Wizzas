// A manor as a covenant's source of income (Lords of Men ch.6). The book's figures: "If a covenant has a
// manor and does not owe knight-service on it, then it is a lesser income source" (LoM line 3030); the
// service "might be paid out in scutage … which costs up to three pounds per year, met by hiring a
// mercenary knight, which costs two pounds, or met by sending a knight of the lord's mesnie. Mesnie
// knights cost about five pounds per year to maintain … but many lords pay much more as largesse" (line 3034).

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

describe('a manor as a source of income (LoM line 3030)', () => {
  it('owes no knight service: a Lesser source, 40 £, with nothing taken', () => {
    const l = line(withManor({ knights: 0, way: 'scutage' }));
    expect(l.received).toBe(40);
    expect(l.service).toBeUndefined();
    expect(l.notes.join(' ')).not.toMatch(/Knight service/);
  });

  it('a source that is not a manor is as it was (an old save)', () => {
    expect(line(withManor(undefined)).received).toBe(40);
  });

  it('scutage costs up to three pounds a knight, and no more though more is entered', () => {
    expect(line(withManor({ knights: 1, way: 'scutage' })).received).toBe(37);
    expect(poundsPerKnight({ knights: 1, way: 'scutage', pounds: 5 })).toBe(3);
    // England's usual two pounds (LoM line 943)
    expect(line(withManor({ knights: 1, way: 'scutage', pounds: 2 })).received).toBe(38);
  });

  it('a mercenary knight costs two pounds', () => {
    const l = line(withManor({ knights: 1, way: 'mercenary' }));
    expect(l.service?.pounds).toBe(2);
    expect(l.received).toBe(38);
    expect(l.notes).toContain('Knight service, 1 knight by a mercenary knight: 2 £');
  });

  it('a knight of the mesnie costs about five pounds, and a lord may pay much more', () => {
    expect(line(withManor({ knights: 1, way: 'mesnie' })).received).toBe(35);
    // "many lords pay much more as largesse": the mesnie has no cap, unlike scutage
    expect(line(withManor({ knights: 1, way: 'mesnie', pounds: 8 })).received).toBe(32);
  });

  it('counts each knight owed', () => {
    const c = withManor({ knights: 2, way: 'mercenary' });
    expect(knightServiceCost(c.income[0])?.pounds).toBe(4);
    expect(line(c).received).toBe(36);
  });

  it('the service is owed whatever the year brings: a Slump halves the harvest, not the service', () => {
    // 40 × 0.5 = 20, less 2 £ = 18 (taking it before the Slump would give 19)
    expect(line(withManor({ knights: 1, way: 'mercenary' }, { modification: 'Slump' })).received).toBe(18);
  });

  it('the tithe is a tenth of the harvest, and the service comes after it', () => {
    // 40 less a tenth = 36, less 3 £ = 33 (a tenth of what is left after scutage would give 33.3, rounded up to 34)
    const l = line(withManor({ knights: 1, way: 'scutage' }, { tithed: true }));
    expect(l.tithe).toBe(4);
    expect(l.received).toBe(33);
  });

  it('is in the covenant’s income for the year, and in what closing the year would do', () => {
    const c = withManor({ knights: 1, way: 'mercenary' });
    const dc = deriveCovenant(c, data, []);
    expect(dc.finances.income).toBe(38);
    const plan = planYearEnd(c, dc);
    expect(plan.income).toBe(38);
    expect(plan.lines).toContain('Hillside manor: knight service, 1 knight by a mercenary knight: 2 £, taken from its income.');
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
    expect(winter.lines.some((l) => /knight service, 1 knight by scutage: 3 £/.test(l.text))).toBe(true);
  });
});

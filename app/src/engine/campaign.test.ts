// A season on campaign (Lords of Men, line 4082): −1 Living Conditions for each year with a season in a
// campaigning army, and a Disease Avoidance roll (Art & Academe, line 1734) after a whole year, against the
// bloody flux, "common in towns and campaigning armies" (Art & Academe, line 1832).

import { describe, expect, it } from 'vitest';
import { buildGameData } from '../data';
import { campaignLiving, campaignRun, fluxDef, oweCampaignRoll, rollFlux } from './campaign';
import { deriveCharacter } from './character/derive';
import { newCharacter } from './character/factory';
import { newSeasonEntry } from './longterm';
import { DEFAULT_HOUSE_RULES, type Character, type Season } from './types';
import { unlogSeason } from './unlog';
import { livingConditions } from './yearEnd';

const data = buildGameData();
const faces = (...f: number[]) => {
  let i = 0;
  return () => (f[i++ % f.length] + 0.5) / 10;
};

function soldier(...seasons: [number, Season][]): Character {
  const c = newCharacter('grog', 'saga');
  c.name = 'Wulf';
  c.characteristics.Sta = 1;
  for (const [y, s] of seasons) {
    const e = newSeasonEntry(y, s, 'campaign', 'On campaign');
    e.campaign = { armyId: 'a', army: 'The count’s host' };
    e.applied = true;
    c.seasonLog.push(e);
  }
  return c;
}

describe('a season on campaign', () => {
  it('costs −1 Living Conditions in each year with a season on campaign, and no more for more seasons (line 4082)', () => {
    const c = soldier([1220, 'Summer'], [1220, 'Autumn'], [1222, 'Spring']);
    expect(campaignLiving(c, 1220)).toBe(-1);
    expect(campaignLiving(c, 1221)).toBe(0);
    expect(campaignLiving(c, 1222)).toBe(-1);
    const d = deriveCharacter(c, data, DEFAULT_HOUSE_RULES);
    const ctx = { aura: { realm: 'Magic' as const, strength: 0 } };
    expect(livingConditions(d, ctx, 1220)).toBe(livingConditions(d, ctx) - 1);
    expect(livingConditions(d, ctx, 1221)).toBe(livingConditions(d, ctx));
  });

  it('counts the seasons in a row across the year’s turn', () => {
    const c = soldier([1220, 'Summer'], [1220, 'Autumn'], [1220, 'Winter'], [1221, 'Spring']);
    expect(campaignRun(c, 1221, 'Spring')).toBe(4);
    expect(campaignRun(c, 1220, 'Winter')).toBe(3);
    expect(campaignRun(c, 1221, 'Summer')).toBe(0);
  });

  it('owes Disease Avoidance in Resolve after a whole year, and after each whole year more', () => {
    const c = soldier([1220, 'Spring'], [1220, 'Summer'], [1220, 'Autumn']);
    expect(oweCampaignRoll(c, 1220, 'Autumn', true)).toBeUndefined();
    c.seasonLog.push({ ...newSeasonEntry(1220, 'Winter', 'campaign', 'On campaign'), applied: true });
    expect(oweCampaignRoll(c, 1220, 'Winter', false)).toBeUndefined();
    expect(oweCampaignRoll(c, 1220, 'Winter', true)).toMatch(/bloody flux \(Stable 6\)/);
    // owed once for the season, however often the season's end is passed
    expect(oweCampaignRoll(c, 1220, 'Winter', true)).toBeUndefined();
    expect(c.owed!.filter((o) => o.kind === 'flux')).toHaveLength(1);
    const more = soldier(...(['Spring', 'Summer', 'Autumn', 'Winter'] as Season[]).flatMap((s) => [[1220, s], [1221, s]] as [number, Season][]));
    expect(oweCampaignRoll(more, 1221, 'Autumn', true)).toBeUndefined();
    expect(oweCampaignRoll(more, 1221, 'Winter', true)).toBeDefined();
  });

  it('is taken back with its season by Unlog while it waits', () => {
    const c = soldier([1220, 'Spring'], [1220, 'Summer'], [1220, 'Autumn'], [1220, 'Winter']);
    oweCampaignRoll(c, 1220, 'Winter', true);
    const e = c.seasonLog.at(-1)!;
    unlogSeason(c, e.uid);
    expect((c.owed ?? []).filter((o) => o.kind === 'flux')).toEqual([]);
  });

  it('takes back a waiting flux roll when any season of the year is unlogged, not only the fourth', () => {
    const c = soldier([1220, 'Spring'], [1220, 'Summer'], [1220, 'Autumn'], [1220, 'Winter']);
    oweCampaignRoll(c, 1220, 'Winter', true);
    expect(unlogSeason(c, c.seasonLog[0].uid).ok).toBe(true);
    expect(campaignRun(c, 1220, 'Winter')).toBe(3);
    expect((c.owed ?? []).filter((o) => o.kind === 'flux')).toEqual([]);
  });

  it('rolls Stamina + Living Conditions + a stress die against Stable 6: caught below, a stage worse on a botch, and stands once made', () => {
    expect(fluxDef()).toMatchObject({ name: 'Bloody Flux', stage: 'Serious', stable: 6 });
    const o = { year: 1220, season: 'Winter' as Season };
    // Stamina 1, Living Conditions −1, a die of 3: 3, short of 6
    const c = soldier([1220, 'Winter']);
    rollFlux(c, deriveCharacter(c, data, DEFAULT_HOUSE_RULES), -1, o, faces(3));
    expect(c.illnesses?.map((i) => i.stage)).toEqual(['Serious']);
    expect(c.seasonLog[0].undo?.rolled).toMatch(/stands/);
    // a die of 8: 8, avoided
    const ok = soldier([1220, 'Winter']);
    expect(rollFlux(ok, deriveCharacter(ok, data, DEFAULT_HOUSE_RULES), -1, o, faces(8)).join(' ')).toMatch(/Avoided/);
    expect(ok.illnesses ?? []).toEqual([]);
    // a 0 and a botch: Major
    const b = soldier([1220, 'Winter']);
    rollFlux(b, deriveCharacter(b, data, DEFAULT_HOUSE_RULES), -1, o, faces(0, 0));
    expect(b.illnesses?.map((i) => i.stage)).toEqual(['Major']);
  });
});

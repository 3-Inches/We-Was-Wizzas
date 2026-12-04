// A group's orders (Lords of Men, Chapter Nine): Morale and Discipline (line 5767), the disordered and
// routed group, rallying, and the group with no leader.

import { describe, expect, it } from 'vitest';
import { afterCheck, afterRally, fightsTrained, groupBlows, groupRoll, rallyEase, traitBonus } from './morale';

const faces = (...f: number[]) => {
  let i = 0;
  return () => (f[i++ % f.length] + 0.5) / 10;
};
const member = (...traits: [string, number][]) => ({ personality: traits.map(([trait, score], i) => ({ uid: `${i}`, trait, score })) });

describe('Discipline and Morale', () => {
  it('adds the lowest Loyal or Brave only when every member has it positive (lines 5779, 5798)', () => {
    expect(traitBonus([member(['Loyal', 2]), member(['Loyal', 1]), member(['loyal', 3])], 'Loyal')).toBe(1);
    expect(traitBonus([member(['Loyal', 2]), member(['Brave', 3])], 'Loyal')).toBe(0);
    expect(traitBonus([member(['Brave', 2]), member(['Brave', -1])], 'Brave')).toBe(0);
  });

  it('rolls the leader’s Presence + Leadership + a stress die, and a group with no leader fails (lines 5777, 5852)', () => {
    expect(groupRoll('Morale', 1, 3, 0, 9, 1, faces(5))).toMatchObject({ ok: true, total: 9 });
    expect(groupRoll('Morale', 1, 3, 0, 9, 1, faces(4))).toMatchObject({ ok: false, total: 8 });
    expect(groupRoll('Morale', 9, 9, 0, 3, 1, faces(5), true)).toMatchObject({ ok: false });
    expect(groupRoll('Morale', 9, 9, 0, 3, 1, faces(0, 0)).text).toMatch(/botch/);
  });

  it('disorders a group on a failed check, and routs a disordered one on a failed Morale check, not on Discipline (lines 5813 to 5819)', () => {
    expect(afterCheck('steady', true, 'discipline', false)).toBe('disordered');
    expect(afterCheck('steady', true, 'discipline', true)).toBe('steady');
    expect(afterCheck('disordered', true, 'discipline', false)).toBe('disordered-twice');
    expect(afterCheck('disordered', false, 'discipline', false)).toBe('disordered');
    expect(afterCheck('disordered', true, 'morale', false)).toBe('routed');
    expect(afterCheck('steady', false, 'morale', false)).toBe('disordered');
  });

  it('halves the blows of a disordered untrained group, and a trained one fights untrained (lines 5815, 5817)', () => {
    expect(groupBlows(5, 'disordered', false)).toBe(3);
    expect(groupBlows(5, 'disordered', true)).toBe(5);
    expect(groupBlows(5, 'disordered-twice', true)).toBe(3);
    expect(fightsTrained('disordered', true)).toBe(false);
    expect(fightsTrained('steady', true)).toBe(true);
  });

  it('rallies a routed group to disordered, a disordered one to good order (line 5829), at the situation’s Ease Factor with casualties (line 5835)', () => {
    expect(afterRally('routed', true)).toBe('disordered');
    expect(afterRally('disordered-twice', true)).toBe('steady');
    expect(afterRally('routed', false)).toBe('routed');
    expect(rallyEase(9, 'none')).toBe(9);
    expect(rallyEase(9, 'some')).toBe(10);
    expect(rallyEase(6, 'half')).toBe(9);
  });
});

// Batch G, item 8 (#90's review, F4): Quick build spends every pool. Across the roles and five seeds, a
// pool kept 5 xp or more (a Redcap Apprenticeship at 278 of 300, Physician of Salerno 25 of 50, a faerie
// wizard's Later Life 624 of 675). What is left after the whole scores is kept toward the next score of an
// Ability the pool may buy (DE line 1261: "Z is the number of experience points acquired towards the
// next level"), none past its cap; a pool that still cannot be spent is named in the build's log.

import { describe, expect, it } from 'vitest';
import { buildGameData } from '../../data';
import { DEFAULT_HOUSE_RULES, type Saga } from '../types';
import { addVirtue, ensureAbility, newCharacter } from '../character/factory';
import { deriveCharacter } from '../character/derive';
import { generateCharacter } from '../generate/character';
import { ROLES } from '../generate/roles';
import { seeded } from '../generate/random';
import { autoBuild } from './autobuild';

const data = buildGameData();
const rules = DEFAULT_HOUSE_RULES;
const saga = { id: 's', name: 'Test', tribunal: 'Rhine', enabledBooks: [], houseRules: rules, currentYear: 1220, options: {} } as unknown as Saga;
const SEEDS = [1, 2, 3, 4, 5];

/**
 * The builds whose pool cannot be spent, as "role seed: pool": none today. A case that comes is named
 * here, and its log must say so.
 */
const CANNOT_SPEND: string[] = [];

describe('Quick build spends every pool, for every role and five seeds', () => {
  const unspent: string[] = [];
  for (const role of ROLES) {
    it(role.id, () => {
      for (const seed of SEEDS) {
        const g = generateCharacter({ type: role.type, role: role.id, variety: 'varied', npc: true, seed }, { data, saga, rules });
        const d = deriveCharacter(g.c, data, rules);
        for (const b of d.budgets) {
          const left = b.total - b.spent;
          const name = `${role.id} ${seed}: ${b.label}`;
          if (left >= 5) {
            unspent.push(name);
            expect(CANNOT_SPEND, `${name} keeps ${left} of ${b.total} xp`).toContain(name);
            expect(g.log.some((l) => l.startsWith(`${b.label}: ${left} xp left unspent`)), `${name}: the log says so`).toBe(true);
          }
        }
        // the remainders are kept within each Ability's cap: the rules check takes nothing back
        expect(g.log.filter((l) => /^Fixed: Lower .* to \d+: Took back/.test(l)), `${role.id} ${seed}`).toEqual([]);
      }
    }, 60_000);
  }
  it('names only the cases that come', () => {
    expect(unspent.sort()).toEqual([...CANNOT_SPEND].sort());
  });
});

describe('a pool that cannot be spent', () => {
  it('is said so in the log: Educated, with Latin and Artes Liberales set by hand', () => {
    const c = newCharacter('companion', 's');
    c.age = 25;
    addVirtue(c, data, 'educated', 'Minor');
    for (const [id, param] of [['dead-language', 'Latin'], ['artes-liberales', undefined]] as const) {
      const ab = ensureAbility(c, id, {}, param);
      c.overrides[`ability:${ab.uid}`] = 3;
    }
    const { log } = autoBuild(c, { answers: {}, declined: [] }, { data, rules, saga, archetypes: ['scholar'], rng: seeded(1) });
    const b = deriveCharacter(c, data, rules).budgets.find((x) => x.label === 'Educated')!;
    expect(b.total - b.spent).toBe(50);
    expect(log).toContain('Educated: 50 xp left unspent; no Ability it may buy is left to raise.');
  });

  it('an Affinity counts toward the cap: the remainder never lifts a score above it', () => {
    // a young scholar with Affinity with Artes Liberales and Educated: every point of the pool spent,
    // and no Ability over its cap
    for (const seed of SEEDS) {
      const c = newCharacter('companion', 's');
      c.age = 20;
      addVirtue(c, data, 'educated', 'Minor');
      addVirtue(c, data, 'affinity-with-ability', 'Minor', 'artes-liberales');
      autoBuild(c, { answers: {}, declined: [] }, { data, rules, saga, archetypes: ['scholar'], rng: seeded(seed) });
      const d = deriveCharacter(c, data, rules);
      const b = d.budgets.find((x) => x.label === 'Educated')!;
      expect(b.total - b.spent, `seed ${seed}`).toBeLessThan(5);
      for (const a of d.abilities) expect(a.score, `${a.name}, seed ${seed}`).toBeLessThanOrEqual(a.cap);
    }
  });
});

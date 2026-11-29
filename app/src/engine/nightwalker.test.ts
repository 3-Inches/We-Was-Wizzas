// The Nightwalkers (Hedge Magic, Revised Edition): straying and the night battles.
import { describe, expect, it } from 'vitest';
import { buildGameData } from '../data';
import { addVirtue, ensureAbility, newCharacter } from './character/factory';
import { deriveCharacter } from './character/derive';
import { DEFAULT_HOUSE_RULES } from './types';
import { BATTLE_OUTCOMES, leadEase, strayBotchDice, strayEase, strayTotal } from './nightwalker';

const data = buildGameData();

describe('nightwalkers', () => {
  it('the Nightwalker Virtue gives Second Sight 1 for the spirit', () => {
    const c = newCharacter('companion', 'n');
    addVirtue(c, data, 'nightwalker', 'Major');
    expect(deriveCharacter(c, data, DEFAULT_HOUSE_RULES).abilities.find((a) => a.abilityId === 'second-sight')?.total).toBe(1);
  });
  it('spirit travel: Stamina + Athletics against the destination, +3 an object; leading another +3', () => {
    const c = newCharacter('companion', 'n');
    c.characteristics.Sta = 2;
    ensureAbility(c, 'athletics', { play: 15 });
    expect(strayTotal(deriveCharacter(c, data, DEFAULT_HOUSE_RULES))).toBe(4);
    expect(strayEase(9, 2)).toBe(15);
    expect(leadEase(9)).toBe(12);
    expect(leadEase()).toBe(3);
  });
  // the owner's decision of 29 November 2026: straying is a Magic act, and a foreign aura adds a botch die
  // a point "for an attempted supernatural act" (DE line 17490); the total is left alone
  it('spirit travel in a foreign aura: a botch die a point, twice in a regio; a Magic aura adds none', () => {
    expect(strayBotchDice({}, undefined)).toBe(1);
    expect(strayBotchDice({}, { realm: 'Divine', strength: 3 })).toBe(4);
    expect(strayBotchDice({}, { realm: 'Infernal', strength: 2, regio: true })).toBe(5);
    expect(strayBotchDice({}, { realm: 'Magic', strength: 5 })).toBe(1);
    expect(strayBotchDice({}, { realm: 'Faerie', strength: 4 })).toBe(5);
  });
  it('a battle won holds the harvest; a rout of the enemy makes it grow', () => {
    expect(BATTLE_OUTCOMES.map((o) => o.mod)).toEqual(['Slump', 'Contraction', 'Stagnation', 'Status Quo', 'Growth', 'Expansion', 'Boom']);
  });
});

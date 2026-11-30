// Batch F, item 6: the botch dice of each hedge, faerie and holy roll come from its engine, not its card,
// and are checked here on the books' own cases. A foreign aura adds a die for each point of its rating, and
// twice that in a regio (DE, Realm Interaction and Regiones).
import { describe, expect, it } from 'vitest';
import { buildGameData } from '../data';
import { newCharacter } from './character/factory';
import { deriveCharacter } from './character/derive';
import { elementalBotchDice } from './elementalMagic';
import { bargainBotchDice, riteBotchDice } from './faerieWizardry';
import { witchBotchDice } from './folkWitch';
import { gruagachBotchDice } from './gruagach';
import { godsAidTotal, miracleTotal } from './holy';
import { charmBotchDice, entreatyBotchDice, learnedAura } from './learnedMagic';
import { auraModifier, type AuraState } from './magic';
import { SYMPATHY_COUNTERS, castingBotchDice, characterBotchDice, rollBotchDice } from './botchDice';
import { vitkiBotchDice } from './vitkir';
import { strayBotchDice } from './nightwalker';
import { seasonRollBotchDice } from './seasonRolls';
import { experimentBotchDice } from './experiment';
import { avoidanceRoll, townExposure } from './disease';
import { communionRoll } from './tribunal';
import { varyScript } from './initiation';
import { blockadeRoll, captainsRoll, indirectRoll, proxyRoll, sabotageRoll } from './trade';
import { rollGroupTraining } from './turb';
import { boomRoll, rollExertion, sellOpposed } from './workshop';
import { exchange, staminaCheck } from './rolls';
import { apprenticePiece, courtDecision, debateAttack, etiquetteRoll, journeymanContract, petitionArgument, type Debater } from './society';
import type { Rng } from './dice';
import { rollWound } from './recovery';
import { botchDiceOf } from './dice';
import { twilightAvoidance, visForStudy, visStudyBotchDice } from './longterm';
import { DEFAULT_HOUSE_RULES } from './types';
import { ageCharacter, covenantAttendants } from './yearEnd';
import { addVirtue } from './character/factory';
import { witchCastingScore } from './folkWitch';

const data = buildGameData();
const aura = (realm: AuraState['realm'], strength: number, regio = false): AuraState => ({ realm, strength, ...(regio ? { regio } : {}) });
const iron = (score: number) => ({ sympathy: [{ uid: 't', trait: 'Iron', score }] });

describe('the entreaty of a learned magician (HMRE, Mitigation of Realm Interaction Effects)', () => {
  it('the book’s Giacomo: three realms called in an Infernal aura of 4, eight botch dice', () => {
    // "four extra for the Infernal aura and three more because he entreated three separate powers"; the card rolled 4
    expect(entreatyBotchDice({}, aura('Infernal', 4), ['Magic', 'Faerie', 'Divine'])).toBe(8);
  });
  it('one realm in no aura: two; in an Infernal regio of 4 the aura’s dice double', () => {
    expect(entreatyBotchDice({}, aura('None', 0), ['Divine'])).toBe(2);
    expect(entreatyBotchDice({}, aura('Infernal', 4, true), ['Magic', 'Faerie', 'Divine'])).toBe(12);
  });
  // the owner's decision of 29 November 2026: the realms' dice are the entreaty's (HMRE lines 4575 to 4577)
  it('Giacomo’s charm after that entreaty takes the aura’s four dice, not the three realms’ again', () => {
    const infernal4 = aura('Infernal', 4);
    expect(entreatyBotchDice({}, infernal4, ['Magic', 'Faerie', 'Divine'])).toBe(8);
    expect(charmBotchDice({}, { auraBotch: learnedAura(infernal4).botch, fromText: false, latin: 5 })).toBe(5);
    expect(charmBotchDice({}, { auraBotch: learnedAura(infernal4).botch, fromText: false, latin: 5, vis: 2 })).toBe(7);
  });
  it('a charm read from a text: a die for each point of Language below 5', () => {
    expect(charmBotchDice({}, { auraBotch: 0, fromText: true, latin: 3 })).toBe(3);
    expect(charmBotchDice({}, { auraBotch: 0, fromText: false, latin: 3 })).toBe(1);
    expect(charmBotchDice({}, { auraBotch: 0, fromText: true, latin: 5 })).toBe(1);
  });
});

describe('faerie rites and bargains (RoP: Faerie)', () => {
  const dominion3 = auraModifier('Faerie', aura('Divine', 3)).botch;
  it('a Dominion aura of 3 is foreign to Faerie: three more dice; a Faerie aura adds none', () => {
    expect(dominion3).toBe(3);
    expect(auraModifier('Faerie', aura('Faerie', 5)).botch).toBe(0);
    expect(riteBotchDice({ sympathy: [] }, { auraBotch: dominion3 })).toBe(4);
    expect(bargainBotchDice({ sympathy: [] }, dominion3)).toBe(4);
  });
  it('an Iron −3 trait: "at least three additional botch dice", on a rite and on a bargain', () => {
    expect(riteBotchDice(iron(-3), { auraBotch: 0 })).toBe(4);
    expect(bargainBotchDice(iron(-3), 0)).toBe(4);
    // a positive trait adds none
    expect(bargainBotchDice(iron(3), 0)).toBe(1);
  });
  it('vis adds a die a pawn "unless the vis is associated with Faerie"', () => {
    expect(riteBotchDice({ sympathy: [] }, { auraBotch: 0, vis: 2 })).toBe(3);
    expect(riteBotchDice({ sympathy: [] }, { auraBotch: 0, vis: 2, faerieVis: true })).toBe(1);
    expect(riteBotchDice(iron(-3), { auraBotch: dominion3, vis: 2 })).toBe(9);
  });
});

describe('the hedge traditions (HMRE)', () => {
  it('a gruagach’s vis: a die a pawn, as for Hermetic magi; a Dominion aura of 3 adds three', () => {
    const a = auraModifier('Magic', aura('Divine', 3));
    expect(gruagachBotchDice({}, { auraBotch: a.botch }, 2)).toBe(6);
    expect(gruagachBotchDice({}, { auraBotch: 0 }, 0)).toBe(1);
  });
  it('an elementalist’s vis: a die a pawn, no more than the limit', () => {
    expect(elementalBotchDice({}, { auraBotch: 0 }, 2, 6)).toBe(3);
    expect(elementalBotchDice({}, { auraBotch: 0 }, 5, 3)).toBe(4);
    expect(elementalBotchDice({}, { auraBotch: 2 }, 0, 3)).toBe(3);
  });
  it('a folk witch: one, and a foreign aura’s; a Magic aura adds none', () => {
    expect(witchBotchDice({}, { auraBotch: auraModifier('Magic', aura('Infernal', 2)).botch })).toBe(3);
    expect(witchBotchDice({}, { auraBotch: auraModifier('Magic', aura('Magic', 5)).botch })).toBe(1);
  });
  // HMRE line 1741 is silent on vis and botches; the owner's decision of 29 November 2026 takes the core
  // rule, "+1 botch die per pawn of vis used" (DE line 9313)
  it('a Gifted folk witch’s vis: a die a pawn; an unGifted one adds no vis, so no die', () => {
    const gifted = newCharacter('companion', 'g');
    addVirtue(gifted, data, 'folk-witch', 'Free');
    addVirtue(gifted, data, 'the-gift', 'Free');
    const dg = deriveCharacter(gifted, data, DEFAULT_HOUSE_RULES);
    expect(witchBotchDice({}, witchCastingScore(gifted, dg, 'witch-healing', undefined, { vis: 2 }))).toBe(3);
    expect(witchBotchDice({}, witchCastingScore(gifted, dg, 'witch-healing', aura('Infernal', 2), { vis: 2 }))).toBe(5);
    expect(witchBotchDice({}, witchCastingScore(gifted, dg, 'witch-healing', undefined))).toBe(1);
    // the healing's own cost is vis used too (HMRE line 1826, "must spend"; DE line 9313, "includes the pawns
    // used to make a Ritual spell possible"): a Heavy Wound's 5 pawns, with 2 more added to the score
    expect(witchBotchDice({}, witchCastingScore(gifted, dg, 'witch-healing', undefined), 5)).toBe(6);
    expect(witchBotchDice({}, witchCastingScore(gifted, dg, 'witch-healing', undefined, { vis: 2 }), 5)).toBe(8);
    const plain = newCharacter('companion', 'p');
    addVirtue(plain, data, 'folk-witch', 'Free');
    addVirtue(plain, data, 'witch-healing', 'Major');
    const dp = deriveCharacter(plain, data, DEFAULT_HOUSE_RULES);
    expect(witchBotchDice({}, witchCastingScore(plain, dp, 'witch-healing', undefined, { vis: 2 }))).toBe(1);
    // an unGifted witch adds no vis to the score, but still spends the healing's own
    expect(witchBotchDice({}, witchCastingScore(plain, dp, 'witch-healing', undefined, { vis: 2 }), 3)).toBe(4);
  });
});

describe('holy rolls (RoP: The Divine)', () => {
  const dc = deriveCharacter(newCharacter('companion', 's'), data, DEFAULT_HOUSE_RULES);
  it('God’s aid: "at least three Botch dice"', () => {
    expect(botchDiceOf(godsAidTotal(dc))).toBe(3);
  });
  it('a prayer for a miracle: one in the Dominion, and an Infernal aura of 3 adds three (the card rolled one)', () => {
    expect(botchDiceOf(miracleTotal(dc, { aura: aura('Divine', 3) }))).toBe(1);
    expect(botchDiceOf(miracleTotal(dc, { aura: aura('Infernal', 3) }))).toBe(4);
  });
});

describe('studying from vis (DE line 16215)', () => {
  it('a die for each pawn studied: Creo 12 takes three pawns, and three dice', () => {
    expect(visStudyBotchDice({}, visForStudy(12))).toBe(3);
    expect(visStudyBotchDice({}, visForStudy(0))).toBe(1);
  });
});

// Batch G, item 6: the Magic tab's and the Dice page's counts, which the cards made themselves
describe('a spell cast from the sheet (DE, Sources of Botch Dice)', () => {
  it('a die a pawn of vis, and twice for Infernal vis (DE line 17827)', () => {
    expect(castingBotchDice({}, { extra: 0, visPawns: 4 })).toBe(5);
    expect(castingBotchDice({}, { extra: 0, visPawns: 4, infernalVis: true })).toBe(9);
    // Infernal vis with no pawns spent adds nothing
    expect(castingBotchDice({}, { extra: 2, infernalVis: true })).toBe(3);
    // where the vis taken is known (the covenant's Characteristic rituals), only its Infernal pawns count twice
    expect(castingBotchDice({}, { extra: 0, visPawns: 4, infernalPawns: 1 })).toBe(6);
    expect(castingBotchDice({}, { extra: 0, visPawns: 4, infernalPawns: 9 })).toBe(9);
    expect(castingBotchDice({}, { extra: 0, visPawns: 0, infernalPawns: 2 })).toBe(1);
  });
  it('Mythic Stamina takes one die off, and the golden cord and Mastery theirs first', () => {
    expect(castingBotchDice({}, { extra: 0, visPawns: 4, mythic: 1 })).toBe(4);
    expect(castingBotchDice({}, { extra: 3, golden: 2, mastery: 1, mythic: 1 })).toBe(0);
    // "reduce the number of dice by one": one die becomes none
    expect(castingBotchDice({}, { extra: 0, mythic: 1 })).toBe(0);
  });
  it('Unpredictable Magic: "you must always roll at least one botch die", even with Mastery', () => {
    expect(castingBotchDice({}, { extra: 0, mastery: 3 })).toBe(0);
    expect(castingBotchDice({}, { extra: 0, mastery: 3, unpredictable: true })).toBe(1);
    expect(castingBotchDice({}, { extra: 0, mythic: 1, unpredictable: true })).toBe(1);
    // and it adds no die where there are more
    expect(castingBotchDice({}, { extra: 0, visPawns: 2, unpredictable: true })).toBe(3);
  });
});

describe('a roll on the Dice page', () => {
  it('Mythic (Characteristic) takes one die off, to none at least; a negative Sympathy Trait adds its size', () => {
    expect(rollBotchDice({}, 1, 0)).toBe(1);
    expect(rollBotchDice({}, 1, 1)).toBe(0);
    expect(rollBotchDice({}, 0, 1)).toBe(0);
    // Iron −3: "at least three additional botch dice", which Mythic Stamina does not take off
    expect(rollBotchDice({ sympathy: [{ uid: 't', trait: 'Iron', score: -3 }] }, 1, 0)).toBe(4);
    expect(rollBotchDice({ sympathy: [{ uid: 't', trait: 'Iron', score: -3 }] }, 1, 1)).toBe(3);
  });
});

// Batch I, item 1: "a number of additional botch dice equal to the character's worst Trait on all botch
// rolls" (RoP: Faerie, Sympathy Traits). Each counter a card may take a character's dice from adds them; the
// Record's type holds this table to SYMPATHY_COUNTERS, which src/quality.test.ts holds the cards to.
describe('a negative Sympathy Trait on every botch roll (RoP: Faerie, Sympathy Traits)', () => {
  const person = (sympathy: { trait: string; score: number }[]) => {
    const c = newCharacter('companion', 'x');
    c.sympathy = sympathy.map((t, i) => ({ uid: `s${i}`, ...t }));
    return c;
  };
  const counters: Record<(typeof SYMPATHY_COUNTERS)[number], (c: ReturnType<typeof person>) => number> = {
    characterBotchDice: (c) => characterBotchDice(c, 1),
    castingBotchDice: (c) => castingBotchDice(c, { extra: 1, visPawns: 2 }),
    rollBotchDice: (c) => rollBotchDice(c, 1, 0),
    riteBotchDice: (c) => riteBotchDice(c, { auraBotch: 2 }),
    bargainBotchDice: (c) => bargainBotchDice(c, 0),
    witchBotchDice: (c) => witchBotchDice(c, { auraBotch: 0 }, 2),
    elementalBotchDice: (c) => elementalBotchDice(c, { auraBotch: 0 }, 2, 6),
    gruagachBotchDice: (c) => gruagachBotchDice(c, { auraBotch: 0 }, 1),
    strayBotchDice: (c) => strayBotchDice(c, aura('Divine', 3)),
    entreatyBotchDice: (c) => entreatyBotchDice(c, aura('Infernal', 4), ['Magic', 'Faerie', 'Divine']),
    charmBotchDice: (c) => charmBotchDice(c, { auraBotch: 0, fromText: true, latin: 3 }),
    vitkiBotchDice: (c) => vitkiBotchDice(c, ['Berkanan'], 2),
    seasonRollBotchDice: (c) => seasonRollBotchDice(c, 'ring'),
    visStudyBotchDice: (c) => visStudyBotchDice(c, 3),
    experimentBotchDice: (c) => experimentBotchDice({ by: c, risk: 1, auraStrength: 3, safety: 5 }),
  };
  for (const [name, count] of Object.entries(counters)) {
    it(`${name}: Iron −3 adds three, the worst trait counts, and a positive one adds none`, () => {
      const none = count(person([]));
      expect(count(person([{ trait: 'Iron', score: -3 }])) - none).toBe(3);
      expect(count(person([{ trait: 'Bells', score: -1 }, { trait: 'Iron', score: -3 }, { trait: 'Winter', score: 4 }])) - none).toBe(3);
      expect(count(person([{ trait: 'Winter', score: 4 }]))).toBe(none);
    });
  }
  it('"always … at least three": a roll whose own dice Mastery or Mythic Stamina took to none still rolls them', () => {
    const iron = person([{ trait: 'Iron', score: -3 }]);
    expect(castingBotchDice(person([]), { extra: 0, mastery: 3 })).toBe(0);
    expect(castingBotchDice(iron, { extra: 0, mastery: 3 })).toBe(3);
    expect(rollBotchDice(iron, 1, 1)).toBe(3);
  });
});

// the engine's own rolls for a character, made from a card or by the clock: a 0, then a botch die of 5 and
// one of 0. One die finds no botch; Iron −1's second die finds it.
describe('the engine’s rolls for a character take the trait’s dice too', () => {
  const seq = (...faces: number[]) => {
    let i = 0;
    return () => (faces[i++ % faces.length] ?? 5) / 10 + 0.01;
  };
  const derived = (sympathy: number) => {
    const c = newCharacter('magus', 'm');
    if (sympathy) c.sympathy = [{ uid: 's', trait: 'Iron', score: sympathy }];
    return { c, d: deriveCharacter(c, data, DEFAULT_HOUSE_RULES) };
  };
  it('avoiding Twilight', () => {
    expect(twilightAvoidance(derived(0).d, 2, 0, seq(0, 5, 0, 5)).botch).toBe(false);
    expect(twilightAvoidance(derived(-1).d, 2, 0, seq(0, 5, 0, 5)).botch).toBe(true);
  });
  it('avoiding a disease', () => {
    expect(avoidanceRoll(derived(0).d, 0, { stable: 9 }, seq(0, 5, 0, 5)).worse).toBe(false);
    expect(avoidanceRoll(derived(-1).d, 0, { stable: 9 }, seq(0, 5, 0, 5)).worse).toBe(true);
  });
  // Batch J: the clock's aging crisis. Age 71, an aging die of 5: 13, a crisis; a simple die of 7 with
  // Decrepitude 1: 16, a serious illness, the Stamina roll against 6 (DE, Aging).
  const crisis = (sympathy: number, attendantSympathy: number, faces: number[]) => {
    const { c, d } = derived(sympathy);
    c.age = 70;
    const attendant = { name: 'Brother Ansel', int: 1, medicine: 3, ...(attendantSympathy ? { sympathy: [{ uid: 'a', trait: 'Iron', score: attendantSympathy }] } : {}) };
    return ageCharacter(c, d, { aura: { realm: 'Magic', strength: 0 } }, 1220, seq(...faces), true, attendant).map((l) => l.text).join(' ');
  };
  it('the attendant’s care in an aging crisis: the attendant’s own trait', () => {
    // the care roll: a 0, then botch dice of 5 and 0
    expect(crisis(0, 0, [5, 7, 0, 5, 0, 5, 9])).toMatch(/Brother Ansel's care does not help/);
    expect(crisis(0, -1, [5, 7, 0, 5, 0, 5, 9])).toMatch(/Brother Ansel botches the care/);
    // the patient's trait is not the attendant's
    expect(crisis(-1, 0, [5, 7, 0, 5, 9])).not.toMatch(/botches the care/);
  });
  it('the Stamina roll to survive an aging crisis: one botch die (DE line 592), and the trait’s', () => {
    // the care roll a 9; the survival roll a 0, then botch dice of 5 and 0
    expect(crisis(0, 0, [5, 7, 9, 0, 5, 0])).not.toMatch(/Stamina roll botches/);
    expect(crisis(-1, 0, [5, 7, 9, 0, 5, 0])).toMatch(/The Stamina roll botches\. Stamina roll 0 against 6/);
  });
  it('covenantAttendants gives a member their Sympathy Traits', () => {
    const { c } = derived(-2);
    c.creation.finalized = true;
    c.abilities.push({ uid: 'm', abilityId: 'medicine', xp: { laterLife: 15 } });
    const cov = { specialists: [], memberIds: [c.id] } as unknown as Parameters<typeof covenantAttendants>[0];
    const [a] = covenantAttendants(cov, [c], (x) => deriveCharacter(x, data, DEFAULT_HOUSE_RULES));
    expect(characterBotchDice(a, 1)).toBe(3);
  });
  it('a trial and an etiquette performance', () => {
    expect(courtDecision(derived(0).d, { innocent: false, badReputation: false, witnessesAgainst: false }, seq(0, 5, 0, 5)).text).not.toMatch(/BOTCH/);
    expect(courtDecision(derived(-1).d, { innocent: false, badReputation: false, witnessesAgainst: false }, seq(0, 5, 0, 5)).text).toMatch(/BOTCH/);
    expect(etiquetteRoll(derived(0).d, 9, 0, 0, seq(0, 5, 0, 5)).botch).toBe(false);
    expect(etiquetteRoll(derived(-1).d, 9, 0, 0, seq(0, 5, 0, 5)).botch).toBe(true);
  });
  it('a wound’s recovery roll', () => {
    const roll = (sympathy: number) => {
      const { c, d } = derived(sympathy);
      c.wounds.light = 1;
      return rollWound(c, d, 'light', 0, {}, seq(0, 5, 0, 5));
    };
    expect(roll(0)).toMatch(/no botch \(5\)/);
    expect(roll(-1)).toMatch(/BOTCH/);
  });
});

// Batch I's review: the rolls a card hands to the engine take the character's count as `botchDice`
// (src/quality.test.ts holds each card to passing one from a counter). On a zero, each rolls the dice it is given:
// two more given, two more dice thrown.

const debater: Debater = { name: 'X', per: 0, com: 1, int: 1, pre: 0, abilities: {}, resistance: 0, clearThinker: false, giftPenalty: 0, lost: 0 };
describe('the rolls a card hands to the engine', () => {
  const rolls: [string, (rng: Rng, botchDice: number) => unknown][] = [
    ['townExposure', (rng, n) => townExposure(2, 'ague', 1, rng, n)],
    ['communionRoll', (rng, n) => communionRoll(2, 3, false, rng, n)],
    ['varyScript', (rng, n) => varyScript(2, 3, 'extend', rng, n)],
    ['captainsRoll', (rng, n) => captainsRoll(5, 5, rng, n)],
    ['blockadeRoll', (rng, n) => blockadeRoll(2, 3, rng, n)],
    ['sabotageRoll', (rng, n) => sabotageRoll(5, 5, 1, 0, rng, n)],
    ['proxyRoll', (rng, n) => proxyRoll(2, 3, rng, n)],
    ['indirectRoll', (rng, n) => indirectRoll(2, 3, 9, rng, n)],
    ['rollGroupTraining', (rng, n) => rollGroupTraining(2, 3, 9, rng, n)],
    ['sellOpposed', (rng, n) => sellOpposed(2, 3, 5, rng, n)],
    ['boomRoll', (rng, n) => boomRoll(2, 3, rng, n)],
    ['rollExertion', (rng, n) => rollExertion(rng, n)],
    ['staminaCheck', (rng, n) => staminaCheck(2, 9, rng, n)],
    // Batch J: the society rolls and a blow in combat
    ['apprenticePiece', (rng, n) => apprenticePiece(3, 1, rng, n)],
    ['journeymanContract', (rng, n) => journeymanContract({ com: 1, bargain: 2, age: 25, craft: 5, relationship: 0, fined: false }, rng, n)],
    ['petitionArgument', (rng, n) => petitionArgument(2, 3, 2, rng, n)],
    ['exchange, the attacker', (rng, n) => exchange({ atk: 5, dam: 3, dfn: 5, soak: 2 }, rng, n)],
    ['exchange, the defender', (rng, n) => exchange({ atk: 5, dam: 3, dfn: 5, soak: 2 }, rng, 1, n)],
    ['debateAttack, the attacker', (rng, n) => debateAttack(debater, debater, 'folk-ken', 'charm', 0, rng, n)],
    ['debateAttack, the defender', (rng, n) => debateAttack(debater, debater, 'folk-ken', 'charm', 0, rng, 1, n)],
  ];
  it.each(rolls)('%s rolls the botch dice it is given', (_, roll) => {
    const thrown = (n: number) => {
      let calls = 0;
      roll(() => (calls++, 0), n);
      return calls;
    };
    expect(thrown(3) - thrown(1)).toBe(2);
  });
});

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
import { auraModifier, castingBotchDice, rollBotchDice, type AuraState } from './magic';
import { botchDiceOf } from './dice';
import { visForStudy, visStudyBotchDice } from './longterm';
import { DEFAULT_HOUSE_RULES } from './types';
import { addVirtue } from './character/factory';
import { witchCastingScore } from './folkWitch';

const data = buildGameData();
const aura = (realm: AuraState['realm'], strength: number, regio = false): AuraState => ({ realm, strength, ...(regio ? { regio } : {}) });
const iron = (score: number) => ({ sympathy: [{ uid: 't', trait: 'Iron', score }] });

describe('the entreaty of a learned magician (HMRE, Mitigation of Realm Interaction Effects)', () => {
  it('the book’s Giacomo: three realms called in an Infernal aura of 4, eight botch dice', () => {
    // "four extra for the Infernal aura and three more because he entreated three separate powers"; the card rolled 4
    expect(entreatyBotchDice(aura('Infernal', 4), ['Magic', 'Faerie', 'Divine'])).toBe(8);
  });
  it('one realm in no aura: two; in an Infernal regio of 4 the aura’s dice double', () => {
    expect(entreatyBotchDice(aura('None', 0), ['Divine'])).toBe(2);
    expect(entreatyBotchDice(aura('Infernal', 4, true), ['Magic', 'Faerie', 'Divine'])).toBe(12);
  });
  // the owner's decision of 29 November 2026: the realms' dice are the entreaty's (HMRE lines 4575 to 4577)
  it('Giacomo’s charm after that entreaty takes the aura’s four dice, not the three realms’ again', () => {
    const infernal4 = aura('Infernal', 4);
    expect(entreatyBotchDice(infernal4, ['Magic', 'Faerie', 'Divine'])).toBe(8);
    expect(charmBotchDice({ auraBotch: learnedAura(infernal4).botch, fromText: false, latin: 5 })).toBe(5);
    expect(charmBotchDice({ auraBotch: learnedAura(infernal4).botch, fromText: false, latin: 5, vis: 2 })).toBe(7);
  });
  it('a charm read from a text: a die for each point of Language below 5', () => {
    expect(charmBotchDice({ auraBotch: 0, fromText: true, latin: 3 })).toBe(3);
    expect(charmBotchDice({ auraBotch: 0, fromText: false, latin: 3 })).toBe(1);
    expect(charmBotchDice({ auraBotch: 0, fromText: true, latin: 5 })).toBe(1);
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
    expect(gruagachBotchDice({ auraBotch: a.botch }, 2)).toBe(6);
    expect(gruagachBotchDice({ auraBotch: 0 }, 0)).toBe(1);
  });
  it('an elementalist’s vis: a die a pawn, no more than the limit', () => {
    expect(elementalBotchDice({ auraBotch: 0 }, 2, 6)).toBe(3);
    expect(elementalBotchDice({ auraBotch: 0 }, 5, 3)).toBe(4);
    expect(elementalBotchDice({ auraBotch: 2 }, 0, 3)).toBe(3);
  });
  it('a folk witch: one, and a foreign aura’s; a Magic aura adds none', () => {
    expect(witchBotchDice({ auraBotch: auraModifier('Magic', aura('Infernal', 2)).botch })).toBe(3);
    expect(witchBotchDice({ auraBotch: auraModifier('Magic', aura('Magic', 5)).botch })).toBe(1);
  });
  // HMRE line 1741 is silent on vis and botches; the owner's decision of 29 November 2026 takes the core
  // rule, "+1 botch die per pawn of vis used" (DE line 9313)
  it('a Gifted folk witch’s vis: a die a pawn; an unGifted one adds no vis, so no die', () => {
    const gifted = newCharacter('companion', 'g');
    addVirtue(gifted, data, 'folk-witch', 'Free');
    addVirtue(gifted, data, 'the-gift', 'Free');
    const dg = deriveCharacter(gifted, data, DEFAULT_HOUSE_RULES);
    expect(witchBotchDice(witchCastingScore(gifted, dg, 'witch-healing', undefined, { vis: 2 }))).toBe(3);
    expect(witchBotchDice(witchCastingScore(gifted, dg, 'witch-healing', aura('Infernal', 2), { vis: 2 }))).toBe(5);
    expect(witchBotchDice(witchCastingScore(gifted, dg, 'witch-healing', undefined))).toBe(1);
    // the healing's own cost is vis used too (HMRE line 1826, "must spend"; DE line 9313, "includes the pawns
    // used to make a Ritual spell possible"): a Heavy Wound's 5 pawns, with 2 more added to the score
    expect(witchBotchDice(witchCastingScore(gifted, dg, 'witch-healing', undefined), 5)).toBe(6);
    expect(witchBotchDice(witchCastingScore(gifted, dg, 'witch-healing', undefined, { vis: 2 }), 5)).toBe(8);
    const plain = newCharacter('companion', 'p');
    addVirtue(plain, data, 'folk-witch', 'Free');
    addVirtue(plain, data, 'witch-healing', 'Major');
    const dp = deriveCharacter(plain, data, DEFAULT_HOUSE_RULES);
    expect(witchBotchDice(witchCastingScore(plain, dp, 'witch-healing', undefined, { vis: 2 }))).toBe(1);
    // an unGifted witch adds no vis to the score, but still spends the healing's own
    expect(witchBotchDice(witchCastingScore(plain, dp, 'witch-healing', undefined, { vis: 2 }), 3)).toBe(4);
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
    expect(visStudyBotchDice(visForStudy(12))).toBe(3);
    expect(visStudyBotchDice(visForStudy(0))).toBe(1);
  });
});

// Batch G, item 6: the Magic tab's and the Dice page's counts, which the cards made themselves
describe('a spell cast from the sheet (DE, Sources of Botch Dice)', () => {
  it('a die a pawn of vis, and twice for Infernal vis (DE line 17827)', () => {
    expect(castingBotchDice({ extra: 0, visPawns: 4 })).toBe(5);
    expect(castingBotchDice({ extra: 0, visPawns: 4, infernalVis: true })).toBe(9);
    // Infernal vis with no pawns spent adds nothing
    expect(castingBotchDice({ extra: 2, infernalVis: true })).toBe(3);
    // where the vis taken is known (the covenant's Characteristic rituals), only its Infernal pawns count twice
    expect(castingBotchDice({ extra: 0, visPawns: 4, infernalPawns: 1 })).toBe(6);
    expect(castingBotchDice({ extra: 0, visPawns: 4, infernalPawns: 9 })).toBe(9);
    expect(castingBotchDice({ extra: 0, visPawns: 0, infernalPawns: 2 })).toBe(1);
  });
  it('Mythic Stamina takes one die off, and the golden cord and Mastery theirs first', () => {
    expect(castingBotchDice({ extra: 0, visPawns: 4, mythic: 1 })).toBe(4);
    expect(castingBotchDice({ extra: 3, golden: 2, mastery: 1, mythic: 1 })).toBe(0);
    // "reduce the number of dice by one": one die becomes none
    expect(castingBotchDice({ extra: 0, mythic: 1 })).toBe(0);
  });
  it('Unpredictable Magic: "you must always roll at least one botch die", even with Mastery', () => {
    expect(castingBotchDice({ extra: 0, mastery: 3 })).toBe(0);
    expect(castingBotchDice({ extra: 0, mastery: 3, unpredictable: true })).toBe(1);
    expect(castingBotchDice({ extra: 0, mythic: 1, unpredictable: true })).toBe(1);
    // and it adds no die where there are more
    expect(castingBotchDice({ extra: 0, visPawns: 2, unpredictable: true })).toBe(3);
  });
});

describe('a roll on the Dice page', () => {
  it('Mythic (Characteristic) takes one die off, to none at least; a negative Sympathy Trait adds its size', () => {
    expect(rollBotchDice(1, 0, 0)).toBe(1);
    expect(rollBotchDice(1, 1, 0)).toBe(0);
    expect(rollBotchDice(0, 1, 0)).toBe(0);
    // Iron −3: "at least three additional botch dice", which Mythic Stamina does not take off
    expect(rollBotchDice(1, 0, 3)).toBe(4);
    expect(rollBotchDice(1, 1, 3)).toBe(3);
  });
});

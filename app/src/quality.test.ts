// Limits that may only go down, and two ceilings. The toolkit's older writing and largest files do not
// yet meet the design principles (docs/design-principles.md); the limits record where they stand so that
// they cannot get worse. When you improve one, lower its limit to the new value. Never raise a limit to
// make a change pass: shorten something else instead.
// The README and the Guide's toolkit page have ceilings instead, set by the owner (19 November 2026): room
// to grow, at most 300 words a pull request each (CLAUDE.md), so new systems are not written in by
// cutting what is there.

import { describe, expect, it } from 'vitest';
import { APP_PLACES } from './data/appPlaces';
import index from './data/generated/mechanics/index.json';
import { TOURS } from './ui/tour/tours';
import { TOOLKIT_GUIDE } from './data/toolkitGuide';
import { guideTexts, sentences as guideSentences, words as guideWords } from './data/guideText';
import { SYMPATHY_COUNTERS } from './engine/botchDice';

const raw = (glob: Record<string, unknown>) => Object.entries(glob as Record<string, string>);
const readme = raw(import.meta.glob('../README.md', { query: '?raw', import: 'default', eager: true }))[0][1];
const sources = raw(import.meta.glob(['./**/*.ts', './**/*.tsx', '!./**/*.test.ts', '!./data/generated/**'], { query: '?raw', import: 'default', eager: true }));

const words = (s: string) => s.split(/\s+/).filter(Boolean).length;

/** The Guide's paragraphs and list items as plain text (src/data/toolkitGuide.ts). */
function guideBlocks(): string[] {
  return guideTexts(TOOLKIT_GUIDE).map((x) => x.text);
}

// ------------------------------------------------------------------------------------------------
// The limits. Lower them as the text improves.

const LIMITS = {
  /** its longest sentence, in words (the principle is 40) */
  guideLongestSentence: 34,
  /** its paragraphs over 85 words (the principle) */
  guideLongBlocks: 0,
  /** tutorial steps over 60 words (they fill a phone's screen and hide the control; roadmap 1.7) */
  tutorialLongSteps: 0,
  /** the longest tutorial step, in words */
  tutorialLongestStep: 60,
  /** the README's longest line, in characters */
  readmeLongestLine: 431,
  /** Game Mechanics topics with no "In the app" pointer */
  topicsWithoutPointer: 23,
};

/** Source files over 800 lines, each with its length now. A file may leave this list and none may join it, and
 * none may grow: split one before adding to it (principle 12), rather than squeezing lines out of it to fit.
 * A number may be lowered when its file shrinks. */
const BIG_FILES: Record<string, number> = {
  'src/engine/character/derive.ts': 882,
  'src/engine/covenant.ts': 1042,
  'src/engine/holy.ts': 877,
  'src/engine/projects.ts': 913,
  'src/engine/types.ts': 1807,
  'src/ui/character/sheet/LabProjects.tsx': 828,
  'src/ui/character/sheet/MagicTab.tsx': 1031,
  'src/ui/covenant/FinancesTab.tsx': 1053,
  'src/ui/pages/MarketPage.tsx': 916,
  'src/ui/pages/QuickBuildPage.tsx': 823,
};

describe('limits that may only go down', () => {
  const blocks = guideBlocks();
  const steps = TOURS.flatMap((t) => t.steps.flatMap((s) => [s.body, ...(s.variants ?? []).map((v) => v.body)].map(words)));
  const topics: string[] = [];
  const walk = (o: unknown) => {
    if (Array.isArray(o)) o.forEach(walk);
    else if (o && typeof o === 'object') {
      const r = o as Record<string, unknown>;
      if (typeof r.id === 'string' && typeof r.title === 'string' && Array.isArray(r.counts)) topics.push(r.id);
      Object.values(r).forEach(walk);
    }
  };
  walk(index);
  const measured = {
    guideLongestSentence: Math.max(...blocks.flatMap((b) => guideSentences(b).map(guideWords))),
    guideLongBlocks: blocks.filter((b) => guideWords(b) > 85).length,
    tutorialLongSteps: steps.filter((n) => n > 60).length,
    tutorialLongestStep: Math.max(...steps),
    readmeLongestLine: Math.max(...readme.split('\n').map((l) => l.length)),
    topicsWithoutPointer: topics.filter((id) => !(APP_PLACES as Record<string, unknown>)[id]).length,
  };

  for (const k of Object.keys(LIMITS) as (keyof typeof LIMITS)[]) {
    it(`${k} is no worse than before`, () => {
      expect(measured[k], `${k} is ${measured[k]}; the limit is ${LIMITS[k]}. Shorten something, do not raise the limit.`).toBeLessThanOrEqual(LIMITS[k]);
    });
  }

  // ceilings, not limits: room to grow, at most 300 words a pull request (CLAUDE.md)
  const CEILINGS = {
    /** the Guide's "Using the toolkit" page, in words (roadmap 1.5 asked for under 6,000) */
    guideWords: { at: blocks.reduce((t, b) => t + guideWords(b), 0), most: 6000 },
    /** the README, in words */
    readmeWords: { at: words(readme), most: 5000 },
  };
  for (const [k, { at, most }] of Object.entries(CEILINGS)) {
    it(`${k} is under its ceiling`, () => {
      expect(at, `${k} is ${at}; the ceiling is ${most}. Shorten something before raising it.`).toBeLessThanOrEqual(most);
    });
  }

  it('finds the Game Mechanics topics', () => {
    expect(topics.length).toBeGreaterThan(50);
  });

  it('lets no new source file grow past 800 lines', () => {
    const big = sources.filter(([, text]) => text.split('\n').length > 800).map(([path]) => path.replace(/^\.\//, 'src/'));
    expect(big.filter((p) => !(p in BIG_FILES)), 'a file passed 800 lines: split it (principle 12)').toEqual([]);
  });

  it('keeps the list of big files current', () => {
    const big = new Set(sources.filter(([, text]) => text.split('\n').length > 800).map(([path]) => path.replace(/^\.\//, 'src/')));
    expect(Object.keys(BIG_FILES).filter((p) => !big.has(p)), 'these are no longer over 800 lines: take them off BIG_FILES').toEqual([]);
  });

  it('lets no big file grow', () => {
    const length = new Map(sources.map(([path, text]) => [path.replace(/^\.\//, 'src/'), text.split('\n').length]));
    const grown = Object.entries(BIG_FILES).filter(([p, most]) => (length.get(p) ?? 0) > most).map(([p, most]) => `${p}: ${length.get(p)} lines, at most ${most}`);
    expect(grown, 'split these before adding to them (principle 12)').toEqual([]);
  });
});

// ------------------------------------------------------------------------------------------------
// What follows Warping (Twilight, the Witch Moon, Nátt-thel, Faerie Calling) is owed on the Resolve list by
// gainWarping (engine/warping.ts). These files change Warping Points (a character's, a season entry's, a
// covenfolk's) another way, each for its reason.
const RAW_WARPING: Record<string, string> = {
  'src/engine/warping.ts': 'gainWarping itself',
  'src/engine/folkWitch.ts': 'witchWarping, which gainWarping calls for a folk witch; and a month more of the Witch Moon, a point each (HMRE line 2069), which its card and the clock for a living witch share',
  'src/engine/longterm.ts': 'applySeason: a season entry’s points, on and off; seasonWarping owes what follows',
  'src/engine/unlog.ts': 'Unlog takes a season’s points off',
  'src/engine/time.ts': 'a season entry’s points, with seasonWarping',
  'src/engine/yearEnd.ts': 'a living covenant’s people warped by the year: prolonged, so nothing follows',
  'src/engine/livingTwilight.ts': 'a Twilight’s own simple die of points, rolled for a living magus',
  'src/ui/character/sheet/PlanSeasonCard.tsx': 'a season logged by hand: its points on the entry, with seasonWarping',
  'src/engine/projects.ts': 'a project worked with no season given',
  'src/engine/experiment.ts': 'it counts the points; its caller adds them',
  'src/engine/labRoutines.ts': 'a point a few seasons: prolonged, and only magi keep lab routines',
  'src/engine/effects.ts': 'a powerful effect’s point: prolonged; and taken off when it ends',
  'src/engine/rituals.ts': 'covenfolk with no sheet; and a cast taken back',
  'src/engine/covenantBoons.ts': 'Distorted Covenfolk, as they are made',
  'src/engine/generate/character.ts': 'a generated character’s past',
  'src/engine/character/factory.ts': 'a new magus’s House point',
  'src/engine/character/fixes.ts': 'a fix to a character being made',
  'src/engine/character/statBlock.ts': 'a character read from a stat block',
  'src/ui/character/steps/DetailsStep.tsx': 'a character being made',
  'src/ui/character/steps/ReviewStep.tsx': 'a character being finished: its Virtues’ points',
  'src/ui/AfterRoll.tsx': 'a botch die rerolled: its points taken off',
  'src/ui/covenant/CovenantEffects.tsx': 'a caster with no sheet to derive',
  'src/ui/character/sheet/OriginalResearch.tsx': 'a magus with no sheet to derive',
  'src/ui/character/sheet/Twilight.tsx': 'Twilight’s own card',
  'src/ui/pages/VitkirPart.tsx': 'Nátt-thel’s own card',
  'src/ui/pages/holy/AscentCard.tsx': 'the Divine Ascent, rolled on its own card',
  'src/ui/pages/holy/HolyPowerCard.tsx': 'a holy power’s botch: the Divine Ascent follows, on its own card',
};

// a Virtue's Ability matched by hand: `e.ability === `${id}:${param}``, or its kind lowercased (Batch F, Found F6)
const MATCHES_ABILITY_KIND = /\.ability\??\.toLowerCase\(\)|\.ability\s*===\s*`\$\{[^`]*\}:\$\{/;

describe('an Ability of a kind', () => {
  it('is matched through namesAbility (engine/abilityRef.ts), one way for every rule', () => {
    const raw = sources.filter(([path, text]) => !path.endsWith('/abilityRef.ts') && MATCHES_ABILITY_KIND.test(text)).map(([path]) => path.replace(/^\.\//, 'src/'));
    expect(raw, 'match a Virtue’s Ability with namesAbility').toEqual([]);
  });

  it('catches each way of matching it by hand', () => {
    for (const t of ['e.ability === `${abilityId}:${param}`', 'e.ability?.toLowerCase() === x', 'e.ability.toLowerCase()']) expect(MATCHES_ABILITY_KIND.test(t), t).toBe(true);
    for (const t of ['e.ability === id', "e.ability === '$param'", 'namesAbility(e.ability, id, param)']) expect(MATCHES_ABILITY_KIND.test(t), t).toBe(false);
  });
});

// any change to Warping Points: `x.warpingPoints += n`, `= n`, `-= n`, `++`, and a season entry's `e.warpingPoints = n`
const CHANGES_WARPING = /(?<!(?:let|const|var)\s+)\bwarpingPoints\s*(?:[-+*/]?=(?!=)|\+\+|--)|(?:\+\+|--)\s*[\w.?!]*\bwarpingPoints\b/;

describe('Warping', () => {
  it('is changed through gainWarping, so what follows it is not forgotten', () => {
    const raw = sources.filter(([, text]) => CHANGES_WARPING.test(text)).map(([path]) => path.replace(/^\.\//, 'src/'));
    expect(raw.filter((p) => !RAW_WARPING[p]), 'add Warping Points with gainWarping (engine/warping.ts), or give the reason here').toEqual([]);
    expect(Object.keys(RAW_WARPING).filter((p) => !raw.includes(p)), 'these no longer change Warping Points directly: take them off RAW_WARPING').toEqual([]);
  });

  it('catches each way of changing the points', () => {
    for (const t of ['c.warpingPoints += 2', 'x.warpingPoints = v', 'c.warpingPoints -= 1', 'c.warpingPoints++', '++c.warpingPoints', 'e.warpingPoints = warping', 'entry.warpingPoints=visBotch'])
      expect(CHANGES_WARPING.test(t), t).toBe(true);
    for (const t of ['const warpingPoints = 0', 'let warpingPoints = 0', 'c.warpingPoints === 2', 'c.warpingPoints >= 5', '{ warpingPoints: 5 }'])
      expect(CHANGES_WARPING.test(t), t).toBe(false);
  });
});

// Batch F, item 6: a card rolls the botch dice its engine counts (botchDice.test.ts holds the books' cases).
// "stressDie(1 + …)" or "stressDie(Math.max(1, …))" in a card is the count worked out there, where a rule
// for it is missed. Each call's first argument is read to its comma at its own depth, so a sum inside a
// call of the card's own (Math.max) is found, and one passed to an engine function (riteBotchDice) is not.
// Batch G, item 6: a count named first ("const dice = Math.max(0, botchDice - myth)", then "stressDie(dice)")
// is the same, so each name in the argument is followed to where the card sets it, or, where it is a
// parameter of the card's own function ("const roll = (label, bonus, botch = 1) => … stressDie(botch)"), to
// each call's argument ("roll('Attack', atk, 1 - dex)"). And a card does not call magicBotchDice, which
// counts a spell's dice without its vis's realm, Mythic Stamina or Unpredictable Magic: castingBotchDice does.
/** The text from i to the first `stop` character at its own depth (or the end of the call it is in). */
function readTo(text: string, i: number, stop: string): { all: string; top: string } {
  let depth = 0;
  let all = '';
  let top = '';
  for (; i < text.length; i++) {
    const ch = text[i];
    if ('([{'.includes(ch)) depth++;
    else if (')]}'.includes(ch)) {
      if (depth === 0) break;
      depth--;
    } else if (stop.includes(ch) && depth === 0) break;
    all += ch;
    if (depth === 0) top += ch;
  }
  return { all, top };
}
const isSum = ({ all, top }: { all: string; top: string }) => /[-+*]/.test(top.replace(/=>|[!=]==?/g, '')) || (/^\s*(Math\.|\()/.test(all) && /[-+*]|Math\./.test(all));
function sumsBotchDice(text: string): boolean {
  for (const m of text.matchAll(/\bstressDie\(/g)) {
    const arg = readTo(text, m.index! + m[0].length, ',');
    if (isSum(arg)) return true;
    for (const [name] of arg.top.matchAll(/\b[A-Za-z_$][\w$]*\b/g)) {
      if (/^(undefined|true|false|null)$/.test(name)) continue;
      for (const set of text.matchAll(new RegExp(`\\b(?:const|let)\\s+${name.replace(/\$/g, '\\$')}\\s*=(?!=)|\\b${name.replace(/\$/g, '\\$')}\\s*[-+*]=`, 'g'))) {
        if (/[-+*]=$/.test(set[0])) return true;
        if (isSum(readTo(text, set.index! + set[0].length, ';\n'))) return true;
      }
      if (paramSums(text, name)) return true;
    }
  }
  return /\bmagicBotchDice\(/.test(text);
}
/** Is `name` a parameter of a function of the card's own that some call of it passes a sum? */
function paramSums(text: string, name: string): boolean {
  for (const fn of text.matchAll(/\b(?:const|let)\s+([\w$]+)\s*=\s*\(([^()]*)\)\s*(?::[^=]*)?=>|\bfunction\s+([\w$]+)\s*\(([^()]*)\)/g)) {
    const at = (fn[2] ?? fn[4]).split(',').map((p) => p.trim().match(/^[\w$]+/)?.[0]).indexOf(name);
    if (at < 0) continue;
    for (const call of text.matchAll(new RegExp(`\\b${(fn[1] ?? fn[3]).replace(/\$/g, '\\$')}\\(`, 'g'))) {
      let i = call.index! + call[0].length;
      for (let k = 0; k < at && i < text.length && text[i - 1] !== ')'; k++) i += readTo(text, i, ',').all.length + 1;
      if (isSum(readTo(text, i, ','))) return true;
    }
  }
  return false;
}

describe('Botch dice', () => {
  it('are counted in the engine, not added up in a card', () => {
    const cards = sources.filter(([path, text]) => /^\.\/ui\//.test(path) && sumsBotchDice(text)).map(([path]) => path.replace(/^\.\//, 'src/'));
    expect(cards, 'count the botch dice in the system’s engine module, as riteBotchDice does').toEqual([]);
  });

  it('catches a sum, and passes a count from the engine', () => {
    for (const t of ['stressDie(1 + tot.auraBotch)', 'stressDie(1 + negBotch.dice + (canVis ? vis : 0))', 'stressDie(1 + called.length)', 'stressDie(n - 1)', 'stressDie(Math.max(1, visPawns))', 'stressDie((a + b))', 'stressDie(f(x) + 1)'])
      expect(sumsBotchDice(t), t).toBe(true);
    for (const t of ['stressDie(1)', 'stressDie(0, undefined, true)', 'stressDie(riteBotchDice(c, { auraBotch, vis }))', 'stressDie(castingBotchDice({ extra: extra + 1, visPawns: vis.pawns }))', 'stressDie(botchDice)', 'stressDie(canBotch ? botchDice : 0, undefined, !canBotch)', 'stressDie(visStudyBotchDice(visPawns))'])
      expect(sumsBotchDice(t), t).toBe(false);
  });

  it('catches a count named in the card, and passes a name an engine function sets', () => {
    for (const t of [
      'const dice = Math.max(0, botchDice - myth) + symBotch.dice;\nstressDie(dice)',
      'const botchDice = Math.max(rules.unpredictable ? 1 : 0, magicBotchDice(extra, golden, ms) - mythSta);\nconst r = stressDie(canBotch ? botchDice : 0, undefined, !canBotch);',
      'let n = 1;\nn += vis;\nstressDie(n)',
      'const visDice = pawns * 2;\nconst n = visDice;\nstressDie(visDice)',
      // Batch G's review: a parameter, and the count a card gave magicBotchDice (CombatTab, CovenantEffects on main)
      "const roll = (label: string, bonus: number, botch = 1) => {\n  const r = stressDie(botch);\n};\nroll(`${line.name} Attack`, line.atk! + dex, 1 - dex)",
      'function roll(label, botch) { stressDie(botch); }\nroll("Defense", qik > 0 ? 0 : 1 + x)',
      'const r = stressDie(magicBotchDice(extra + vis.pawns, c.familiar?.golden ?? 0));',
    ])
      expect(sumsBotchDice(t), t).toBe(true);
    for (const t of [
      'const dice = rollBotchDice(asked, myth, sym.dice);\nstressDie(dice)',
      'const canBotch = stress || (ritual && ms === 0);\nconst botchDice = castingBotchDice({ extra: a + b });\nstressDie(canBotch ? botchDice : 0, undefined, !canBotch)',
      'const n = strayBotchDice(aura);\nstressDie(n)',
      "const roll = (label: string, bonus: number, mythic = 0, rolled = true) => {\n  const botch = rolled ? rollBotchDice(1, mythic, 0) : 0;\n  const r = stressDie(botch);\n};\nroll(`${line.name} Attack`, line.atk! + dex, dex);\nroll('Soak', d.soak, 0, false)",
    ])
      expect(sumsBotchDice(t), t).toBe(false);
  });
});

// Batch I, item 1: a negative Sympathy Trait adds its dice to every botch roll (RoP: Faerie, Sympathy Traits,
// "on all botch rolls"). A card's stress roll for a character takes its botch dice from an engine counter
// that adds them (SYMPATHY_COUNTERS, each tested in engine/botchDice.test.ts): its count, or a name the card
// sets to one, or its own function's parameter that every call fills with one. A roll that cannot botch
// (stressDie's `noBotch`, written `true`) is no botch roll. These files roll a stress die for no character.
const NO_SYMPATHY: Record<string, string> = {
  'src/ui/pages/DashboardPage.tsx': 'a stress die for no one, from the toolbar',
  'src/ui/covenant/LibraryTab.tsx': 'a library search, its scores entered by hand for no character chosen',
  'src/ui/character/sheet/LabItemsTab.tsx': 'the familiar’s roll to free the magus (SilverRescue)',
  'src/ui/pages/GreatProjectsDicePart.tsx': 'breeding for the best, a roll for the menagerie',
};
const COUNTER_CALL = new RegExp(`\\b(?:${SYMPATHY_COUNTERS.join('|')})\\(`);
const escape = (name: string) => name.replace(/\$/g, '\\$');
/** Does this argument's count come from a counter: itself, a name every setting of which does, or a parameter every call fills with one? */
function reachesCounter(text: string, arg: { all: string; top: string }, depth = 0): boolean {
  if (COUNTER_CALL.test(arg.all)) return true;
  if (depth > 2) return false;
  // an object or array written in place ({ mod, botch: botchOf(a) }) has no name at its own depth: follow those inside it
  const names = /[A-Za-z_$]/.test(arg.top) ? arg.top : arg.all;
  for (const [name] of names.matchAll(/\b[A-Za-z_$][\w$]*\b/g)) {
    const sets = [...text.matchAll(new RegExp(`\\b(?:const|let)\\s+${escape(name)}\\s*=(?!=)`, 'g'))].map((m) => readTo(text, m.index! + m[0].length, ';\n'));
    if (sets.length && sets.every((v) => reachesCounter(text, v, depth + 1))) return true;
    const calls = paramArgs(text, name);
    if (calls.length && calls.every((v) => reachesCounter(text, v, depth + 1))) return true;
  }
  return false;
}
/** Where `name` is a parameter of a function of the card's own, the argument each call of it passes there (a default where a call passes none). */
function paramArgs(text: string, name: string): { all: string; top: string }[] {
  const out: { all: string; top: string }[] = [];
  for (const fn of text.matchAll(/\b(?:const|let)\s+([\w$]+)\s*=\s*\(([^()]*)\)\s*(?::[^=]*)?=>|\bfunction\s+([\w$]+)\s*\(([^()]*)\)/g)) {
    const params = (fn[2] ?? fn[4]).split(',').map((p) => p.trim());
    const at = params.map((p) => p.match(/^[\w$]+/)?.[0]).indexOf(name);
    if (at < 0) continue;
    const fallback = params[at].match(/=\s*(.+)$/)?.[1] ?? '';
    for (const call of text.matchAll(new RegExp(`\\b${escape(fn[1] ?? fn[3])}\\(`, 'g'))) {
      if (call.index === fn.index! + fn[0].indexOf(fn[1] ?? fn[3])) continue;
      let i = call.index! + call[0].length;
      let k = 0;
      for (; k < at && text[i - 1] !== ')'; k++) {
        const a = readTo(text, i, ',');
        i += a.all.length + 1;
        if (text[i - 1] === ')') break;
      }
      out.push(k === at && text[i - 1] !== ')' ? readTo(text, i, ',') : { all: fallback, top: fallback });
    }
  }
  return out;
}
/** The stress rolls of a text that leave a negative Sympathy Trait's botch dice out, by their first argument. */
function leavesOutSympathy(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(/\bstressDie\(/g)) {
    const start = m.index! + m[0].length;
    const first = readTo(text, start, ',');
    const rest = readTo(text, start + first.all.length, '');
    if (/^,[^,]*,\s*true\s*$/.test(rest.all)) continue;
    if (!reachesCounter(text, first)) out.push(`stressDie(${first.all.trim()})`);
  }
  return out;
}

// Batch I's review: a card that hands its roll to an engine function is held too. An engine function that
// rolls a stress die of a fixed count (stressDie(1, rng)) takes the character's count as `botchDice`, and every
// card that calls it passes one from a counter; or it rolls for no one, said here.
const ENGINE_NO_SYMPATHY: Record<string, string> = {
  rollIncomeModification: 'the covenant’s Income Modification table, no one’s roll',
  findLabText: 'a search of the Great Library, with no one’s score in it',
  findEnchantment: 'a search of the Great Library, with no one’s score in it',
  breedingRoll: 'breeding beasts',
  perilDamage: 'the peril’s damage; the Soak roll set against it cannot botch',
  itemStressCheck: 'an item at risk, not its owner',
  rollFlawedStory: 'the story’s deciding roll, its total and botch dice entered by hand for no character chosen',
  horseStressRoll: 'the horse’s own roll (its hooves), not its rider’s',
};
/** Exported engine functions that roll a stress die of a fixed count, or of a `botchDice` that is 1 when none is given, and whether each takes one. */
function fixedCountRolls(): Map<string, boolean> {
  const out = new Map<string, boolean>();
  for (const [path, text] of sources) {
    if (!/^\.\/engine\//.test(path)) continue;
    const heads = [...text.matchAll(/^export (?:async )?(?:function\s+([\w$]+)|const\s+([\w$]+)\s*=)/gm)];
    heads.forEach((h, i) => {
      const body = text.slice(h.index!, heads[i + 1]?.index ?? text.length);
      const takes = /\bbotchDice\s*(?::\s*number\s*)?=\s*1\b/.test(body.slice(0, body.indexOf('{')));
      if ((takes && /\bstressDie\(/.test(body)) || /\bstressDie\(\s*[1-9]\d*\s*(?:\)|,(?![^,()]*,\s*true\s*\)))/.test(body)) out.set(h[1] ?? h[2], takes);
    });
  }
  return out;
}
/** A text's calls of these that leave the character's count out: a function that takes none, or a call that passes none from a counter. */
function handsOffSympathy(text: string, rolls: Map<string, boolean>): string[] {
  const out: string[] = [];
  for (const [name, takes] of rolls) {
    for (const m of text.matchAll(new RegExp(`\\b${escape(name)}\\(`, 'g'))) {
      if (!takes) out.push(`${name}: takes no botchDice`);
      else if (!COUNTER_CALL.test(readTo(text, m.index! + m[0].length, '').all)) out.push(`${name}: passes no count from a counter`);
    }
  }
  return out;
}

describe('A negative Sympathy Trait’s botch dice', () => {
  it('are rolled on every stress roll a card makes for a character', () => {
    const cards = sources
      .filter(([path]) => /^\.\/ui\//.test(path) && !NO_SYMPATHY[path.replace(/^\.\//, 'src/')])
      .flatMap(([path, text]) => leavesOutSympathy(text).map((r) => `${path.replace(/^\.\//, 'src/')}: ${r}`));
    expect(cards, 'take the botch dice from a counter in SYMPATHY_COUNTERS (engine/botchDice.ts), or give the reason in NO_SYMPATHY').toEqual([]);
    const listed = Object.keys(NO_SYMPATHY).filter((p) => !sources.some(([path, text]) => path.replace(/^\.\//, 'src/') === p && leavesOutSympathy(text).length));
    expect(listed, 'these roll no stress die without a character’s Sympathy now: take them off NO_SYMPATHY').toEqual([]);
  });

  it('are rolled on every stress roll an engine function makes for the card (Batch I\'s review)', () => {
    const rolls = fixedCountRolls();
    for (const name of Object.keys(ENGINE_NO_SYMPATHY)) rolls.delete(name);
    const cards = sources
      .filter(([path]) => /^\.\/ui\//.test(path) && !NO_SYMPATHY[path.replace(/^\.\//, 'src/')])
      .flatMap(([path, text]) => handsOffSympathy(text, rolls).map((r) => `${path.replace(/^\.\//, 'src/')}: ${r}`));
    expect(cards, 'give the engine function a trailing botchDice, and pass characterBotchDice(c, 1); or say in ENGINE_NO_SYMPATHY whose roll it is').toEqual([]);
    const all = fixedCountRolls();
    expect(Object.keys(ENGINE_NO_SYMPATHY).filter((n) => !all.has(n)), 'no longer a roll of a fixed count: take them off ENGINE_NO_SYMPATHY').toEqual([]);
  });

  it('catches a card that hands the roll to an engine function without the count, and passes one that gives it', () => {
    const rolls = new Map([['townExposure', true], ['communionRoll', false]]);
    expect(handsOffSympathy('const r = townExposure(sta, town, level);', rolls)).toEqual(['townExposure: passes no count from a counter']);
    expect(handsOffSympathy('communionRoll(int, lore, false).text', rolls)).toEqual(['communionRoll: takes no botchDice']);
    expect(handsOffSympathy('const r = townExposure(sta, town, level, undefined, characterBotchDice(d.char, 1));', rolls)).toEqual([]);
  });

  it('catches a roll that leaves them out, and passes one that takes them from a counter', () => {
    for (const t of [
      'const r = stressDie(1);',
      'const r = stress ? stressDie(1) : simpleDie();',
      'const r = stressDie(botchDiceOf(total));',
      'const r = stressDie(entreatyBotchDice_old(aura, called));',
      'const n = 1 + vis;\nstressDie(n)',
      'const dice = castingBotchDice(c, o);\nconst dice = magicBotchDice(1);\nstressDie(dice)',
      "const roll = (label: string, botch = 1) => {\n  const r = stressDie(botch);\n};\nroll('Attack')",
      "const roll = (label: string, botch: number) => {\n  const r = stressDie(botch);\n};\nroll('Attack', characterBotchDice(c, 1));\nroll('Defense', 1)",
      'const r = stressDie(0);',
    ])
      expect(leavesOutSympathy(t).length, t).toBeGreaterThan(0);
    for (const t of [
      'const r = stressDie(characterBotchDice(c, 1));',
      'const theirs = stressDie(0, undefined, true);',
      'stressDie(0, defaultRng, true).value',
      'const r = stressDie(characterBotchDice(c, botchDiceOf(total)));',
      'const botchDice = castingBotchDice(c, { extra });\nconst r = stressDie(canBotch ? botchDice : 0, undefined, !canBotch);',
      "const roll = (label: string, bonus: number, mythic = 0, rolled = true) => {\n  const botch = rolled ? rollBotchDice(c, 1, mythic) : 0;\n  const r = stressDie(botch);\n};\nroll('Soak', d.soak, 0, false)",
      "const roll = (label: string, botch: number) => {\n  const r = stressDie(botch);\n};\nroll('Attack', characterBotchDice(c, 1))",
      'const r = stressDie(strayBotchDice(c, aura));',
    ])
      expect(leavesOutSympathy(t), t).toEqual([]);
  });
});

// Batch J, item 1: the engine's own stress rolls for a character take a negative Sympathy Trait's dice too: the
// clock's (the year's end attendant, the living's seasons, Twilight, the Witch Moon) as well as those a card
// hands it. Each stressDie in an engine file takes its count from a counter, or from a parameter of the
// function it is in; every call of such a function, in the engine or a card, fills that parameter from a
// counter or from a parameter of its own, followed until it does. ENGINE_NO_SYMPATHY names the functions
// that roll for no character, with the reason.
// The rolls in the engine made for no character, or for the other side of a contest the sheet does not keep, by
// function and roll. A function rolling only for no one is in ENGINE_NO_SYMPATHY above.
const ENGINE_OTHER_ROLLS: Record<string, string> = {
  'rollAuraYear: stressDie(t.botchDice)': 'the aura’s own roll on the Strengthening or Weakening table, its botch dice the aura’s',
  'twilightComprehension: stressDie(botchDice)': 'Twilight’s roll against the magus (DE, Comprehending Twilight); the magus’s own takes their Sympathy',
  'captainsRoll: stressDie(1)': 'the other captain, whose scores are entered by hand',
  'sabotageRoll: stressDie(1)': 'the sentries, entered by hand',
  'sellOpposed: stressDie(1)': 'the customer, entered by hand',
};
interface TopFunction { name: string; path: string; params: string[]; at: number; body: string }
/** A file's top-level functions (function declarations and arrow constants), each with its parameters and body. */
function topFunctions(path: string, text: string): TopFunction[] {
  const heads = [...text.matchAll(/^(?:export )?(?:async )?(?:function\s+([\w$]+)\s*(?:<[^>]*>)?\(|const\s+([\w$]+)\s*(?::[^=\n]*)?=\s*(?:async\s*)?(?:<[^>]*>)?\()|^(?:export )?(?:const|let|interface|type|class|enum)\b|^\}/gm)];
  const out: TopFunction[] = [];
  heads.forEach((h, i) => {
    const name = h[1] ?? h[2];
    if (!name) return;
    const open = h.index! + h[0].length;
    const raw = readTo(text, open, '').all;
    const params: string[] = [];
    for (let j = 0; j <= raw.length; ) {
      const p = readTo(raw, j, ',').all;
      params.push(p.trim());
      j += p.length + 1;
    }
    const end = heads.slice(i + 1).find((n) => (n[1] ?? n[2]) || /^(?:export )?(?:const|let|interface|type|class|enum)\b/.test(n[0]))?.index ?? text.length;
    out.push({ name, path, params, at: h.index!, body: text.slice(h.index!, end) });
  });
  return out;
}
const paramName = (p: string) => p.match(/^[\w$]+/)?.[0];
/** The index of the parameter of `fn` that an argument's count comes from, if any. */
function fromParam(fn: TopFunction, arg: { all: string; top: string }, depth = 0): number | undefined {
  const names = fn.params.map(paramName);
  for (const [name] of arg.top.matchAll(/\b[A-Za-z_$][\w$]*\b/g)) {
    const at = names.indexOf(name);
    if (at >= 0) return at;
    if (depth > 2) continue;
    for (const set of fn.body.matchAll(new RegExp(`\\b(?:const|let)\\s+${escape(name)}\\s*=(?!=)`, 'g'))) {
      const via = fromParam(fn, readTo(fn.body, set.index! + set[0].length, ';\n'), depth + 1);
      if (via !== undefined) return via;
    }
  }
  return undefined;
}
/** The argument a call passes at `index`, or the parameter's default where it passes none. */
function argAt(text: string, open: number, index: number, fallback: string): { all: string; top: string } {
  let i = open;
  for (let k = 0; k < index; k++) {
    const a = readTo(text, i, ',');
    i += a.all.length;
    if (text[i] !== ',') return { all: fallback, top: fallback };
    i++;
  }
  const a = readTo(text, i, ',');
  return a.all.trim() && a.all.trim() !== 'undefined' ? a : { all: fallback, top: fallback };
}
/** The engine's stress rolls for a character that leave a negative Sympathy Trait's botch dice out. */
function engineLeavesOutSympathy(files: [string, string][], noOne: Record<string, string>, others: Record<string, string> = {}, seen = new Set<string>()): string[] {
  const out: string[] = [];
  const fns = files.flatMap(([path, text]) => topFunctions(path.replace(/^\.\//, 'src/'), text));
  const takers = new Map<string, { fn: TopFunction; index: number }>();
  for (const fn of fns) {
    if (!/^src\/engine\//.test(fn.path) || fn.path === 'src/engine/dice.ts' || noOne[fn.name]) continue;
    for (const m of fn.body.matchAll(/\bstressDie\(/g)) {
      const start = m.index! + m[0].length;
      const first = readTo(fn.body, start, ',');
      if (/^,[^,]*,\s*true\s*$/.test(readTo(fn.body, start + first.all.length, '').all)) continue;
      if (reachesCounter(fn.body, first)) continue;
      const key = `${fn.name}: stressDie(${first.all.trim()})`;
      if (others[key]) {
        seen.add(key);
        continue;
      }
      const index = fromParam(fn, first);
      if (index !== undefined) takers.set(`${fn.path}#${fn.name}`, { fn, index });
      else out.push(`${fn.path}: ${fn.name}: stressDie(${first.all.trim()})`);
    }
  }
  const done = new Set<string>();
  for (const [key, { fn, index }] of takers) {
    if (done.has(key)) continue;
    done.add(key);
    const exported = /^export /.test(fn.body);
    for (const [p, text] of files) {
      const path = p.replace(/^\.\//, 'src/');
      if (!exported && path !== fn.path) continue;
      if (/^src\/ui\//.test(path) && NO_SYMPATHY[path]) continue;
      if (exported && path !== fn.path && !new RegExp(`\\b${escape(fn.name)}\\b`).test(text.match(/^import[^;]*;/gm)?.join('\n') ?? '')) continue;
      for (const call of text.matchAll(new RegExp(`(?<![.\\w$])${escape(fn.name)}\\(`, 'g'))) {
        if (path === fn.path && call.index === fn.at + fn.body.indexOf(fn.name)) continue;
        const caller = fns.find((f) => f.path === path && f.at <= call.index! && call.index! < f.at + f.body.length);
        if (caller && noOne[caller.name]) continue;
        const arg = argAt(text, call.index! + call[0].length, index, (fn.params[index].match(/=\s*(.+)$/)?.[1] ?? '').trim());
        if (reachesCounter(caller?.body ?? text, arg) || reachesCounter(text, arg)) continue;
        const via = caller && /^src\/engine\//.test(path) ? fromParam(caller, arg) : undefined;
        if (via !== undefined) {
          const k = `${caller!.path}#${caller!.name}`;
          if (!takers.has(k)) takers.set(k, { fn: caller!, index: via });
          continue;
        }
        out.push(`${path}: ${caller?.name ?? '(top level)'} calls ${fn.name} with ${arg.all.trim() || 'no count'}`);
      }
    }
  }
  return out;
}

describe('A negative Sympathy Trait’s botch dice in the engine (Batch J)', () => {
  it('are rolled on every stress roll the engine makes for a character, the clock’s among them', () => {
    const seen = new Set<string>();
    expect(engineLeavesOutSympathy(sources, ENGINE_NO_SYMPATHY, ENGINE_OTHER_ROLLS, seen), 'count the dice with a counter in SYMPATHY_COUNTERS, take them as a parameter every caller fills from one, or say in ENGINE_OTHER_ROLLS whose roll it is').toEqual([]);
    expect(Object.keys(ENGINE_OTHER_ROLLS).filter((k) => !seen.has(k)), 'no such roll now: take them off ENGINE_OTHER_ROLLS').toEqual([]);
  });

  it('a stress die is rolled by stressDie, which the guard above reads, and by no hand-made loop (holy.ts rolled two, Batch J review)', () => {
    // a stress die rolled by hand doubles on a 1 in a loop of its own; dice.ts is where the one loop is
    const byHand = (text: string) => /while\s*\(\s*\w+\s*===\s*1\s*\)\s*\{[^}]*\*=\s*2/.test(text);
    expect(sources.filter(([p, t]) => !/\/dice\.ts$/.test(p) && byHand(t)).map(([p]) => p)).toEqual([]);
    expect(byHand('let f = d10();\n  while (f === 1) {\n    mult *= 2;\n    f = d10();\n  }')).toBe(true);
  });

  it('catches a clock roll that leaves them out, and passes one that takes them', () => {
    const file = (body: string): [string, string][] => [['./engine/clock.ts', body]];
    // the year's end attendant as it was before Batch J (yearEnd.ts, ageOnce)
    expect(engineLeavesOutSympathy(file('function ageOnce(c: Character, attendant?: Attendant): void {\n  const r = stressDie(1, rng);\n}\n'), {})).toEqual(['src/engine/clock.ts: ageOnce: stressDie(1)']);
    expect(engineLeavesOutSympathy(file('function ageOnce(c: Character, attendant?: Attendant): void {\n  const save = stressDie(0, rng).value;\n}\n'), {})).toEqual(['src/engine/clock.ts: ageOnce: stressDie(0)']);
    // a count taken as a parameter is followed to each call, in the engine as in a card
    const helper = 'const roll = (botch = 1, rng: Rng = defaultRng) => stressDie(botch, rng);\n';
    expect(engineLeavesOutSympathy(file(`${helper}export function court(d: DerivedCharacter) {\n  const r = roll(1, rng);\n}\n`), {})).toEqual(['src/engine/clock.ts: court calls roll with 1']);
    expect(engineLeavesOutSympathy(file(`${helper}export function court(d: DerivedCharacter) {\n  const r = roll(undefined, rng);\n}\n`), {})).toEqual(['src/engine/clock.ts: court calls roll with 1']);
    expect(engineLeavesOutSympathy(file(`${helper}export function court(d: DerivedCharacter, n = 1) {\n  const r = roll(n, rng);\n}\nexport function year(c: Character) {\n  court(d);\n}\n`), {})).toEqual(['src/engine/clock.ts: year calls court with 1']);
    for (const ok of [
      'function ageOnce(c: Character, attendant?: Attendant): void {\n  const r = stressDie(characterBotchDice(attendant, 1), rng);\n}\n',
      'function ageOnce(c: Character): void {\n  const dice = characterBotchDice(c, 1);\n  const r = stressDie(dice, rng);\n}\n',
      'function years(c: Character): void {\n  const r = stressDie(0, rng, true);\n}\n',
      `${helper}export function court(d: DerivedCharacter) {\n  const r = roll(characterBotchDice(d.char, 1), rng);\n}\n`,
      `${helper}export function court(d: DerivedCharacter, n = 1) {\n  const r = roll(n, rng);\n}\nexport function year(c: Character) {\n  court(d, characterBotchDice(c, 1));\n}\n`,
    ])
      expect(engineLeavesOutSympathy(file(ok), {}), ok).toEqual([]);
    expect(engineLeavesOutSympathy(file('export function aura(t: Track) {\n  const r = stressDie(t.botchDice, rng);\n}\nexport function year(cov: Covenant) {\n  aura(cov.track);\n}\n'), {}, { 'aura: stressDie(t.botchDice)': 'the aura’s' })).toEqual([]);
  });
});

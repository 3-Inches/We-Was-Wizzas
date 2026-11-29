// Laboratory projects that run season by season (DE, The Laboratory and Enchantments): inventing a
// spell (several of the same Technique and Form at once), preparing an item (a talisman a little at a
// time), attuning a talisman, instilling an effect, extracting vis, taming a creature (DE, Training
// Creatures), and improving the lab itself (Covenants). Each season of work gathers (Lab Total −
// level) points until they reach the level.

import { ART_NAMES, FORMS, TECHNIQUES, type Art, type GameData } from '../data';
import type { DerivedCharacter } from './character/derive';
import type { CharacterContext } from './context';
import { chargedItemCharges, cordPointsCost, familiarBindingLevel, familiarBindingVis, investEffect, longevityBonus, longevityVisCost, openingCost, talismanCapacity, visLimit } from './enchant';
import { experimentBotchDice, labSeasonHazards, rollExperiment } from './experiment';
import { defaultRng, simpleDie, type Rng } from './dice';
import { labContextOf } from './lab';
import { planLabImprovement, workLabImprovement } from './labImprove';
import { recordRoutines, routineClash, routineParts } from './labRoutines';
import { labTotal, type LabActivity, type TotalResult } from './magic';
import type { Character, Covenant, EnchantedItem, LabProject, Season, VisStock } from './types';
import { addVis, infernalPawns, purseOf, taintNote, takeVis, visAvailable, visText } from './vis';
import { uid } from '../util/id';
import { helperParts, type LabHelper } from './labHelp';
import { flawHeld } from './covenantBoons';
import { alchemyYield, digestSeasons, longevityModifier, elixirLevel, holds as hasMystery, horoscopeFor, ingredientPoints, periaptCharges, periaptMaxLevel, rollHoroscope, rollPeriaptHoroscope } from './hermeticMysteries';
import { gainWarping } from './warping';

export const PROJECT_KINDS: { id: LabProject['kind']; label: string; blurb: string; /** DE: may be done by experimentation */ experiment?: boolean; /** the lab work it is, for a lab's restrictions */ activity?: string }[] = [
  { id: 'invent', label: 'Invent a spell', blurb: 'Each season the Lab Total beats the spell’s level by some points; they add up until they reach the level, and the spell is learned. From a Laboratory Text it takes one season, once the Lab Total reaches the level.', experiment: true, activity: 'Spells' },
  { id: 'open', label: 'Prepare an item for enchantment', blurb: 'A season and the Vim vis of its material and size; a talisman can be opened a little at a time.', activity: 'Items' },
  { id: 'attune', label: 'Attune a talisman', blurb: 'A season, whatever the Lab Total, on an item you prepared yourself.', activity: 'Items' },
  { id: 'instill', label: 'Instill an effect', blurb: 'Lab Total over the effect level (double for a lesser device); a pawn per 10 levels, paid in the first season; +5 in your own talisman. A charged item takes a season and no vis, a charge per 5 points over the level.', experiment: true, activity: 'Items' },
  { id: 'extract', label: 'Extract vis', blurb: 'A pawn of Vim for every 10 points (or part) of the Creo Vim Lab Total.', activity: 'Vis Extraction' },
  { id: 'tame', label: 'Tame a creature', blurb: "Rego (Form) Lab Total with Animal Handling and Animal Ken, less the creature's Might, each season in a row, until the points reach its Might. A mundane beast counts as Might 1 + twice its Confidence.", experiment: true },
  { id: 'longevity', label: 'Longevity Ritual', blurb: 'A season: −1 on aging rolls for every 5 points (or part) of the Creo Corpus Lab Total (every 10 for a mundane), a pawn of Creo, Corpus or Vim vis for every 5 years of the subject’s age; for someone else, a Lab Total of 30 or more.', experiment: true, activity: 'Longevity Rituals' },
  { id: 'bind', label: 'Bind a familiar', blurb: 'A season: a Lab Total of at least 25 + its Might + 5 × its Size, a pawn of vis of the binding Technique or Form per 5 points of the Lab Total, and the three cords bought with the Lab Total.', experiment: true, activity: 'Familiar' },
  { id: 'strengthen', label: 'Strengthen the familiar bond', blurb: 'A season with the binding Arts: stronger cords bought with the new Lab Total, for a pawn per 5 points of it less the pawns already spent on the binding.', experiment: true, activity: 'Familiar' },
  { id: 'empower', label: 'Empower the familiar bond', blurb: 'Invest a power in the bond as in an invested device: +5 for the binding Technique or Form, +10 for both; a pawn per 10 levels.', experiment: true, activity: 'Familiar' },
  { id: 'refine', label: 'Raise the lab’s Refinement', blurb: 'A season: Refinement +1 with Magic Theory at least the new Refinement + 3 (and, as a rule of thumb, years working in the lab equal to its Refinement). An Intelligence + Magic Theory roll may gain Highly Organized or find a Hidden Defect; a Free or Minor Flaw can be put right in the same season.' },
  { id: 'install', label: 'Install a lab Virtue', blurb: 'A season for a Minor Virtue, two for a Major, with Magic Theory at least the Refinement + 3 and free space in the lab (or a Flaw taken to balance it). Another Virtue can come out in the same work.' },
  { id: 'repair', label: 'Put a lab Flaw right', blurb: 'A season for a Free or Minor Flaw, two for a Major, with free space for the occupied Size it adds. Some Flaws come of where the lab is, and cannot be.' },
  { id: 'castingTool', label: 'Enchant a casting tool (Verditius)', blurb: 'Enchant Casting Tools: one season, a Lab Total (with Philosophiae, Hubris, the spell’s magnitude and Craft) of twice the level of the spell and its powers; a pawn per 10 levels.', activity: 'Items' },
  { id: 'elixir', label: 'Devise the Lesser Elixir', blurb: 'The Lesser Elixir (The Mysteries): a season and a dose of your own Longevity Ritual (its vis for your age) add a special ingredient. Each adds its Shape and Material bonus in Elixir Points (doubled for one of your own Vulgar Alchemy finds, never above Magic Theory); the Elixir Level, read from the points as an Art from experience and no higher than Magic Theory, adds to the ritual’s bonus.', activity: 'Longevity Rituals' },
  { id: 'fixConnection', label: 'Fix an Arcane Connection', blurb: 'A season and a pawn of Vim make an active Arcane Connection permanent. No Lab Total, but it is laboratory work. The connection must still be active when the season begins.' },
  { id: 'other', label: 'Other lab work', blurb: 'Anything else: the season is recorded with its exposure experience.' },
];

/** Lab improvements: the lab is the covenant's, so what a rise in its Upkeep costs comes from the treasury unless said otherwise. */
export const LAB_IMPROVEMENTS: readonly LabProject['kind'][] = ['refine', 'install', 'repair'];

export function newProject(kind: LabProject['kind']): LabProject {
  return { uid: uid(), kind, name: PROJECT_KINDS.find((k) => k.id === kind)?.label ?? 'Lab work', progress: 0, seasons: 0, visFrom: LAB_IMPROVEMENTS.includes(kind) ? 'covenant' : 'purse' };
}

/** The project another spell is being invented alongside, if any. */
export function inventedWith(p: LabProject, c: Character): LabProject | undefined {
  return (c.projects ?? []).find((x) => x.uid !== p.uid && !x.done && x.kind === 'invent' && x.alongside?.includes(p.uid));
}

/** Spells that may be invented alongside this one: not begun, not already in another's season, of the same Technique and Form (DE). */
export function alongsideCandidates(p: LabProject, c: Character): LabProject[] {
  return (c.projects ?? []).filter((x) => x.uid !== p.uid && !x.done && x.kind === 'invent' && !x.alongside?.length && x.technique === p.technique && x.form === p.form && !!x.level && !x.progress && (!inventedWith(x, c) || inventedWith(x, c)!.uid === p.uid));
}

const highest = (d: DerivedCharacter, arts: readonly Art[]) => Math.max(...arts.map((a) => d.arts[a].score));

/** How many pawns a character may handle in one season: twice Magic Theory (DE, Vis Use Limits). */
export function seasonVisLimit(d: DerivedCharacter): number {
  return visLimit(d.abilities.find((a) => a.abilityId === d.theoryAbility)?.total ?? 0);
}

export function itemOf(c: Character, p: LabProject): EnchantedItem | undefined {
  return p.itemUid ? c.items.find((i) => i.uid === p.itemUid) : undefined;
}

/** Pawns of capacity an item's effects take: a pawn for every 10 levels (or part) of each (DE, Instilling the Effect). */
export function pawnsUsed(it: EnchantedItem, exceptUid?: string): number {
  return it.effects.filter((e) => e.uid !== exceptUid).reduce((t, e) => t + Math.ceil(e.modifiedLevel / 10), 0);
}

export interface ProjectPlan {
  /** the Lab Total that applies, when there is one */
  total?: TotalResult;
  /** points to reach */
  target: number;
  /** points this season */
  gain: number;
  /** vis it needs this season */
  vis?: { arts: Art[]; pawns: number };
  /** the pawns of capacity an opening gives, when a Verditius's craft makes it cost fewer pawns of vis than that */
  opens?: number;
  /** seasons left, counting this one */
  seasonsLeft: number;
  problems: string[];
  /** what this season would do, in a line */
  summary: string;
  /** lab improvements: pounds the change costs when it is done (a rise in Upkeep) */
  pounds?: number;
}

export interface PlanOptions {
  /** the season's experimentation bonus, once rolled */
  bonus?: number;
  /** the character a Longevity Ritual is for, when not the magus */
  subject?: Character;
  data?: GameData;
  /** count a Lab Total that falls short even when experimenting (the experiment brought No Benefit) */
  strict?: boolean;
  /** those helping in the lab this season (labHelp.ts) */
  helpers?: LabHelper[];
  /** the bonus a Laboratory Horoscope gained this season (The Mysteries) */
  horoscope?: number;
  /** the season's Periapt Horoscope came out right */
  periapt?: boolean;
}

/**
 * The Shape and Material bonuses an item offers an effect instilled in it: those of its shapes and
 * materials, and a talisman's attunements too (ArM5, Shape and Material Bonuses; Talismans).
 */
export function shapeMaterialChoices(c: Character, it: EnchantedItem, data?: GameData): { key: string; bonus: number }[] {
  const out = it.shapeMaterialIds.flatMap((id) => {
    const s = data?.shapeMaterial.find((x) => x.id === id);
    return s ? s.bonuses.map((b) => ({ key: `${s.name}: ${b.effect}`, bonus: b.bonus })) : [];
  });
  if (c.talismanUid === it.uid) for (const a of it.attunements) if (!out.some((x) => x.key === a.label)) out.push({ key: a.label, bonus: a.bonus });
  return out;
}

/** An enchanted casting tool's effect level: the spell's, +2 for each mastered ability it mirrors, + its bonus to the casting roll (DE, Enchant Casting Tools). */
export function castingToolLevel(spellLevel: number, t?: { bonus?: number; fast?: boolean; quiet?: number; multiple?: number }): number {
  return spellLevel + (t?.fast ? 2 : 0) + 2 * (t?.quiet ?? 0) + 2 * (t?.multiple ?? 0) + Math.max(0, t?.bonus ?? 0);
}

/** What an enchanted casting tool gives, in words. */
export function castingToolText(t: { bonus?: number; fast?: boolean; quiet?: number; multiple?: number }): string {
  const bits = [t.bonus ? `+${t.bonus} to the casting roll` : '', t.fast ? 'Fast Casting' : '', t.quiet ? `Quiet Casting${t.quiet > 1 ? ' twice' : ''}` : '', t.multiple ? `Multiple Casting (${t.multiple} more)` : ''].filter(Boolean);
  return bits.length ? `: ${bits.join(', ')}` : '';
}

/** May this project be worked by experimentation (DE, Arcane Experimentation)? Not from a Laboratory Text. */
export function canExperiment(p: LabProject): boolean {
  return !!PROJECT_KINDS.find((k) => k.id === p.kind)?.experiment && !p.fromText;
}

/**
 * What a season of work on a project would do, without doing it: the Lab Total with everything the
 * lab gives it (General Quality, Specializations, Missing Ingredients) and what it rules out.
 */
export function planProject(p: LabProject, c: Character, d: DerivedCharacter, ctx: CharacterContext, o: PlanOptions = {}): ProjectPlan {
  const plan = planKind(p, c, d, ctx, o);
  const lab = ctx.lab ? labContextOf(ctx.lab) : undefined;
  if (p.done || !lab) return plan;
  // a lab whose Flaws rule out this kind of work, or experimenting, cannot be used for it
  const activity = PROJECT_KINDS.find((k) => k.id === p.kind)?.activity;
  const out = [activity, p.experiment && canExperiment(p) ? 'Experimentation' : undefined, p.fromText ? 'Texts' : undefined].filter((a): a is string => !!a && lab.impossible.includes(a));
  if (out.length) plan.problems.unshift(`${lab.name} cannot be used for ${out.join(' or ')}: its Flaws rule it out.`);
  return plan;
}

/** The vis a season needs and where it comes from, when there is not enough there. */
export function visShort(p: LabProject, c: Character, ctx: CharacterContext, plan: ProjectPlan): string | undefined {
  if (!plan.vis?.pawns) return undefined;
  const fromCov = p.visFrom === 'covenant' && !!ctx.covenant;
  const have = visAvailable(fromCov ? ctx.covenant!.visStocks : (c.purse?.vis ?? []), plan.vis.arts);
  return have < plan.vis.pawns ? `It needs ${plan.vis.pawns} pawn${plan.vis.pawns > 1 ? 's' : ''} of ${plan.vis.arts.map((a) => ART_NAMES[a]).join(' or ')} vis; ${fromCov ? 'the covenant’s stocks have' : 'the purse has'} ${have}.` : undefined;
}

/**
 * The Craft a Verditius works an item with (DE, Verditius Magic): the best Craft Ability they have,
 * as it stands now. A magus without the Mystery, or without a Craft, has none.
 */
export function verditiusCraft(c: Character, d: DerivedCharacter): { name: string; score: number } | undefined {
  if (!c.virtues.some((v) => v.defId === 'verditius-magic')) return undefined;
  const best = d.abilities.filter((a) => a.abilityId === 'craft-type' && a.total > 0).sort((a, b) => b.total - a.total)[0];
  return best ? { name: best.name, score: best.total } : undefined;
}

function planKind(p: LabProject, c: Character, d: DerivedCharacter, ctx: CharacterContext, o: PlanOptions): ProjectPlan {
  const problems: string[] = [];
  const lab = ctx.lab ? labContextOf(ctx.lab) : undefined;
  const experimenting = !!p.experiment && canExperiment(p);
  const extra = [
    ...(p.bonus ? [{ label: 'Other bonus', value: p.bonus }] : []),
    ...routineParts(p.routines),
    ...(o.bonus ? [{ label: 'Experimentation (simple die + risk)', value: o.bonus }] : []),
    ...helperParts(o.helpers),
    ...(o.horoscope ? [{ label: 'Laboratory Horoscope', value: o.horoscope }] : []),
  ];
  const lt = (activity: LabActivity, te: string, fo: string, x?: { talisman?: boolean; requisites?: Art[]; familiarBond?: 'none' | 'one' | 'both'; fromText?: boolean; holyText?: boolean; forSelfLongevity?: boolean; shapeMaterialBonus?: number; verditiusRunes?: number; craftBonus?: number }) =>
    labTotal(d, { technique: te as never, form: fo as never, requisites: x?.requisites }, {
      activity, aura: ctx.aura, lab, talisman: x?.talisman, familiarBond: x?.familiarBond, fromText: x?.fromText, textByHolyMagus: x?.holyText, forSelfLongevity: x?.forSelfLongevity, experimenting, extra,
      shapeMaterialBonus: x?.shapeMaterialBonus, verditiusRunes: x?.verditiusRunes, craftBonus: x?.craftBonus,
      inFocus: p.inFocus, circumstance: p.circumstances,
    });
  const limit = seasonVisLimit(d);
  const visCheck = (pawns: number) => pawns > limit && problems.push(`${pawns} pawns is more than you can handle in a season (twice Magic Theory: ${limit}).`);
  // experimenting, the simple die may carry a Lab Total that falls short now (DE): the season can still be worked
  const short = (text: string) => (experimenting && !o.bonus && !o.strict ? undefined : problems.push(text));
  const it = itemOf(c, p);
  if (p.done) return { target: 0, gain: 0, seasonsLeft: 0, problems: [p.failed ? 'Came to nothing.' : 'Finished.'], summary: p.failed ? 'Came to nothing.' : 'Finished.' };
  const clash = routineClash(p.routines ?? []);
  if (clash) problems.push(clash);
  switch (p.kind) {
    case 'invent': {
      if (!p.technique || !p.form || !p.level) return { target: 0, gain: 0, seasonsLeft: 0, problems: ['Choose the spell, its Arts and level.'], summary: '' };
      const host = inventedWith(p, c);
      if (host) return { target: 0, gain: 0, seasonsLeft: 0, problems: [`Invented alongside ${host.name}: its seasons are this one's too.`], summary: '' };
      // several spells of the same Technique and Form at once: their levels added, against the lowest of their Lab Totals (DE, Multiple Laboratory Activities)
      const group = [p, ...(p.alongside ?? []).map((u) => c.projects?.find((x) => x.uid === u)).filter((x): x is LabProject => !!x && !x.done)];
      for (const x of group.slice(1)) if (x.kind !== 'invent' || x.technique !== p.technique || x.form !== p.form || !x.level) problems.push(`${x.name} is not a spell of ${ART_NAMES[p.technique]} ${ART_NAMES[p.form]}: take it off.`);
      const total = group.map((x) => lt('spells', p.technique!, p.form!, { requisites: x.requisites, fromText: x.fromText, holyText: x.holyText })).reduce((lo, t) => (t.total < lo.total ? t : lo));
      const level = group.reduce((t, x) => t + (x.level ?? 0), 0);
      const several = group.length > 1 ? ` (${group.length} spells, levels ${group.map((x) => x.level).join(' + ')})` : '';
      if (group.every((x) => x.fromText)) {
        // from a Laboratory Text: one season once the Lab Total equals or exceeds the level (DE)
        const ok = total.total >= level;
        if (!ok) problems.push(`From ${group.length > 1 ? 'Laboratory Texts' : 'a Laboratory Text'} the Lab Total (${total.total}) must reach the level${group.length > 1 ? 's added together' : ''} (${level}).`);
        return { total, target: level, gain: ok ? level - p.progress : 0, seasonsLeft: 1, problems, summary: ok ? `Learned from the Laboratory Text${group.length > 1 ? 's' : ''} in one season (level ${level}${several}).` : '' };
      }
      const gain = Math.max(0, total.total - level);
      if (!gain) short(`The Lab Total (${total.total}) must exceed the level${several ? 's added together' : ''} (${level}).`);
      const left = level - p.progress;
      return { total, target: level, gain, seasonsLeft: gain ? Math.ceil(left / gain) : Infinity, problems, summary: gain ? `+${gain} points toward level ${level}${several} (${p.progress}/${level}).` : experimenting ? `Only the experiment's simple die can carry the Lab Total (${total.total}) past the level (${level}).` : '' };
    }
    case 'refine':
    case 'install':
    case 'repair': {
      const plan = planLabImprovement(p, c, d, ctx, o.data);
      return { ...plan, problems: [...problems, ...plan.problems] };
    }
    case 'open': {
      if (!it) return { target: 0, gain: 0, seasonsLeft: 0, problems: ['Choose the item.'], summary: '' };
      const talisman = c.talismanUid === it.uid;
      const cap = talisman ? talismanCapacity(highest(d, TECHNIQUES), highest(d, FORMS)) : openingCost(it.material, it.size);
      const room = Math.max(0, cap - it.openedPawns);
      // an invested device is opened all at once; a talisman a pawn or more at a time
      // spaces Philosophic Alchemy opened count against the vis, or (chosen on the project) as room on top (The Mysteries)
      const alch = !talisman && it.alchemyOpened && it.openedPawns <= it.alchemyOpened ? it.alchemyOpened : 0;
      const pawns = talisman ? Math.min(p.pawns ?? room, room) : alch ? (p.pawns === -1 ? cap : Math.max(0, cap - alch)) : it.openedPawns ? 0 : cap;
      if (!pawns) problems.push(talisman ? `The talisman holds ${cap} pawns and ${it.openedPawns} are opened.` : alch ? `Philosophic Alchemy has already opened ${alch} spaces, as many as ${it.name} takes.` : 'This item is already prepared.');
      // a Verditius who crafts the item as it is first opened needs fewer pawns, by the Craft score, and never fewer than one (DE, Verditius Magic)
      const craft = !it.openedPawns && (!it.creatorId || it.creatorId === c.id) ? verditiusCraft(c, d) : undefined;
      const crafted = pawns && craft?.score ? Math.max(1, pawns - craft.score) : pawns;
      // Celestial Magic: the season's horoscope bonus comes off the vis to open an invested device, never below a pawn (The Mysteries)
      const stars = crafted && o.horoscope && !talisman && hasMystery(c, 'celestial-magic') ? Math.min(o.horoscope, crafted - 1) : 0;
      const cost = crafted - stars;
      if (cost > limit) problems.push(`${cost} pawns is more than you can handle in a season (twice Magic Theory: ${limit}).`);
      const off = [crafted < pawns ? `${craft!.name} ${craft!.score}` : '', stars ? `the horoscope ${stars}` : ''].filter(Boolean).join(', ');
      const saved = cost < pawns ? ` for ${cost} pawn${cost > 1 ? 's' : ''} of Vim (${off} off the cost)` : '';
      return {
        target: 1, gain: pawns ? 1 : 0, vis: { arts: ['Vi'], pawns: cost }, opens: pawns, seasonsLeft: 1, problems,
        summary: pawns ? (saved ? `Open ${it.name} to hold ${pawns} pawn${pawns > 1 ? 's' : ''}${saved}.` : `Open ${pawns} pawn${pawns > 1 ? 's' : ''} of Vim into ${it.name}${talisman ? ` (${it.openedPawns + pawns}/${cap})` : ''}.`) : '',
      };
    }
    case 'attune': {
      if (!it) return { target: 0, gain: 0, seasonsLeft: 0, problems: ['Choose the item.'], summary: '' };
      if (!it.openedPawns) problems.push('Prepare the item for enchantment first.');
      if (it.creatorId && it.creatorId !== c.id) problems.push('Only an item you prepared yourself can become your talisman.');
      if (c.talismanUid && c.talismanUid !== it.uid) problems.push('A magus has one talisman: destroy the old one first.');
      return { target: 1, gain: 1, seasonsLeft: 1, problems, summary: `Attune ${it.name} as your talisman.` };
    }
    case 'instill': {
      const e = it?.effects.find((x) => x.uid === p.effectUid);
      if (!it || !e) return { target: 0, gain: 0, seasonsLeft: 0, problems: ['Choose the item and the effect (add the effect to the item first).'], summary: '' };
      const talisman = c.talismanUid === it.uid;
      // the Shape and Material bonuses that suit the effect, with a Verditius's runes, held to Magic Theory (ArM5)
      const choices = shapeMaterialChoices(c, it, o.data);
      const sm = (p.sm ?? []).reduce((t, k) => t + (choices.find((x) => x.key === k)?.bonus ?? 0), 0);
      // the item's Verditius runes raise each bonus used (its maker's Philosophiae); a Verditius crafting a lesser or charged item now adds their own
      const used = (p.sm ?? []).filter((k) => choices.some((x) => x.key === k)).length;
      const makesIt = (it.kind === 'lesser' || it.kind === 'charged') && (!it.creatorId || it.creatorId === c.id);
      const perBonus = it.runes ?? (makesIt && c.virtues.some((v) => v.defId === 'verditius-magic') ? (d.abilities.find((a) => a.abilityId === 'philosophiae')?.total ?? 0) : 0);
      const runes = sm > 0 ? perBonus * used : 0;
      // a Verditius adds the Craft score to every Lab Total for an item of their own making, as it stands now (DE, Verditius Magic)
      const ownWork = it.creatorId === c.id || makesIt;
      const total = lt('items', e.technique, e.form, { talisman, requisites: e.requisites, shapeMaterialBonus: sm, verditiusRunes: runes, craftBonus: ownWork ? (verditiusCraft(c, d)?.score ?? 0) : 0 });
      const level = e.modifiedLevel;
      const lesser = it.kind === 'lesser';
      const pawns = Math.ceil(level / 10);
      if (it.kind === 'charged') {
        // a periapt: its charges are the whole Lab Total / 5, for an effect no higher than 5 × Astronomy (The Mysteries, Periapt)
        if (p.periapt) {
          if (!hasMystery(c, 'periapt')) problems.push('Only a magus Initiated into Periapt can make one.');
          const max = periaptMaxLevel(d);
          if (level > max) problems.push(`A periapt's effect can be no higher than 5 × Artes Liberales (astronomy): ${max}.`);
        }
        // charged items: one season and no vis, Lab Total at least the level, a charge per 5 points (or part) over it (DE)
        const charges = p.periapt && o.periapt !== false && total.total >= level ? periaptCharges(total.total) : chargedItemCharges(total.total, level);
        if (!charges) short(`The Lab Total (${total.total}) must reach the level (${level}).`);
        return { total, target: level, gain: charges ? level : 0, seasonsLeft: 1, problems, summary: charges ? `${charges} charge${charges > 1 ? 's' : ''} of ${e.name} in one season${p.periapt ? ' as a periapt, if its horoscope comes out right' : ''}.` : '' };
      }
      const inv = investEffect(total.total, level, lesser ? 'lesser' : talisman ? 'talisman' : 'invested', e.expiry);
      if (!inv.possible) short(inv.reason ?? 'The Lab Total is too low.');
      if (!lesser && pawnsUsed(it, e.uid) + pawns > it.openedPawns) problems.push(`It needs ${pawns} pawns of room; ${it.openedPawns - pawnsUsed(it, e.uid)} of ${it.openedPawns} are free.`);
      // a lesser enchantment's vis is held to what its material and size could take (DE)
      const holds = lesser ? openingCost(it.material, it.size) : Infinity;
      if (pawns > holds) problems.push(`${pawns} pawns of vis is more than ${it.name} can take as a lesser enchantment (${holds}, by its material and size).`);
      if (!p.visPaid) visCheck(pawns);
      const gain = lesser ? (inv.possible ? level : 0) : inv.possible ? inv.pointsPerSeason : 0;
      const left = level - p.progress;
      return {
        total, target: level, gain, vis: p.visPaid ? undefined : { arts: [e.technique, e.form], pawns }, seasonsLeft: gain ? Math.ceil(left / gain) : Infinity, problems,
        summary: gain ? `+${gain} points toward level ${level} (${p.progress}/${level}).` : '',
      };
    }
    case 'tame': {
      if (!p.form) return { target: 0, gain: 0, seasonsLeft: 0, problems: ["Choose the creature's Form."], summary: '' };
      const might = Math.max(1, p.level ?? 1);
      const base = lt('other', 'Re', p.form);
      // Animal Handling and Animal Ken add to a Hermetic tamer's Lab Total (DE, Hermetic Bonuses to Taming)
      const skills = (['animal-handling', 'animal-ken'] as const)
        .map((id) => d.abilities.filter((a) => a.abilityId === id).sort((a, b) => b.total - a.total)[0])
        .filter((a): a is NonNullable<typeof a> => !!a && a.total > 0)
        .map((a) => ({ label: a.name, value: a.total }));
      const total = { ...base, total: base.total + skills.reduce((t, x) => t + x.value, 0), parts: [...base.parts, ...skills] };
      const gain = Math.max(0, total.total - might);
      if (!gain) short(`The Rego ${ART_NAMES[p.form]} Lab Total (${total.total}) must exceed the creature's Might (${might}).`);
      const left = might - p.progress;
      return { total, target: might, gain, seasonsLeft: gain ? Math.ceil(left / gain) : Infinity, problems, summary: gain ? `+${gain} taming points toward ${might} (${p.progress}/${might}).` : '' };
    }
    case 'fixConnection': {
      // DE, Fixing Arcane Connections: a season of laboratory work and one pawn of Vim vis, not based on a Lab Total
      const to = p.connectionTo?.trim();
      if (!to) problems.push('Say what the Arcane Connection is to.');
      return { target: 1, gain: to ? 1 : 0, vis: { arts: ['Vi'], pawns: 1 }, seasonsLeft: 1, problems, summary: `Make the Arcane Connection to ${to || '…'} permanent.` };
    }
    case 'castingTool': {
      const sp = c.spells.find((x) => x.uid === p.spellUid);
      if (!c.virtues.some((v) => v.defId === 'enchant-casting-tools')) problems.push('Only a magus Initiated into Enchant Casting Tools can enchant one.');
      if (!sp) return { target: 0, gain: 0, seasonsLeft: 0, problems: [...problems, 'Choose the spell the tool is for.'], summary: '' };
      if (sp.castingTool) problems.push(`${sp.spell.name}'s casting tool is enchanted already: each can be enchanted once.`);
      const level = castingToolLevel(sp.spell.level ?? 0, p.tool);
      const base = lt('items', sp.spell.technique, sp.spell.form, { requisites: sp.spell.requisites });
      const best = (pred: (id: string) => boolean) => d.abilities.filter((a) => pred(a.abilityId)).sort((a, b) => b.total - a.total)[0];
      const phil = best((id) => id === 'philosophiae');
      const craft = best((id) => id === 'craft-type');
      const hubris = c.personality.find((t) => /hubris/i.test(t.trait))?.score ?? 0;
      const magnitude = Math.ceil((sp.spell.level ?? 0) / 5);
      const add = [
        ...(phil?.total ? [{ label: 'Philosophiae (Verditius runes)', value: phil.total }] : []),
        ...(hubris ? [{ label: 'Hubris', value: hubris }] : []),
        { label: `Magnitude of ${sp.spell.name}`, value: magnitude },
        ...(craft?.total ? [{ label: craft.name, value: craft.total }] : []),
      ];
      const total = { ...base, total: base.total + add.reduce((t, x) => t + x.value, 0), parts: [...base.parts, ...add] };
      if (total.total < 2 * level) short(`The Lab Total (${total.total}) must be twice the effect level (${level} × 2 = ${2 * level}), to finish in one season.`);
      const pawns = Math.ceil(level / 10);
      visCheck(pawns);
      return { total, target: 1, gain: 1, vis: { arts: [sp.spell.technique, sp.spell.form], pawns }, seasonsLeft: 1, problems, summary: `Enchant the casting tool of ${sp.spell.name}: effect level ${level}.` };
    }
    case 'extract': {
      const a = p.alchemy;
      // Hermetic Alchemy: the vessel's Shape and Material bonuses (held to Magic Theory), and Form vis with the Form as a requisite (The Mysteries)
      if (a && !hasMystery(c, 'hermetic-alchemy')) problems.push('Only a magus with Hermetic Alchemy can extract into a vessel or extract Form vis.');
      if (a?.automatic && !digestSeasons(c)) problems.push('Leaving an extraction to digest needs Philosophic Alchemy.');
      const item = a?.itemUid ? c.items.find((x) => x.uid === a.itemUid) : undefined;
      if (a?.itemUid && !a.automatic) problems.push('Ready-opened spaces come only from an extraction left to digest by Philosophic Alchemy.');
      if (item && item.openedPawns) problems.push(`${item.name} is already opened for enchantment.`);
      const form = item ? undefined : a?.form;
      const total = lt('visExtraction', 'Cr', 'Vi', { requisites: form ? [form] : undefined, shapeMaterialBonus: a?.sm });
      const seasons = a?.automatic ? digestSeasons(c) : 1;
      const done = a?.totals ?? [];
      const low = done.length ? Math.min(total.total, ...done) : total.total;
      const pawns = alchemyYield(low, form);
      if (!pawns) problems.push('No Creo Vim Lab Total.');
      const what = item ? `${pawns} enchantment space${pawns === 1 ? '' : 's'} ready-opened in ${item.name}` : `${pawns} pawn${pawns === 1 ? '' : 's'} of ${form ? ART_NAMES[form] : 'Vim'} vis`;
      const digest = a?.automatic ? ` Left to digest beside other lab work${seasons > 1 ? ` for a year (season ${Math.min(done.length + 1, seasons)} of ${seasons}; the lowest season's Lab Total counts)` : ' for the season'}: a seven-day distraction, and no experimenting meanwhile.` : '';
      return { total, target: 1, gain: pawns, seasonsLeft: Math.max(1, seasons - done.length), problems, summary: `${what}.${digest}` };
    }
    case 'elixir': {
      if (!hasMystery(c, 'the-lesser-elixir')) problems.push('Only a magus Initiated into the Lesser Elixir can devise one.');
      const lr = c.longevity;
      if (!lr) problems.push('The Lesser Elixir is added to a dose of your own Longevity Ritual: make one first (or renew the lapsed one).');
      const mt = d.abilities.find((x) => x.abilityId === d.theoryAbility)?.total ?? 0;
      const ing = p.ingredient;
      if (!ing?.name.trim() || !ing.bonus) problems.push('Name the special ingredient and its Shape and Material bonus.');
      const pts = ing ? ingredientPoints(ing.bonus, !!ing.own, mt) : 0;
      const points = (lr?.elixir?.points ?? 0) + pts;
      const level = elixirLevel(points, mt);
      const pawns = longevityVisCost(c.age, lr?.extraVis ?? 0);
      visCheck(pawns);
      return {
        target: 1, gain: 1, vis: { arts: ['Cr', 'Co', 'Vi'], pawns }, seasonsLeft: 1, problems,
        summary: `${ing?.name || 'The ingredient'} adds ${pts} Elixir Point${pts === 1 ? '' : 's'} (${points} in all): Elixir Level ${level}, so −${(lr?.bonus ?? 0) + level} on aging rolls.`,
      };
    }
    case 'longevity': {
      const subject = p.subjectId && p.subjectId !== c.id ? o.subject : c;
      if (!subject) return { target: 0, gain: 0, seasonsLeft: 0, problems: ['The character it is for is not in this saga.'], summary: '' };
      const self = subject === c;
      let total = lt('longevity', 'Cr', 'Co', { forSelfLongevity: self });
      // anyone making a ritual for a subject with Difficult Longevity Ritual halves the Lab Total (DE)
      if (!self && subject.virtues.some((v) => v.defId === 'difficult-longevity-ritual-flaw' && !flawHeld(subject, v)))
        total = { ...total, total: Math.ceil(total.total / 2), halved: true, notes: [...total.notes, `${subject.name || 'The subject'} has Difficult Longevity Ritual: Lab Total halved.`] };
      const extraVis = Math.max(0, p.extraVis ?? 0);
      const t = total.total + extraVis;
      const mundane = !self && isMundane(subject, o.data);
      // for someone else, a Lab Total of 30 or more; a mundane gains a point for every 10 (DE)
      if (!self && t < 30) short(`A Longevity Ritual for someone else needs a Creo Corpus Lab Total of at least 30 (${t}).`);
      const bonus = longevityBonus(total.total, extraVis, mundane);
      const pawns = longevityVisCost(subject.age, extraVis);
      // made in the lab, the ritual's vis counts against twice Magic Theory like any other (DE, Vis Limit)
      visCheck(pawns);
      return {
        total, target: 1, gain: 1, vis: { arts: ['Cr', 'Co', 'Vi'], pawns }, seasonsLeft: 1, problems,
        summary: `−${bonus} on ${self ? 'your' : `${subject.name || 'their'}`} aging rolls (Lab Total ${t}${extraVis ? ` with ${extraVis} extra pawns` : ''}${mundane ? ', a point for every 10 for a mundane' : ''}).`,
      };
    }
    case 'bind':
    case 'strengthen': {
      const f = c.familiar;
      if (!f) return { target: 0, gain: 0, seasonsLeft: 0, problems: ['Add the familiar on the Familiar card first: its Might, Size and the Arts that bind it.'], summary: '' };
      const bound = f.bindingLabTotal > 0;
      if (p.kind === 'bind' && bound) problems.push('This familiar is already bound: strengthen the bond instead.');
      if (p.kind === 'strengthen' && !bound) problems.push('Bind the familiar first.');
      // strengthening uses the Arts of the binding (DE)
      const total = lt('familiar', f.bindingTechnique, f.bindingForm);
      const level = familiarBindingLevel(f.might, f.size);
      const cords = p.cords ?? { golden: f.golden, silver: f.silver, bronze: f.bronze };
      const cost = cordPointsCost(cords.golden, cords.silver, cords.bronze);
      if (cost > total.total) short(`The cords cost ${cost} points; they cannot exceed the Lab Total (${total.total}).`);
      let pawns: number;
      if (p.kind === 'bind') {
        if (total.total < level) short(`The Lab Total (${total.total}) must reach the binding level (25 + Might ${f.might} + 5 × Size ${f.size} = ${level}).`);
        pawns = familiarBindingVis(total.total);
      } else {
        if (total.total <= f.bindingLabTotal) short(`The Lab Total (${total.total}) is no higher than the bond's (${f.bindingLabTotal}): nothing to strengthen.`);
        if (cords.golden < f.golden || cords.silver < f.silver || cords.bronze < f.bronze) problems.push('Strengthening cannot weaken a cord.');
        // a pawn per 5 points of the new Lab Total, less those already spent on the binding (DE)
        pawns = Math.max(0, familiarBindingVis(total.total) - f.pawnsSpent);
      }
      visCheck(pawns);
      return {
        total, target: level, gain: problems.length ? 0 : 1, vis: { arts: [f.bindingTechnique, f.bindingForm], pawns }, seasonsLeft: 1, problems,
        summary: `${p.kind === 'bind' ? `Bind ${f.name || 'the familiar'} (level ${level})` : 'Strengthen the bond'}: golden ${cords.golden}, silver ${cords.silver}, bronze ${cords.bronze} (${cost} of ${total.total} points), ${pawns} pawn${pawns === 1 ? '' : 's'} of ${ART_NAMES[f.bindingTechnique]} or ${ART_NAMES[f.bindingForm]} vis.`,
      };
    }
    case 'empower': {
      const f = c.familiar;
      const e = f?.powers.find((x) => x.uid === p.effectUid);
      if (!f || f.bindingLabTotal <= 0) return { target: 0, gain: 0, seasonsLeft: 0, problems: ['Bind the familiar first.'], summary: '' };
      if (!e) return { target: 0, gain: 0, seasonsLeft: 0, problems: ['Choose the power (add it on the Familiar card first).'], summary: '' };
      // +5 for an effect in the binding Technique or Form, +10 for both, instead of the bonus for other effects (DE)
      const match = Number(e.technique === f.bindingTechnique) + Number(e.form === f.bindingForm);
      const total = lt('familiar', e.technique, e.form, { requisites: e.requisites, familiarBond: match === 2 ? 'both' : match ? 'one' : 'none' });
      const level = e.modifiedLevel;
      const inv = investEffect(total.total, level, 'invested', e.expiry);
      if (!inv.possible) short(inv.reason ?? 'The Lab Total is too low.');
      const pawns = Math.ceil(level / 10);
      if (!p.visPaid) visCheck(pawns);
      const gain = inv.possible ? inv.pointsPerSeason : 0;
      const left = level - p.progress;
      return {
        total, target: level, gain, vis: p.visPaid ? undefined : { arts: [e.technique, e.form], pawns }, seasonsLeft: gain ? Math.ceil(left / gain) : Infinity, problems,
        summary: gain ? `+${gain} points toward level ${level} (${p.progress}/${level}).` : '',
      };
    }
    default:
      return { target: 1, gain: 1, seasonsLeft: 1, problems: [], summary: p.name };
  }
}

/** A familiar's golden cord on the chart's botch dice, unless the lab's Safety already counts it (a lab Virtue for the familiar). */
function goldenCordFor(c: Character, ctx: CharacterContext): number {
  return ctx.lab?.parts.Safety.some((x) => x.label === 'Familiar') ? 0 : (c.familiar?.golden ?? 0);
}

/** Botch dice on the Extraordinary Results Chart for experimenting on a project in this lab. */
export function projectBotchDice(c: Character, ctx: CharacterContext, risk: number): number {
  return experimentBotchDice({ risk, auraStrength: ctx.aura.strength, safety: ctx.lab?.characteristics.Safety ?? 0, goldenCord: goldenCordFor(c, ctx), by: c });
}

/** A project that takes more than a season: a Disaster's second zero destroys what it has made so far (DE). */
function multiSeason(p: LabProject, it: EnchantedItem | undefined, plan: ProjectPlan): boolean {
  const long = (p.kind === 'invent' && !p.fromText) || p.kind === 'tame' || p.kind === 'empower' || (p.kind === 'instill' && it?.kind !== 'charged' && it?.kind !== 'lesser');
  return long && (p.progress > 0 || plan.seasonsLeft > 1);
}

/** Pay a project's vis from the magus's purse or the covenant's stocks. */
function payVis(c: Character, cov: Covenant | undefined, p: LabProject, need: { arts: Art[]; pawns: number }): string | null {
  if (!need.pawns) return '';
  const from = p.visFrom === 'covenant' && cov ? cov.visStocks : purseOf(c).vis;
  const r = takeVis(from, need.arts, need.pawns);
  if (!r.ok) return null;
  const enchantment = ['instill', 'open', 'attune', 'empower', 'castingTool'].includes(p.kind);
  const note = taintNote(r.taken, enchantment);
  return `Spent ${visText(r.taken)} vis${p.visFrom === 'covenant' && cov ? ' from the covenant' : ''}.${note ? ` ${note}` : ''}`;
}

/** A subject with no Gift and no Supernatural Virtue gains less from a Longevity Ritual (DE). */
function isMundane(c: Character, data?: GameData): boolean {
  if (c.type === 'magus') return false;
  return !c.virtues.some((v) => data?.vfById.get(v.defId)?.categories.includes('Supernatural') || /gift/.test(v.defId));
}

export interface WorkOptions {
  rng?: Rng;
  /** the saga's characters: the one a Longevity Ritual is for, when not the magus */
  chars?: Character[];
  /** when, for the record of the season's rolls */
  season?: string;
  /** those helping in the lab this season: marked used once the project's Lab Total is worked */
  helpers?: LabHelper[];
}

/**
 * Work a season on a project. The lab's own Safety and Warping are rolled first, then the
 * experiment if it is done by experimentation (its simple die on the Lab Total, its roll on the
 * Extraordinary Results Chart); the vis is paid, and the season's points gathered unless it was
 * wasted. When it is done the spell is learned, the item opened, attuned or enchanted, the familiar
 * bound, the ritual working, or the vis made. Changes the character (the covenant's stocks, and the
 * subject of a Longevity Ritual) in place. Returns what happened.
 */
export function workProject(c: Character, d: DerivedCharacter, ctx: CharacterContext, cov: Covenant | undefined, projectUid: string, data: GameData, year?: number, o: WorkOptions = {}): string[] {
  const p = c.projects?.find((x) => x.uid === projectUid);
  // a season the project could not be worked at all is no season of lab work for a digestion either
  const worked = !!p && !p.done && !planProject(p, c, d, ctx, { subject: p.subjectId ? o.chars?.find((x) => x.id === p.subjectId) : undefined, data, helpers: o.helpers, horoscope: hopedHoroscope(c, p) }).problems.length;
  const lines = workOne(c, d, ctx, cov, projectUid, data, year, o);
  if (!p || !lines.length || !worked) return lines;
  // Philosophic Alchemy: an extraction left to digest goes on beside the season's other lab work (The Mysteries)
  if (p.kind === 'extract' && p.alchemy?.automatic) return lines;
  const x = (c.projects ?? []).find((y) => !y.done && y.kind === 'extract' && y.alchemy?.automatic);
  if (!x) return lines;
  const head = `${x.name}:`;
  if (p.kind === 'extract') return [...lines, ...spoil(x, `${head} only one vis extraction a season, so the digestion is lost.`)];
  if (p.experiment && canExperiment(p)) return [...lines, ...spoil(x, `${head} experimenting while it digests unsettles the aura: the extraction fails.`)];
  const plan = planProject(x, c, d, ctx, { data });
  if (plan.problems.length) return [...lines, `${head} does not digest this season. ${plan.problems.join(' ')}`];
  return [...lines, ...digestSeason(c, cov, x, plan)];
}

/** The bonus a project's Laboratory Horoscope is made for, when the magus can make one for it: what the season is planned on. */
export function hopedHoroscope(c: Character, p: LabProject): number | undefined {
  return p.horoscope && horoscopeFor(c, p.kind) ? p.horoscope : undefined;
}

/** An extraction left to digest is lost: begun again next season, if it is begun at all (The Mysteries, Philosophic Alchemy). */
function spoil(x: LabProject, line: string): string[] {
  if (!x.alchemy?.totals?.length) return [line.replace(/, so the digestion is lost|: the extraction fails/, ': it does not digest this season')];
  x.alchemy = { ...x.alchemy, totals: [] };
  x.logMark = undefined;
  return [line];
}

/**
 * A season of digestion: its Lab Total recorded, in an unbroken run of seasons (a season away from the
 * lab loses it); once the run is long enough, the vis (or the ready-opened spaces) from the lowest.
 */
function digestSeason(c: Character, cov: Covenant | undefined, x: LabProject, plan: ProjectPlan): string[] {
  const a = x.alchemy!;
  const head = `${x.name}:`;
  const out: string[] = [];
  if (a.totals?.length && x.logMark !== undefined && c.seasonLog.length !== x.logMark + 1) {
    out.push(`${head} a season away from the lab broke the digestion; it begins again.`);
    a.totals = [];
  }
  a.totals = [...(a.totals ?? []), plan.total?.total ?? 0];
  x.seasons += 1;
  x.logMark = c.seasonLog.length;
  const need = digestSeasons(c);
  if (a.totals.length < need) return [...out, `${head} digesting, season ${a.totals.length} of ${need} (Lab Total ${plan.total?.total ?? 0}).`];
  const low = Math.min(...a.totals);
  const item = a.itemUid ? c.items.find((i) => i.uid === a.itemUid) : undefined;
  const n = alchemyYield(low, item ? undefined : a.form);
  a.totals = [];
  x.logMark = undefined;
  if (item) {
    item.openedPawns += n;
    item.alchemyOpened = (item.alchemyOpened ?? 0) + n;
    item.creatorId = item.creatorId ?? c.id;
    x.done = true;
    return [...out, `${head} ${item.name} comes out of the digestion with ${n} enchantment space${n === 1 ? '' : 's'} open (from a Lab Total of ${low}). It can be enchanted now, or opened in the usual way next season with these counted against the vis.`];
  }
  const to = cov && x.visFrom === 'covenant' ? cov.visStocks : purseOf(c).vis;
  addVis(to, a.form ?? 'Vi', n);
  return [...out, `${head} the digestion is done: ${n} pawn${n === 1 ? '' : 's'} of ${a.form ? ART_NAMES[a.form] : 'Vim'} vis${cov && x.visFrom === 'covenant' ? ' for the covenant' : ''} (from a Lab Total of ${low}). Another can begin next season.`];
}

function workOne(c: Character, d: DerivedCharacter, ctx: CharacterContext, cov: Covenant | undefined, projectUid: string, data: GameData, year?: number, o: WorkOptions = {}): string[] {
  const p = c.projects?.find((x) => x.uid === projectUid);
  if (!p || p.done) return [];
  const rng = o.rng ?? defaultRng;
  const subject = p.subjectId && p.subjectId !== c.id ? o.chars?.find((x) => x.id === p.subjectId) : undefined;
  const helpers = o.helpers;
  // planned on the horoscope's bonus: what the season can do if the heavens favor it
  const base0 = planProject(p, c, d, ctx, { subject, data, helpers, horoscope: hopedHoroscope(c, p) });
  const head = `${p.name}:`;
  // the helpers spent the season at a Lab Total, whatever came of it
  if (base0.total) for (const h of helpers ?? []) h.used = p.name;
  if (base0.problems.length) return [`${head} no progress. ${base0.problems.join(' ')}`];
  // nothing is rolled for a season the vis cannot pay for
  const stocks = p.visFrom === 'covenant' && cov ? cov.visStocks : (c.purse?.vis ?? []);
  if (base0.vis?.pawns && visAvailable(stocks, base0.vis.arts) < base0.vis.pawns)
    return [`${head} no progress: it needs ${base0.vis.pawns} pawn${base0.vis.pawns > 1 ? 's' : ''} of ${base0.vis.arts.map((a) => ART_NAMES[a]).join(' or ')} vis${p.visFrom === 'covenant' && cov ? ' in the covenant stocks' : ' in your purse'}.`];
  const lines: string[] = [];
  const when = [o.season, year].filter(Boolean).join(' ');
  const record = (xs: string[]) => xs.length && (p.results = [...(p.results ?? []), ...xs.map((l) => (when ? `${when}: ${l}` : l))].slice(-40));
  // the season's horoscopes, made as it begins (The Mysteries): a Laboratory Horoscope's bonus, a periapt's
  const hs = p.horoscope && horoscopeFor(c, p.kind) ? rollHoroscope(d, p.horoscope, rng) : undefined;
  const ph = p.periapt && itemOf(c, p)?.kind === 'charged' ? rollPeriaptHoroscope(d, rng) : undefined;
  const astro: PlanOptions = { horoscope: hs?.bonus || undefined, periapt: ph ? !ph.botched && ph.total >= ph.ease : undefined };
  const base = hs || ph ? planProject(p, c, d, ctx, { subject, data, helpers, ...astro }) : base0;
  for (const h of [hs, ph]) if (h) lines.push(h.line);
  record([hs?.line, ph?.line].filter((x): x is string => !!x));
  if (base.problems.length && !hs?.botched) return [...lines, `${head} no progress without the horoscope's bonus. ${base.problems.join(' ')}`];
  const enchantment = p.kind === 'instill' || p.kind === 'open' || p.kind === 'bind' || p.kind === 'strengthen' || p.kind === 'empower';
  // the lab itself: an unsafe lab may have an accident, a warped one warps what is made (Covenants)
  const lab = ctx.lab;
  const hz = lab ? labSeasonHazards({ safety: lab.characteristics.Safety, warping: lab.characteristics.Warping }, rng) : undefined;
  // experimentation: a simple die (+ risk) on the Lab Total and a roll on the Extraordinary Results Chart (DE)
  const risk = Math.max(0, Math.min(3, p.experiment?.risk ?? 0));
  // Infernal vis in an enchantment "requires a roll on the experimental results chart" (DE, Tainted Vis): the vis
  // this season would take, looked at before it is taken
  const willTake = base.vis?.pawns ? takeVis(structuredClone(stocks), base.vis.arts, base.vis.pawns).taken : [];
  const tainted = enchantment && infernalPawns(willTake) > 0 && !(p.experiment && canExperiment(p));
  if (tainted) lines.push('Infernal vis in the enchantment: a roll on the Extraordinary Results Chart, as if experimenting (DE, Tainted Vis).');
  const xr = (p.experiment && canExperiment(p)) || tainted ? rollExperiment({ risk, auraStrength: ctx.aura.strength, enchantment, safety: lab?.characteristics.Safety ?? 0, goldenCord: goldenCordFor(c, ctx), by: c }, rng) : undefined;
  if (hz?.lines.length) lines.push(...hz.lines);
  if (xr) lines.push(`Experimenting${risk ? ` (risk +${risk})` : ''}:`, ...xr.lines.map((l) => `  ${l}`));
  record([...(hz?.lines ?? []), ...(xr?.lines ?? [])]);
  const wp = (hz?.warpingPoints ?? 0) + (xr?.warpingPoints ?? 0);
  if (wp) {
    // a single event: Twilight follows on two or more, owed on the Resolve list (warping.ts)
    const follows = year !== undefined && o.season ? gainWarping(c, d, { points: wp, why: 'from the lab', year, season: o.season as Season, living: !!cov?.living || !!c.wanderer }) : ((c.warpingPoints += wp), wp >= 2 ? "Roll for Wizard's Twilight." : undefined);
    lines.push(`${wp} Warping Point${wp > 1 ? 's' : ''} for ${c.name || 'the magus'}.${follows ? ` ${follows}` : ''}`);
  }
  // the chart rolled only for Infernal vis adds no die to the Lab Total: it is not an experiment
  const bonus = xr && !xr.noBenefit && !tainted ? xr.labBonus : 0;
  // No Benefit: the Lab Total without the die and risk; if that falls short, the project is abandoned (DE)
  if (xr?.noBenefit && !tainted && planProject(p, c, d, ctx, { subject, data, helpers, strict: true, ...astro }).problems.length) {
    p.seasons += 1;
    p.done = true;
    p.failed = true;
    return [...lines, `${head} the experiment brought no benefit, and without it the Lab Total falls short: the project is abandoned.`, ...recordRoutines(c, p.routines, year)];
  }
  let plan = bonus ? planProject(p, c, d, ctx, { subject, data, helpers, bonus, ...astro }) : base;
  // the vis is spent whatever comes of the season (an item's is lost on a failure, DE)
  const need = plan.vis;
  if (need && need.pawns) {
    let paid = payVis(c, cov, p, need);
    if (paid === null && plan !== base && base.vis) {
      // not enough vis for the higher Lab Total: work at the Lab Total without the experiment's die
      plan = base;
      paid = payVis(c, cov, p, base.vis!);
      if (paid !== null) lines.push('Not enough vis for the experiment’s higher Lab Total: worked at the Lab Total without it.');
    }
    if (paid === null) return [...lines, `${head} no progress: it needs ${need.pawns} pawn${need.pawns > 1 ? 's' : ''} of ${need.arts.map((a) => ART_NAMES[a]).join(' or ')} vis${p.visFrom === 'covenant' ? ' in the covenant stocks' : ' in your purse'}.`];
    if (paid) lines.push(paid);
    if (p.kind === 'instill' || p.kind === 'empower') p.visPaid = true;
  }
  p.seasons += 1;
  const routineLines = recordRoutines(c, p.routines, year);
  const it = itemOf(c, p);
  // a Complete Failure's 0 destroys an item or familiar; a Disaster's second zero destroys the creation, and on a
  // one-season project counts as a Complete Failure (DE)
  let destroyed = !!xr?.destroyed;
  if (Math.max(hz?.zeroes ?? 0, xr?.zeroes ?? 0) >= 2) {
    if (multiSeason(p, it, base)) destroyed = true;
    else if (enchantment) {
      const s = simpleDie(rng);
      lines.push(`Two zeroes on a one-season project count as a Complete Failure: simple die ${s.face}${s.face === 0 ? ', a 0' : ', no harm to it'}.`);
      if (s.face === 0) destroyed = true;
    }
  }
  if (destroyed) {
    const r = destroy(c, p, it);
    if (r.ended) {
      p.done = true;
      p.failed = true;
    }
    lines.push(`${head} ${r.text}`);
    return [...lines, ...routineLines];
  }
  if (hz?.wasted || xr?.wasted || hs?.botched || ph?.botched) {
    lines.push(`${head} the season is wasted${hs?.botched || ph?.botched ? ' working to faulty alignments of the heavens' : ''}.`);
    return [...lines, ...routineLines];
  }
  if (plan.problems.length) {
    // experimenting, the die did not carry it: the season is spent and its vis lost
    lines.push(`${head} falls short this season: ${plan.problems.join(' ')}`);
    return [...lines, ...routineLines];
  }
  const attune = () => {
    if (p.attunement && it && c.talismanUid === it.uid) {
      it.attunements.push({ ...p.attunement });
      lines.push(`Attunement added: ${p.attunement.label} (+${p.attunement.bonus}).`);
      p.attunement = undefined;
    }
  };
  const flaw = xr && !xr.noBenefit && xr.lines.some((l) => /Side effect|Modified effect|Special or story/.test(l)) ? ' (with what the experiment did to it: see the project’s record)' : '';
  switch (p.kind) {
    case 'invent': {
      p.progress = Math.min(plan.target, p.progress + plan.gain);
      if (p.progress >= plan.target) {
        // every spell of the season's work is learned, those invented alongside it too
        const group = [p, ...(p.alongside ?? []).map((u) => c.projects?.find((x) => x.uid === u)).filter((x): x is LabProject => !!x && !x.done)];
        for (const x of group) {
          x.done = true;
          x.progress = x.level!;
          const spell = x.spell ?? {
            id: `custom-${x.uid}`, name: x.name, technique: x.technique!, form: x.form!, level: x.level!, general: false, range: '', duration: '', target: '', ritual: x.level! > 50,
            requisites: x.requisites ?? [], text: '', design: null, base: null, source: { book: 'custom', line: 0 }, custom: true,
          };
          c.spells.push({ uid: uid(), spellId: x.spell?.id, spell: { ...spell, level: x.level! }, masteryXp: {}, masteryAbilities: [], source: 'play', ...(x.potency?.score ? { potency: { ...x.potency } } : {}) });
          if (x !== p) x.results = [...(x.results ?? []), `${[o.season, year].filter(Boolean).join(' ')}: invented alongside ${p.name}.`.trim()];
        }
        const how = group.every((x) => x.fromText) ? 'learned from the Laboratory Text' : 'invented';
        lines.push(group.length > 1 ? `${head} ${how}, with ${group.slice(1).map((x) => x.name).join(', ')} (levels ${group.map((x) => x.level).join(' + ')})${flaw}.` : `${head} ${how} (level ${p.level})${flaw}.`);
      } else lines.push(`${head} ${plan.summary}`);
      break;
    }
    case 'refine':
    case 'install':
    case 'repair':
      lines.push(...workLabImprovement(p, c, d, ctx, cov, data, plan, rng, { year, season: o.season }));
      break;
    case 'open': {
      if (it && plan.vis) {
        const opened = plan.opens ?? plan.vis.pawns;
        it.openedPawns += opened;
        it.creatorId = it.creatorId ?? c.id;
        // a Verditius crafts it from raw materials as it is opened, and may carve the runes (DE, Verditius Magic)
        if (it.creatorId === c.id && it.runes === undefined && c.virtues.some((v) => v.defId === 'verditius-magic')) it.runes = d.abilities.find((a) => a.abilityId === 'philosophiae')?.total ?? 0;
        lines.push(`${head} ${it.name} opened with ${plan.vis.pawns} pawn${plan.vis.pawns > 1 ? 's' : ''} of Vim${opened > plan.vis.pawns ? `, crafted by hand to hold ${opened}` : ''} (${it.openedPawns} in all).`);
        attune();
      }
      p.done = true;
      break;
    }
    case 'attune': {
      if (it) {
        c.talismanUid = it.uid;
        it.attuned = true;
        lines.push(`${head} ${it.name} is now your talisman.`);
        attune();
      }
      p.done = true;
      break;
    }
    case 'instill': {
      const e = it?.effects.find((x) => x.uid === p.effectUid);
      if (it?.kind === 'charged' && e) {
        const lt = plan.total?.total ?? 0;
        const periapt = !!p.periapt && astro.periapt !== false && lt >= e.modifiedLevel;
        const charges = periapt ? periaptCharges(lt) : chargedItemCharges(lt, e.modifiedLevel);
        it.charges = (it.charges ?? 0) + charges;
        e.pending = false;
        p.progress = plan.target;
        p.done = true;
        lines.push(`${head} ${charges} charge${charges > 1 ? 's' : ''} of ${e.name} in ${it.name}${flaw}.`);
        break;
      }
      p.progress = Math.min(plan.target, p.progress + plan.gain);
      if (p.progress >= plan.target && e) {
        e.pending = false;
        e.investedPawns = Math.ceil(e.modifiedLevel / 10);
        p.done = true;
        lines.push(`${head} ${e.name} now works in ${it!.name}${flaw}.`);
      } else lines.push(`${head} ${plan.summary}`);
      attune();
      break;
    }
    case 'tame': {
      // the points add up only over consecutive seasons; anything else in between loses them
      if (p.progress && p.logMark !== undefined && c.seasonLog.length !== p.logMark + 1) {
        lines.push(`${head} the earlier taming points are lost (other seasons came between).`);
        p.progress = 0;
      }
      p.logMark = c.seasonLog.length;
      p.progress = Math.min(plan.target, p.progress + plan.gain);
      if (p.progress >= plan.target) {
        p.done = true;
        lines.push(`${head} tamed. It is Loyal +0 to you, and your notes make a Lab Text of level ${plan.target} for taming creatures of ${ART_NAMES[p.form!]}.`);
      } else lines.push(`${head} ${plan.summary}`);
      break;
    }
    case 'fixConnection': {
      const to = p.connectionTo?.trim() || 'its subject';
      // kept with what they own: an Arcane Connection that lasts indefinitely, the best Penetration multiplier (×5)
      (c.possessions ??= []).push({ uid: uid(), name: `Arcane Connection to ${to} (fixed)`, kind: 'arcane connection', quality: 'standard', notes: 'Made permanent with a season of lab work and a pawn of Vim (DE, Fixing Arcane Connections): it lasts indefinitely, a Penetration multiplier of ×5.', from: `fixed by ${c.name || 'the magus'}` });
      lines.push(`${head} the Arcane Connection to ${to} is fixed: it lasts indefinitely (Penetration ×5), and is kept with what ${c.name || 'the magus'} owns.`);
      p.done = true;
      break;
    }
    case 'castingTool': {
      const sp = c.spells.find((x) => x.uid === p.spellUid);
      if (sp) {
        sp.castingTool = { bonus: p.tool?.bonus ?? 0, ...(p.tool?.fast ? { fast: true } : {}), ...(p.tool?.quiet ? { quiet: p.tool.quiet } : {}), ...(p.tool?.multiple ? { multiple: p.tool.multiple } : {}) };
        lines.push(`${head} the casting tool of ${sp.spell.name} is enchanted${castingToolText(sp.castingTool)}.`);
      }
      p.done = true;
      break;
    }
    case 'extract': {
      if (p.alchemy?.automatic) {
        p.seasons -= 1; // digestSeason counts it
        lines.push(...digestSeason(c, cov, p, plan));
        break;
      }
      const to = cov && p.visFrom === 'covenant' ? cov.visStocks : purseOf(c).vis;
      const form = p.alchemy?.form;
      addVis(to, form ?? 'Vi', plan.gain);
      lines.push(`${head} ${plan.gain} pawn${plan.gain === 1 ? '' : 's'} of ${form ? ART_NAMES[form] : 'Vim'} vis${cov && p.visFrom === 'covenant' ? ' for the covenant' : ''}.`);
      break;
    }
    case 'elixir': {
      const lr = c.longevity!;
      const ing = p.ingredient!;
      const mt = d.abilities.find((x) => x.abilityId === d.theoryAbility)?.total ?? 0;
      const pts = ingredientPoints(ing.bonus, !!ing.own, mt);
      const points = (lr.elixir?.points ?? 0) + pts;
      lr.elixir = { points, level: elixirLevel(points, mt), ingredients: [...(lr.elixir?.ingredients ?? []), { name: ing.name.trim(), points: pts }] };
      p.done = true;
      lines.push(`${head} ${ing.name.trim()} joins the Lesser Elixir (${pts} Elixir Point${pts === 1 ? '' : 's'}, ${points} in all): Elixir Level ${lr.elixir.level}, so −${lr.bonus + lr.elixir.level} on your aging rolls${flaw}.`);
      break;
    }
    case 'longevity': {
      const who = subject ?? c;
      const total = plan.total?.total ?? 0;
      const extraVis = Math.max(0, p.extraVis ?? 0);
      const mundane = who !== c && isMundane(who, data);
      // a magus's own Lesser Elixir goes on with the new ritual: its ingredients are the magus's formula (The Mysteries)
      const elixir = who === c ? (c.longevity?.elixir ?? c.longevityLapsed?.elixir) : undefined;
      who.longevity = { labTotal: total + extraVis, bonus: longevityBonus(total, extraVis, mundane), extraVis, createdYear: year, createdBy: c.name, forMundane: mundane || undefined, elixir };
      p.done = true;
      lines.push(`${head} ${who === c ? 'your' : `${who.name || 'the subject'}'s`} Longevity Ritual gives −${longevityModifier(who.longevity)} on aging rolls${who.longevity.elixir ? ` with the Lesser Elixir` : ''}${flaw}.`);
      break;
    }
    case 'bind':
    case 'strengthen': {
      const f = c.familiar!;
      const total = plan.total?.total ?? 0;
      const cords = p.cords ?? { golden: f.golden, silver: f.silver, bronze: f.bronze };
      f.bindingLabTotal = Math.max(f.bindingLabTotal, total);
      f.pawnsSpent += plan.vis?.pawns ?? 0;
      f.golden = cords.golden;
      f.silver = cords.silver;
      f.bronze = cords.bronze;
      p.done = true;
      lines.push(`${head} ${p.kind === 'bind' ? `${f.name || 'the familiar'} is bound` : 'the bond is stronger'} (Lab Total ${total}): golden ${f.golden}, silver ${f.silver}, bronze ${f.bronze}${flaw}.`);
      break;
    }
    case 'empower': {
      const f = c.familiar!;
      const e = f.powers.find((x) => x.uid === p.effectUid);
      p.progress = Math.min(plan.target, p.progress + plan.gain);
      if (p.progress >= plan.target && e) {
        e.pending = false;
        p.done = true;
        lines.push(`${head} ${e.name} now works through the bond${flaw}.`);
      } else lines.push(`${head} ${plan.summary}`);
      break;
    }
    default:
      lines.push(`${head} a season's work.`);
  }
  return [...lines, ...routineLines];
}

/** A Complete Failure's 0, or a Disaster's second zero: the creation is destroyed (DE). Says whether the project ends. */
function destroy(c: Character, p: LabProject, it: EnchantedItem | undefined): { text: string; ended: boolean } {
  switch (p.kind) {
    case 'instill':
    case 'open':
      if (it) c.items = c.items.filter((x) => x.uid !== it.uid);
      if (it && c.talismanUid === it.uid) c.talismanUid = undefined;
      return { text: `${it?.name ?? 'the item'} is destroyed.`, ended: true };
    case 'empower': {
      const f = c.familiar;
      if (f) f.powers = f.powers.filter((x) => x.uid !== p.effectUid);
      return { text: 'the power is lost, and the bond shaken: the storyguide says what more.', ended: true };
    }
    case 'bind':
    case 'strengthen':
      return { text: `${c.familiar?.name || 'the familiar'} is destroyed: the storyguide says how, and whether the bond survives.`, ended: true };
    case 'invent':
    case 'tame':
      // the research so far is lost; it may be begun again
      p.progress = 0;
      return { text: 'everything gathered so far is destroyed: the points start again from nothing.', ended: false };
    default:
      return { text: 'the work is destroyed.', ended: true };
  }
}

/** Vis to perform a lapsed ritual again: a pawn per 5 years of the subject's age now, and the same extra vis as before (DE). */
export function renewLongevityCost(c: Character): number {
  return c.longevityLapsed ? longevityVisCost(c.age, c.longevityLapsed.extraVis) : 0;
}

/**
 * A magus performs their lapsed ritual again from its Laboratory Text: no season, the vis of their
 * age now, and no more vis of Creo, Corpus or Vim than their score in that Art (as for a spell). Takes
 * the vis from these stocks; returns what was spent, or null if the stocks or the Arts fall short.
 */
export function renewLongevity(c: Character, d: DerivedCharacter, from: VisStock[]): string | null {
  const old = c.longevityLapsed;
  const need = renewLongevityCost(c);
  if (!old) return null;
  // the most plentiful first, as from any purse, each held to the Art's score
  const arts = (['Cr', 'Co', 'Vi'] as const).map((a) => ({ a, have: visAvailable(from, [a]), n: Math.min(d.arts[a].score, visAvailable(from, [a])) })).sort((x, y) => y.have - x.have);
  if (arts.reduce((t, x) => t + x.n, 0) < need) return null;
  const taken: VisStock[] = [];
  let left = need;
  for (const { a, n } of arts) {
    const k = Math.min(left, n);
    if (k) taken.push(...takeVis(from, [a], k).taken);
    left -= k;
  }
  const { lapsedYear: _, ...ritual } = old;
  c.longevity = ritual;
  c.longevityLapsed = undefined;
  return `Longevity Ritual performed again: −${ritual.bonus} on aging rolls, for ${visText(taken)} vis.`;
}

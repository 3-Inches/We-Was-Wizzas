// Covenant creation and management (DE Chapter 6; Covenants).

import { auraOf } from './aura';
import type { Art, GameData } from '../data';
import { ARTS, ART_NAMES } from '../data/constants';
import type { BudgetKind, Character, Covenant, EnchantedItem, LibraryBook, Specialist, VisSource } from './types';
import {
  CATEGORY_LIMIT, abilityCapAtAge, canBeUnknown, computeIncome, computePools, poolMechanic, poolPays, countOf, craftOf, craftsFor, craftsmanSaving, findCraft, mechanicOf, miracleMultiplierOf,
  receivedAfterTithe, specChar, specHighest, specialistCost, type BPPool, type CostCategory, type CovResource, type CraftDef, type IncomeLine, type IncomeResult,
} from './covenantRules';
import { deriveLab, type DerivedLab } from './lab';
import {
  CRAFT_GUILD_RANKS, YEARLY_BY_ID, craftMagicFigures, guildAbilities, guildDemands, guildRanksApply, guildShortfalls, officerLoyalty, onStrike, soldierBoonsWithoutGroups,
  soldierTotals, suggestedGuildRank, yearlyEventPounds, newSoldierGroup, soldierKindOf, type SoldierTotals,
} from './covenfolk';
import { abilityScoreFromXp } from './xp';
import { CRAFT_TRAITS, TRAIT_NAMES, characterWorkMod, craftTraitsLine, rollCraftTraits, workingCraft } from './craftTraits';
import { boonLoyalty, covenantReputations, hookBoonPoints, inhumanUpkeep, isEdifice } from './covenantBoons';
import { uid as newUid } from '../util/id';

export const POWER_LEVELS = [
  { level: 'Low', min: 0, max: 300, maxItemLevel: 25, minAge: 0 },
  { level: 'Medium', min: 300, max: 1250, maxItemLevel: 40, minAge: 10 },
  { level: 'High', min: 1250, max: 2500, maxItemLevel: Infinity, minAge: 50 },
  { level: 'Legendary', min: 2500, max: Infinity, maxItemLevel: Infinity, minAge: 100 },
] as const;

export interface BPLine {
  category: string;
  label: string;
  /** Build Points charged to the covenant's own total (0 when a Boon or Hook pays) */
  cost: number;
  issue?: string;
  /** the resource bought (book, vis source, item, specialist or lab uid) */
  ref?: string;
  /** what it costs before any Boon or Hook pays for it */
  fullCost?: number;
  /** the Boon (Hidden Resources) whose Build Points pay for it */
  paidBy?: string;
  /** the Hook (a Flawed or Illusory Resource) that marks it: the covenant still pays for it */
  markedBy?: string;
}

/**
 * Build Points for a vis source: 5 a pawn a year. A pawn of dedicated vis (RoP: Magic) works as two
 * pawns, but only for its own Technique + Form, so the troupe prices it at 7.5 (rounded up).
 */
export const visSourceCost = (s: VisSource) => (s.inPlay ? 0 : Math.ceil((s.dedicated ? 7.5 : 5) * s.pawnsPerYear));
/** Dedicated vis is worth half again as much as plain vis, in Build Points and in trade. */
export const DEDICATED_WEIGHT = 1.5;
/** How a vis stock or source is named: an Art, or a dedicated Technique + Form. */
export const visLabel = (v: { art: Art; pair?: Art; realm?: string }) => `${v.pair ? `dedicated ${TECHNIQUE_IDS.has(v.art) ? v.art + v.pair : v.pair + v.art}` : v.art}${v.realm ? ` (${v.realm})` : ''}`;
const TECHNIQUE_IDS = new Set<string>(['Cr', 'In', 'Mu', 'Pe', 'Re']);

/** Build Point lines that are not one thing on a list, so a Hidden, Flawed or Illusory Resource can still take them. */
export const VIS_STOCKS = 'vis-stocks';
export const STARTING_RESERVE = 'starting-reserve';
export const SPARE_LABS = 'spare-labs';

export const BUDGET_KINDS: { id: BudgetKind; label: string; category: string }[] = [
  { id: 'specialist', label: 'Specialists and craftsmen', category: 'Specialists' },
  { id: 'book', label: 'Library', category: 'Library' },
  { id: 'vis', label: 'Vis sources and stocks', category: 'Vis' },
  { id: 'item', label: 'Enchanted items', category: 'Enchanted items' },
  { id: 'lab', label: 'Laboratories', category: 'Laboratories' },
  { id: 'money', label: 'Money', category: 'Money' },
];

/** The kind of resource each Build Point line buys. */
const LINE_KIND: Record<string, CovResource['kind']> = { Library: 'book', Vis: 'vis', 'Enchanted items': 'item', Specialists: 'specialist', Laboratories: 'lab', Money: 'money' };

export interface BudgetLeft {
  kind: BudgetKind;
  /** the covenant's own Build Points this kind may still take: its budget left, and never more than the covenant has left */
  own: number;
  /** spent on it from the covenant's own Build Points */
  spent: number;
  budget?: number;
  /** Hidden Resources set aside for it, and what each has left to pay for */
  pools: { hbUid: string; name: string; left: number }[];
  /** Flawed and Illusory Resources set aside for it, and what each has still to mark (they add no Build Points) */
  marks: { hbUid: string; name: string; left: number }[];
}

/** What Quick build may still spend on a kind of purchase: earmarked Hidden Resources first, then the covenant's own budget. */
export function budgetLeft(cov: Covenant, dc: DerivedCovenant, kind: BudgetKind): BudgetLeft {
  const category = BUDGET_KINDS.find((k) => k.id === kind)!.category;
  const spent = dc.bpLines.filter((l) => l.category === category && l.cost > 0).reduce((t, l) => t + l.cost, 0);
  const overall = Math.max(0, cov.buildPoints - dc.bpSpent);
  const budget = cov.budget?.[kind];
  const own = budget === undefined ? overall : Math.max(0, Math.min(overall, budget - spent));
  // a Flawed Resource whose story has come and gone takes nothing more
  const set = dc.pools.filter((p) => p.hb.earmark?.includes(kind) && !(p.mechanic === 'flawed-resource' && p.hb.outcome && p.hb.outcome !== 'pending'));
  const left = (p: BPPool) => ({ hbUid: p.hb.uid, name: p.hb.name, left: Math.max(0, p.capacity - p.spent) });
  return { kind, own, spent, budget, pools: set.filter((p) => p.pays).map(left), marks: set.filter((p) => !p.pays).map(left) };
}

/** Resources a Boon pays for (Hidden Resources), so they cost the covenant's own Build Points nothing. */
export const paidFromPools = (cov: Covenant) => new Set(cov.hooksBoons.flatMap((h) => { const m = poolMechanic(h); return m && poolPays(m) ? (h.resources ?? []) : []; }));

/**
 * Flawed and Illusory Resources set aside for kinds of resource: mark the covenant's resources of those
 * kinds not yet in a pool, dearest first, until each marks its 250 Build Points (the last may take it a
 * little past, never by a whole resource it could do without). They add no Build Points: the covenant
 * still pays for what they mark. What was marked, for the fill-out's log.
 */
export function markResources(cov: Covenant, data: GameData, members: Character[]): string[] {
  const log: string[] = [];
  for (const hb of cov.hooksBoons) {
    if (!hb.earmark?.length || (hb.outcome && hb.outcome !== 'pending')) continue;
    const dc = deriveCovenant(cov, data, members);
    const pool = dc.pools.find((p) => p.hb.uid === hb.uid);
    if (!pool || pool.pays || pool.spent >= pool.capacity) continue;
    const taken = new Set(dc.pools.flatMap((p) => p.resources.map((r) => r.uid)));
    const kinds = new Set<string>(hb.earmark);
    const free = dc.bpLines
      .filter((l) => l.ref && l.cost > 0 && !taken.has(l.ref) && kinds.has(LINE_KIND[l.category]))
      .sort((a, b) => b.cost - a.cost);
    let spent = pool.spent;
    const add: BPLine[] = [];
    for (const l of free) if (spent + l.cost <= pool.capacity) (add.push(l), (spent += l.cost));
    if (spent < pool.capacity) {
      const cross = free.filter((l) => !add.includes(l)).sort((a, b) => a.cost - b.cost).find((l) => spent + l.cost >= pool.capacity);
      if (cross) (add.push(cross), (spent += cross.cost));
    }
    // none it could do without
    for (const l of [...add].sort((a, b) => a.cost - b.cost)) if (spent - l.cost >= pool.capacity) (add.splice(add.indexOf(l), 1), (spent -= l.cost));
    if (!add.length) continue;
    const refs = new Set(dc.bpLines.map((l) => l.ref));
    hb.resources = [...(hb.resources ?? []).filter((u) => refs.has(u)), ...add.map((l) => l.ref!)];
    const what = pool.mechanic === 'illusory-resources' ? 'are not really there' : 'will likely be lost in a story';
    log.push(`${hb.name}${hb.note ? ` (${hb.note})` : ''} marks ${spent} of the covenant's own Build Points of resources, which ${what}: ${add.map((l) => l.label).join(', ')}.`);
  }
  return log;
}

/**
 * Tie what Quick build bought to the Hidden Resources set aside for its kind, dearest first, while
 * each has room (so what is left for the covenant's own Build Points is the least); the rest is
 * paid from the covenant's own Build Points.
 */
export function payFromPools(cov: Covenant, data: GameData, members: Character[], kind: BudgetKind, uids: string[]): void {
  const dc = deriveCovenant(cov, data, members);
  const cost = new Map(dc.bpLines.filter((l) => l.ref).map((l) => [l.ref!, l.fullCost ?? l.cost]));
  const left = new Map(budgetLeft(cov, dc, kind).pools.map((p) => [p.hbUid, p.left]));
  for (const u of [...uids].sort((a, b) => (cost.get(b) ?? 0) - (cost.get(a) ?? 0))) {
    const c = cost.get(u) ?? 0;
    if (!c || dc.pools.some((p) => p.resources.some((r) => r.uid === u))) continue;
    const pool = [...left].find(([, room]) => room >= c);
    if (!pool) continue;
    const hb = cov.hooksBoons.find((h) => h.uid === pool[0])!;
    hb.resources = [...(hb.resources ?? []), u];
    left.set(pool[0], pool[1] - c);
  }
}

export function summaCost(b: LibraryBook): { cost: number; issue?: string } {
  if (b.kind === 'summa' && b.subjectType === 'art') {
    const limitQ = Math.min(22, 11 + (20 - b.level));
    let issue: string | undefined;
    if (b.level > 20) issue = 'Art summa level may not exceed 20 at creation.';
    else if (b.quality > limitQ) issue = `Art summa quality may not exceed ${limitQ} for level ${b.level}.`;
    return { cost: b.level + b.quality, issue };
  }
  if (b.kind === 'summa') {
    const limitQ = Math.min(22, 11 + 3 * (8 - b.level));
    let issue: string | undefined;
    if (b.level > 8) issue = 'Ability summa level may not exceed 8 at creation.';
    else if (b.quality > limitQ) issue = `Ability summa quality may not exceed ${limitQ} for level ${b.level}.`;
    return { cost: b.quality + 3 * b.level, issue };
  }
  if (b.kind === 'tractatus') {
    return { cost: b.quality, issue: b.quality > 11 ? 'Tractatus quality may not exceed 11 at creation.' : undefined };
  }
  if (b.kind === 'labText') return { cost: Math.ceil(b.level / 5) };
  if (b.kind === 'castingTablet') return { cost: Math.ceil(b.level / 5) * 2 };
  return { cost: 0 };
}

export interface DerivedCovenant {
  cov: Covenant;
  hookPoints: number;
  boonPoints: number;
  aura: number;
  hiddenResourcesBP: number;
  bpLines: BPLine[];
  /** the covenant's Reputations from Prestige and Infamous (Covenants ch.2) */
  reputations: ReturnType<typeof covenantReputations>;
  /** Hidden, Flawed and Illusory Resources */
  pools: BPPool[];
  /** resources that are illusory, or lost to a Flawed Resource story */
  unreal: Set<string>;
  bpSpent: number;
  bpAvailable: number;
  powerLevel: (typeof POWER_LEVELS)[number];
  labs: DerivedLab[];
  issues: string[];
  /** the same issues, with one-click fixes */
  issueList: CovIssue[];
  finances: FinanceResult;
  loyalty: LoyaltyResult;
  visIncome: Record<string, number>;
  members: Character[];
}

export interface CraftLine {
  craft: CraftDef;
  people: number;
  /** what they could save, before the limits */
  potential: number;
  applied: { category: CostCategory; pounds: number; limit: number }[];
  saved: number;
}

export interface FinanceResult {
  inhabitantPoints: number;
  servantsRequired: number;
  teamstersRequired: number;
  labPoints: number;
  expenditures: { label: string; pounds: number }[];
  savings: { label: string; pounds: number }[];
  /** each cost category before savings, with what one craft may save of it */
  categories: { category: CostCategory; total: number; perCraft: number; saved: number }[];
  crafts: CraftLine[];
  /** craftsmen whose craft is not one that saves money */
  noCraft: Specialist[];
  totalExpenditure: number;
  income: number;
  incomeLines: IncomeLine[];
  incomeIssues: IncomeResult['issues'];
  debt: number;
  balance: number;
  writersCount: number;
  laborerSaving: number;
  /** the people at the covenant (not points): what feasts are reckoned on */
  people: number;
  /** soldiers from the Residents Boons */
  soldiers: SoldierTotals;
  /** the yearly events and customs, each costed */
  yearly: { id: string; label: string; count: number; pounds: number }[];
  /** the covenfolk's guild is on strike: laborers and craftsmen save nothing */
  strike: boolean;
}

export interface LoyaltyResult {
  base: number;
  points: number;
  score: number;
  parts: { label: string; value: number }[];
}

function memberGiftMod(ch: Character, data: GameData): number {
  const ids = new Set(ch.virtues.map((v) => v.defId));
  if (ids.has('gentle-gift')) return 0;
  if (ids.has('blatant-gift-flaw')) return -105;
  if (ids.has('the-gift')) return -30;
  void data;
  return 0;
}

/** A fix for a covenant issue: change the covenant, or open the tab where it is decided. */
export type CovFix = { kind: 'apply'; label: string; apply: (c: Covenant) => void } | { kind: 'goto'; label: string; tab: string };
export interface CovIssue {
  message: string;
  fixes: CovFix[];
}

const LINE_TAB: Record<string, string> = { Library: 'library', Vis: 'library', 'Enchanted items': 'items', Specialists: 'folk', Laboratories: 'labs' };

/** A tenth a year on the money a covenant owes (borrowed, or bills left unpaid at a year's end). */
export function loanInterest(cov: Covenant): number {
  return Math.round((cov.finances.loans ?? []).reduce((t, l) => t + l.pounds, 0) / 10 * 10) / 10;
}

export function deriveCovenant(cov: Covenant, data: GameData, characters: Character[]): DerivedCovenant {
  const issueList: CovIssue[] = [];
  const issue = (message: string, ...fixes: CovFix[]) => issueList.push({ message, fixes });
  const removeHB = (uid: string, name: string): CovFix => ({ kind: 'apply', label: `Remove ${name}`, apply: (c) => void (c.hooksBoons = c.hooksBoons.filter((x) => x.uid !== uid)) });
  const members = characters.filter((c) => cov.memberIds.includes(c.id));
  // Hooks & boons
  let hookPoints = 0;
  let boonPoints = 0;
  let auraBoons = 0;
  for (const hb of cov.hooksBoons) {
    // a regio of another realm is an additional Minor Hook; a Major Immunity paired with a member's Flaw becomes a Major Hook
    const p = hookBoonPoints(hb, members);
    hookPoints += p.hook;
    boonPoints += p.boon;
    if (hb.kind === 'boon' && hb.size === 'Minor' && /^aura$/i.test(hb.name)) auraBoons++;
    if (hb.kind === 'boon') {
      const def = hb.defId ? data.hookBoonById.get(hb.defId) : undefined;
      if (def?.requires && !cov.hooksBoons.some((x) => x.name.toLowerCase().includes(def.requires!.toLowerCase()))) {
        const want = def.requires.toLowerCase();
        const hook = data.hooksBoons.find((h) => h.kind === 'hook' && h.name.toLowerCase() === want) ?? data.hooksBoons.find((h) => h.kind === 'hook' && h.name.toLowerCase().includes(want));
        issue(
          `${hb.name} requires the ${def.requires} Hook.`,
          ...(hook ? [{ kind: 'apply' as const, label: `Add the ${hook.name} Hook`, apply: (c: Covenant) => void c.hooksBoons.push({ uid: `${hb.uid}-req`, defId: hook.id, name: hook.name, kind: 'hook', size: hook.size === 'Major' ? 'Major' : 'Minor' }) }] : []),
          removeHB(hb.uid, hb.name),
        );
      }
    }
  }
  // a living covenant's Boons and Hooks are read from its book, and need not balance
  if (boonPoints > hookPoints && !cov.living) issue(`Boons cost ${boonPoints} points but Hooks only provide ${hookPoints}.`, { kind: 'goto', label: 'Add Hooks or drop Boons', tab: 'hooks' });
  if (auraBoons > 7) {
    issue('The Minor Aura Boon may be taken at most seven times (aura 10).', {
      kind: 'apply', label: `Drop ${auraBoons - 7} Aura Boon(s)`,
      apply: (c) => {
        let extra = auraBoons - 7;
        c.hooksBoons = [...c.hooksBoons].reverse().filter((h) => !(extra > 0 && h.kind === 'boon' && h.size === 'Minor' && /^aura$/i.test(h.name) && extra--)).reverse();
      },
    });
  }
  const hasHook = (n: RegExp) => cov.hooksBoons.some((h) => h.kind === 'hook' && n.test(h.name));
  const hasBoon = (n: RegExp) => cov.hooksBoons.some((h) => h.kind === 'boon' && n.test(h.name));
  if (hasBoon(/seclusion/i) && (hasHook(/road/i) || hasHook(/urban/i))) {
    const secl = cov.hooksBoons.find((h) => h.kind === 'boon' && /seclusion/i.test(h.name))!;
    const clash = cov.hooksBoons.filter((h) => h.kind === 'hook' && /road|urban/i.test(h.name));
    issue('Seclusion cannot be taken with the Road or Urban Hooks.', removeHB(secl.uid, secl.name), ...clash.map((h) => removeHB(h.uid, h.name)));
  }
  const aura = auraOf(cov).strength;

  // Build points
  const lines: BPLine[] = [];
  const pl = POWER_LEVELS.find((p) => p.level === cov.powerLevel) ?? POWER_LEVELS[1];
  const exceptional = new Map(cov.hooksBoons.filter((h) => mechanicOf(h) === 'exceptional-book').map((h) => [h.uid, h]));
  const edifices = new Map(cov.hooksBoons.filter(isEdifice).map((h) => [h.uid, h]));
  for (const b of cov.library) {
    if (b.kind === 'mundane') continue;
    const { cost, issue } = summaCost(b);
    // a book its Tribunal book gives an old covenant was written over the centuries: not held to the limits on books bought at founding
    let iss = b.fromBook ? undefined : issue;
    // a bundle of lab texts (subject "various") is checked by its largest text, not its total
    const bundle = b.kind === 'labText' && (b.collectionMax !== undefined || b.subject === 'various');
    const itemLevel = bundle ? b.collectionMax ?? 0 : b.level;
    if ((b.kind === 'labText' || b.kind === 'castingTablet') && itemLevel > pl.maxItemLevel) iss = `Level ${itemLevel} exceeds the ${pl.level} power level maximum of ${pl.maxItemLevel}.`;
    if (b.rolls) {
      lines.push({ category: 'Library', label: `${b.title} (${bookKindLabel(b)}) — the covenant's own records`, cost: 0, fullCost: 0 });
      continue;
    }
    if (b.inPlay) {
      lines.push({ category: 'Library', label: `${b.title} (${bookKindLabel(b)}) — made or bought in play`, cost: 0, fullCost: 0, ref: b.uid });
      continue;
    }
    if (b.boonUid && exceptional.has(b.boonUid)) {
      // Exceptional Book: no Build Points; (level + quality) = 35, quality at most 25, level at most 20
      const bad = b.kind !== 'summa' || b.subjectType !== 'art' ? 'it must be a summa on an Art' : b.level + b.quality !== 35 ? `level + quality must be 35 (is ${b.level + b.quality})` : b.quality > 25 ? 'quality may not exceed 25' : b.level > 20 ? 'level may not exceed 20' : undefined;
      lines.push({ category: 'Library', label: `${b.title} (${bookKindLabel(b)}) — Exceptional Book Boon`, cost: 0, fullCost: 0, ref: b.uid, issue: bad ? `Exceptional Book: ${bad}.` : undefined });
      continue;
    }
    // a Great Work is bought as a book of its level and quality, or as an Edifice (Covenants ch.2, Edifices; ch.7, Great Works)
    if (b.boonUid && edifices.has(b.boonUid)) {
      const bad = b.kind !== 'summa' && b.kind !== 'tractatus' ? 'a Great Work is made and used as a summa or tractatus' : undefined;
      lines.push({ category: 'Library', label: `${b.title} (${bookKindLabel(b)}) — a Great Work, the Edifice Boon`, cost: 0, fullCost: 0, ref: b.uid, issue: bad ? `${b.title}: ${bad}.` : iss });
      continue;
    }
    lines.push({ category: 'Library', label: `${b.title} (${bookKindLabel(b)})${b.make?.format === 'great-work' ? ' — a Great Work' : ''}${b.fromBook ? ` — from ${b.fromBook}` : ''}`, cost, ref: b.uid, issue: iss });
  }
  for (const s of cov.visSources) lines.push({ category: 'Vis', label: `${s.name} (${s.pawnsPerYear} ${visLabel({ art: s.art, pair: s.dedicated ? s.pair : undefined })}/year${s.inPlay ? ', found in play' : ''})`, cost: visSourceCost(s), ref: s.uid });
  // the stocks the covenant was founded with (a pawn of dedicated vis weighs half again as much); what play adds is free
  const stock = Math.ceil((cov.startingVisStocks ?? cov.visStocks).reduce((t, v) => t + v.pawns * (v.pair ? DEDICATED_WEIGHT : 1), 0));
  if (stock) lines.push({ category: 'Vis', label: `Vis stocks (${stock} pawns)`, cost: Math.ceil(stock / 5), ref: VIS_STOCKS });
  for (const it of cov.items) {
    const levels = it.effects.reduce((t, e) => t + e.modifiedLevel, 0);
    const over = it.effects.find((e) => e.modifiedLevel > pl.maxItemLevel);
    lines.push({ category: 'Enchanted items', label: it.name, cost: Math.ceil(levels / 5) * 2, ref: it.uid, issue: over ? `${over.name} (level ${over.modifiedLevel}) exceeds the power level maximum ${pl.maxItemLevel}.` : undefined });
  }
  for (const sp of cov.specialists) {
    // personal servants are servants, not bought (Grogs)
    if (sp.characterId || sp.free || sp.role === 'personal-servant') continue;
    const n = countOf(sp);
    lines.push({ category: 'Specialists', label: `${n > 1 ? `${n} × ` : ''}${sp.name || sp.role} (${sp.ability || craftOf(sp)?.name || '?'} ${specHighest(sp)})`, cost: specialistCost(sp), ref: sp.uid });
    const cap = abilityCapAtAge(sp.age ?? 46);
    const who = sp.name || `Unnamed ${craftOf(sp)?.name.toLowerCase() ?? sp.role.replace('-', ' ')}`;
    const atAge = sp.age ? `age ${sp.age}` : 'any age';
    const top = specHighest(sp);
    const capAll = (c: Covenant) => {
      const x = c.specialists.find((y) => y.uid === sp.uid)!;
      x.score = Math.min(x.score, cap);
      for (const a of x.abilities ?? []) a.score = Math.min(a.score, cap);
    };
    // scores that have risen in play since the covenant bought them are no longer held to the starting limit
    const inPlay = sp.boughtFor !== undefined;
    if (!inPlay && top > cap) issue(`${who}: a score of ${top} is above the starting limit (${cap} at ${atAge}, DE p.48).`, { kind: 'apply', label: `Set it to ${cap}`, apply: capAll }, { kind: 'apply', label: 'Recruited in play: no Build Points or limit', apply: (c) => void (c.specialists.find((x) => x.uid === sp.uid)!.free = true) });
    if (sp.role === 'teacher' || sp.role === 'drill-sergeant') {
      if (!inPlay && (sp.teaching ?? 0) > cap) issue(`${who}: Teaching ${sp.teaching} is above the starting limit (${cap} at ${atAge}).`, { kind: 'apply', label: `Set Teaching to ${cap}`, apply: (c) => void (c.specialists.find((x) => x.uid === sp.uid)!.teaching = cap) });
      const boughtCom = specChar(sp, 'Com') - (sp.magicGain?.Com ?? 0);
      const setCom = (c: Covenant) => {
        const x = c.specialists.find((y) => y.uid === sp.uid)!;
        if (x.chars) x.chars.Com = 3 + (x.magicGain?.Com ?? 0);
        else x.com = 3;
      };
      if (boughtCom > 3) issue(`${who}: Communication ${boughtCom} is above +3 (a starting Characteristic is −3 to +3; +4 or +5 needs Great Communication).`, { kind: 'apply', label: 'Set Communication to +3', apply: setCom });
      if (ARTS_SET.has(sp.ability)) issue(`${who}: teachers can't have The Gift, so can't teach the Hermetic Arts (DE p.180).`);
    }
  }
  covenfolkIssues(cov, issue);
  if (cov.finances.startingReserve) lines.push({ category: 'Money', label: `Starting reserve (${cov.finances.startingReserve} £)`, cost: Math.ceil(cov.finances.startingReserve / 10), ref: STARTING_RESERVE });
  const labs = cov.labs.map((l) => deriveLab(l, data));
  const magiCount = members.filter((m) => m.type === 'magus').length;
  const labsForMagi = new Set(cov.labs.map((l) => l.ownerId).filter(Boolean));
  for (const l of labs) lines.push({ category: 'Laboratories', label: `${l.lab.name} (Size ${l.lab.size})`, cost: l.buildPoints, ref: l.lab.uid });
  if (cov.spareLabs) lines.push({ category: 'Laboratories', label: `${cov.spareLabs} spare lab(s)`, cost: 50 * cov.spareLabs, ref: SPARE_LABS });
  // DE Laboratory chapter (lab Build Points): each magus who completely lacks a lab frees 50 Build Points.
  const lacking = members.filter((m) => m.type === 'magus' && !labsForMagi.has(m.id)).length;
  if (lacking && cov.labs.length) lines.push({ category: 'Laboratories', label: `${lacking} magus/magi without a lab`, cost: -50 * lacking });

  // Hidden Resources pay for the resources tied to them; Flawed and Illusory Resources mark them
  const resources: CovResource[] = lines.filter((l) => l.ref && l.cost > 0).map((l) => ({ uid: l.ref!, kind: LINE_KIND[l.category], label: l.label, cost: l.cost }));
  const pools = computePools(cov, resources);
  const firstHidden = pools.find((p) => p.mechanic === 'hidden-resources');
  for (const b of cov.library) {
    if (!b.hidden || pools.some((p) => p.resources.some((r) => r.uid === b.uid))) continue;
    const r = resources.find((x) => x.uid === b.uid);
    if (r && firstHidden) (firstHidden.resources.push(r), (firstHidden.spent += r.cost));
    else if (r) issue(`${b.title} is marked hidden, but the covenant has no Hidden Resources Boon to pay for it.`, { kind: 'goto', label: 'Open Hooks & Boons', tab: 'hooks' });
  }
  const unreal = new Set<string>();
  for (const p of pools) {
    for (const r of p.resources) {
      const line = lines.find((l) => l.ref === r.uid);
      if (line && p.pays) ((line.fullCost = line.cost), (line.cost = 0), (line.paidBy = p.hb.uid));
      else if (line) line.markedBy = p.hb.uid;
      if (p.mechanic === 'illusory-resources') unreal.add(r.uid);
    }
    for (const r of p.lost) unreal.add(r.uid);
    const name = `${p.hb.name}${p.hb.note ? ` (${p.hb.note})` : ''}`;
    const goHooks = { kind: 'goto' as const, label: 'Open Hooks & Boons', tab: 'hooks' };
    if (p.pays && p.spent > p.capacity) issue(`${name} pays for ${p.spent} Build Points of resources but holds ${p.capacity}.`, goHooks);
    // a Flawed or Illusory Resource marks 250 of the covenant's own Build Points of resources: no fewer,
    // and none it could do without (a Flawed Resource's story, once told, has taken what it took)
    const told = p.mechanic === 'flawed-resource' && !!p.hb.outcome && p.hb.outcome !== 'pending';
    if (!p.pays && !told && !cov.living) {
      const what = p.mechanic === 'illusory-resources' ? 'not really there' : 'likely to be lost';
      const least = Math.min(...p.resources.map((r) => r.cost));
      if (p.spent < p.capacity)
        issue(`${name} marks ${p.spent} of the ${p.capacity} Build Points of the covenant's own resources it needs as ${what}. It adds no Build Points: choose what it marks.`, goHooks);
      else if (p.spent - least >= p.capacity) issue(`${name} marks ${p.spent} Build Points of resources: it needs ${p.capacity}, so one could come off.`, goHooks);
    }
    if (p.mechanic === 'flawed-resource' && p.hb.outcome === 'saved') {
      const kept = p.resources.filter((r) => !p.lost.includes(r)).reduce((t, r) => t + r.cost, 0);
      if (kept > p.spent / 2) issue(`${name}: a successful story saves at most half (${Math.floor(p.spent / 2)} BP); ${kept} BP are kept.`, { kind: 'goto', label: 'Open Hooks & Boons', tab: 'hooks' });
    }
  }
  for (const hb of cov.hooksBoons) {
    const def = hb.defId ? data.hookBoonById.get(hb.defId) : undefined;
    if (hb.unknown && !canBeUnknown(def)) issue(`${hb.name} cannot be Unknown: only Hooks whose text says so can be.`, { kind: 'apply', label: 'Make it known', apply: (c) => void (c.hooksBoons.find((x) => x.uid === hb.uid)!.unknown = false) });
  }

  const bpSpent = lines.reduce((t, l) => t + l.cost, 0);
  for (const l of lines) if (l.issue) issue(`${l.label}: ${l.issue}`, { kind: 'goto', label: `Open ${l.category}`, tab: LINE_TAB[l.category] ?? 'overview' });
  // a living covenant is bought with Build Points like any other; one built before it was (none) is left alone
  const unbought = !!cov.living && !cov.buildPoints;
  if (bpSpent > cov.buildPoints && !unbought) {
    const fits = POWER_LEVELS.find((p) => bpSpent >= p.min && bpSpent <= p.max);
    const marked = pools.some((p) => !p.pays && p.resources.length);
    issue(
      `Spent ${bpSpent} Build Points of ${cov.buildPoints}.${marked ? ' Flawed and Illusory Resources mark resources the covenant paid for; they add no Build Points of their own.' : ''}`,
      ...(bpSpent <= pl.max || cov.keepPowerLevel ? [{ kind: 'apply' as const, label: `Raise Build Points to ${bpSpent}`, apply: (c: Covenant) => void (c.buildPoints = bpSpent) }] : []),
      ...(bpSpent > pl.max && fits && !cov.keepPowerLevel ? [{ kind: 'apply' as const, label: `Make it a ${fits.level} covenant with ${bpSpent} Build Points`, apply: (c: Covenant) => void ((c.buildPoints = bpSpent), (c.powerLevel = fits.level)) }] : []),
      ...(bpSpent > pl.max && !cov.keepPowerLevel ? [{ kind: 'apply' as const, label: `Raise Build Points to ${bpSpent}, keeping the ${pl.level} limits`, apply: (c: Covenant) => void ((c.buildPoints = bpSpent), (c.keepPowerLevel = true)) }] : []),
      { kind: 'goto', label: 'Review what is bought', tab: 'overview' },
    );
  }
  // the power level sets the limits (the highest lab text and device effect); a troupe may keep them with Build
  // Points outside its range, for what is lent, given or held in trust
  if ((cov.buildPoints < pl.min || cov.buildPoints > pl.max) && !unbought && !cov.keepPowerLevel) {
    const fits = POWER_LEVELS.find((p) => cov.buildPoints >= p.min && cov.buildPoints <= p.max);
    issue(
      `${cov.buildPoints} Build Points is outside the ${pl.level} power range (${pl.min}–${pl.max === Infinity ? '∞' : pl.max}).`,
      ...(fits ? [{ kind: 'apply' as const, label: `Call it a ${fits.level} covenant`, apply: (c: Covenant) => void (c.powerLevel = fits.level) }] : []),
      { kind: 'apply', label: `Keep the ${pl.level} limits (level ${pl.maxItemLevel === Infinity ? 'any' : pl.maxItemLevel}) with ${cov.buildPoints} Build Points`, apply: (c) => void (c.keepPowerLevel = true) },
      { kind: 'apply', label: `Set Build Points to ${cov.buildPoints < pl.min ? pl.min : pl.max}`, apply: (c) => void (c.buildPoints = cov.buildPoints < pl.min ? pl.min : (pl.max as number)) },
    );
  }

  // Vis income: what each source gives after any tithe and Tithing Miracle, rounded up
  const visIncome: Record<string, number> = {};
  const mult = miracleMultiplierOf(cov);
  const miracles = cov.hooksBoons.some((h) => mechanicOf(h) === 'tithing-miracles');
  for (const s of cov.visSources) {
    if (unreal.has(s.uid)) continue;
    const got = receivedAfterTithe(s.pawnsPerYear, !!s.tithed, !!s.miracle && miracles, mult).received;
    const key = s.dedicated && s.pair ? visLabel({ art: s.art, pair: s.pair }) : s.art;
    visIncome[key] = (visIncome[key] ?? 0) + got;
  }

  for (const s of cov.visSources)
    if (s.dedicated && !s.pair) issue(`${s.name}: dedicated vis holds a Technique and a Form; choose the other Art (RoP: Magic, Dedicated Vis).`, { kind: 'goto', label: 'Open Library & Vis', tab: 'library' });
  const finances = computeFinances(cov, members, labs, magiCount, unreal);
  // a living covenant's income is set at building so that its accounts hold, not from the sources its Boons and Hooks allow
  if (!cov.living) for (const i of finances.incomeIssues) issue(i.message, ...(i.fix ? [{ kind: 'apply' as const, label: i.fixLabel ?? 'Fix', apply: i.fix }] : []), { kind: 'goto', label: 'Open Covenfolk & finances', tab: 'folk' });
  const issues = issueList.map((i) => i.message);
  const loyalty = computeLoyalty(cov, members, data);
  return {
    cov, hookPoints, boonPoints, aura, reputations: covenantReputations(cov), hiddenResourcesBP: pools.filter((p) => p.mechanic === 'hidden-resources').reduce((t, p) => t + p.spent, 0), bpLines: lines, pools, unreal, bpSpent,
    bpAvailable: cov.buildPoints, powerLevel: pl, labs, issues, issueList, finances, loyalty, visIncome, members,
  };
}

const ARTS_SET = new Set<string>([...ARTS, ...Object.values(ART_NAMES)]);

/** Give a craftsman the Abilities their guild rank needs, at no less than they have. */
export function addGuildAbilities(x: Specialist): void {
  if (!x.guildRank) return;
  x.abilities = x.abilities?.length ? x.abilities : [{ id: 'craft-type', param: craftOf(x)?.name, score: x.score }];
  for (const need of guildAbilities(x.guildRank, x.score)) {
    const have = x.abilities.find((a) => a.id === need.id);
    if (!have) x.abilities.push({ ...need });
    else if (have.score < need.score) have.score = need.score;
  }
}

type IssueFn = (message: string, ...fixes: CovFix[]) => void;

/** The covenfolk's guild and its demands, craftsmen's guild ranks, and soldier Boons with no soldiers yet. */
function covenfolkIssues(cov: Covenant, issue: IssueFn): void {
  const demands = guildDemands(cov);
  const folk: CovFix = { kind: 'goto', label: 'Open Covenfolk & finances', tab: 'folk' };
  if (demands.length)
    issue(
      `The covenfolk's guild (Guild Hook): ${demands.join('; ')}. Left unmet, it may call a strike.`,
      ...(cov.finances.wages === 'none' || cov.finances.wages === 'miserly' ? [{ kind: 'apply' as const, label: 'Pay standard wages', apply: (c: Covenant) => void (c.finances.wages = 'standard') }] : []),
      ...(!cov.finances.pension ? [{ kind: 'apply' as const, label: 'Pay a pension', apply: (c: Covenant) => void (c.finances.pension = true) }] : []),
      folk,
    );
  if (guildRanksApply(cov, false) === 'enforced') {
    for (const sp of cov.specialists.filter((x) => x.role === 'craftsman' && !x.characterId)) {
      const who = sp.name || craftOf(sp)?.name || 'A craftsman';
      const set = (fn: (x: Specialist) => void) => (c: Covenant) => void fn(c.specialists.find((y) => y.uid === sp.uid)!);
      if (!sp.guildRank) {
        const r = suggestedGuildRank(sp.age, sp.score);
        issue(`${who}: the covenfolk's guild (Guild Hook) gives every craftsman a rank (City & Guild ch.3).`, { kind: 'apply', label: `Make them a ${CRAFT_GUILD_RANKS[r].label.toLowerCase()}`, apply: set((x) => void ((x.guildRank = r), addGuildAbilities(x))) }, folk);
        continue;
      }
      const short = guildShortfalls(sp);
      if (short.length) issue(`${who}: a guild ${CRAFT_GUILD_RANKS[sp.guildRank].label.toLowerCase()} needs ${short.join(', ')} (City & Guild ch.3).`, { kind: 'apply', label: 'Add what the rank needs', apply: set(addGuildAbilities) }, folk);
    }
  }
  for (const hb of soldierBoonsWithoutGroups(cov)) {
    const kind = soldierKindOf(hb.name)!;
    issue(`${hb.name}: say how many soldiers it brings, so their pay, horses and kit are counted (Covenants ch.5).`, { kind: 'apply', label: 'Add ten of them', apply: (c) => void (c.finances.soldiers ??= []).push(newSoldierGroup(kind.id, 10, hb.uid)) }, folk);
  }
}

function bookKindLabel(b: LibraryBook): string {
  if (b.kind === 'summa') return `Summa ${b.subject} L${b.level} Q${b.quality}`;
  if (b.kind === 'tractatus') return `Tractatus ${b.subject} Q${b.quality}`;
  if (b.kind === 'labText') return `Lab Text L${b.level}`;
  if (b.kind === 'castingTablet') return `Casting Tablet L${b.level}`;
  return b.kind;
}

export function computeFinances(cov: Covenant, members: Character[], labs: DerivedLab[], magiCount: number, unreal: Set<string> = new Set()): FinanceResult {
  const summerAutumn = cov.season === 'Summer' || cov.season === 'Autumn';
  const pts = summerAutumn ? { magus: 10, companion: 5, specialist: 3, other: 2 } : { magus: 5, companion: 3, specialist: 2, other: 1 };
  const f = cov.covenfolk;
  // members of independent means, or who work for an income source, are not counted (Covenants ch.5)
  const own = new Set(cov.finances.ownUpkeep ?? []);
  const counted = members.filter((m) => !own.has(m.id));
  const ownMagi = members.filter((m) => m.type === 'magus' && own.has(m.id)).length;
  const magi = Math.max(0, Math.max(magiCount, members.filter((m) => m.type === 'magus').length) - ownMagi);
  const companions = counted.filter((m) => m.type === 'companion' || m.type === 'mythic').length + f.companions;
  // a custos is a favored grog, reckoned as a specialist (Grogs)
  const custodes = counted.filter((m) => m.type === 'grog' && m.virtues.some((v) => v.defId === 'custos')).length;
  const grogPCs = counted.filter((m) => m.type === 'grog').length - custodes;
  // magi giving up their privileges: impoverished at a companion's points, living as covenfolk at a specialist's (and companions too)
  const living = cov.finances.magiLiving;
  const magusPts = living === 'impoverished' ? pts.companion : living === 'pauper' ? pts.specialist : pts.magus;
  const companionPts = living === 'pauper' ? pts.specialist : pts.companion;
  // specialists and craftsmen listed by name (an illusory one is not really there; agents live away)
  const listed = cov.specialists.filter((s) => !s.characterId && !s.hired && !unreal.has(s.uid));
  const present = listed.filter((s) => s.role !== 'agent');
  const listedPeople = present.reduce((t, s) => t + countOf(s), 0);
  const soldiers = soldierTotals(cov);
  const base =
    magi * magusPts + companions * companionPts + (f.specialists + f.craftsmen + listedPeople + custodes) * pts.specialist + (f.grogs + grogPCs + soldiers.inhabitants) * pts.other + f.dependents * pts.other + f.horses + soldiers.horses;
  // Covenants ch.5: 2 servants per 10 points (rounded up); 1 teamster per 10 points after servants, less twice the laborers
  // enchanted devices doing the covenant's work, the covenant's own and its members' (Covenants, Cost Saving)
  const working = [...cov.items, ...members.flatMap((m) => m.items)].filter((it) => it.serves);
  const servingAs = (as: 'servants' | 'pounds') => working.filter((it) => it.serves === as).reduce((t, it) => t + itemMagnitudes(it), 0);
  const servantItems = servingAs('servants');
  const servantsRequired = Math.max(0, 2 * Math.ceil(base / 10) - servantItems);
  const withServants = base + Math.max(f.servants, servantsRequired) * pts.other;
  const teamsterBase = withServants - 2 * f.laborers;
  const teamstersRequired = Math.max(0, Math.ceil(teamsterBase / 10));
  const inhabitantPoints = withServants + Math.max(f.teamsters, teamstersRequired) * pts.other + f.laborers * pts.other;
  const labPoints = labs.reduce((t, l) => t + l.upkeepPoints * (l.lab.use === 'light' ? 0.5 : l.lab.use === 'heavy' ? 1.5 : 1), 0) + cov.spareLabs * 10;
  const minorBuildingBoons = cov.hooksBoons.filter((h) => h.kind === 'boon' && h.size === 'Minor' && /edifice|keep|important building|tower|walls|fortress/i.test(h.name)).length;
  const majorBuildingBoons = cov.hooksBoons.filter((h) => h.kind === 'boon' && h.size === 'Major' && /walls|fortress|engineering/i.test(h.name)).length;
  // inhuman covenfolk who need no food or shelter (Inhuman Residents, Inhuman Covenfolk) leave their share out of those bills
  const folkPoints = Math.max(0, inhabitantPoints - magi * magusPts - companions * companionPts - f.horses - soldiers.horses);
  const spared = inhumanUpkeep(cov);
  const buildings = (inhabitantPoints - folkPoints * spared.noShelter) / 10 + 2 * minorBuildingBoons + 5 * majorBuildingBoons;
  const consumables = (2 * inhabitantPoints) / 10;
  const provisions = (5 * (inhabitantPoints - folkPoints * spared.noFood)) / 10;
  const wageMult = { none: 0, miserly: 0.5, standard: 1, generous: 1.5, lavish: 2 }[cov.finances.wages];
  // paid soldiers: a pound a year for each penny a day (Covenants ch.5)
  const wages = ((2 * inhabitantPoints) / 10) * wageMult + cov.finances.paidSoldierPennies + soldiers.pennies;
  const writerPeople = present.filter((s) => s.role === 'scribe' || craftOf(s)?.writer || /bookbind|illuminat|scribe/i.test(s.ability)).reduce((t, s) => t + countOf(s), 0);
  const writers = magi + writerPeople;
  const weapons = cov.finances.weaponArmorPoints / 320;
  const income = computeIncome(cov, magi);
  // the people fed at a feast: everyone at the covenant, not points
  const people =
    magi + companions + custodes + grogPCs + listedPeople + f.specialists + f.craftsmen + f.grogs + soldiers.inhabitants + f.dependents + Math.max(f.servants, servantsRequired) + Math.max(f.teamsters, teamstersRequired) + f.laborers;
  const yearly = (cov.finances.yearly ?? []).filter((e) => e.count > 0).map((e) => ({ id: e.id, label: YEARLY_BY_ID.get(e.id)?.label ?? e.id, count: e.count, pounds: yearlyEventPounds(e, people) }));
  const yearlyTotal = round1(yearly.reduce((t, e) => t + e.pounds, 0));
  const strike = onStrike(cov);
  const expenditures = [
    { label: 'Buildings', pounds: round1(buildings) },
    { label: 'Consumables', pounds: round1(consumables) },
    { label: 'Provisions', pounds: round1(provisions) },
    { label: 'Wages', pounds: round1(wages) },
    { label: 'Laboratories', pounds: round1(labPoints / 10) },
    { label: 'Weapons & Armor', pounds: round1(weapons) },
    { label: 'Writing Materials', pounds: writers },
    { label: 'Inflation', pounds: cov.finances.inflation },
    { label: 'Other tithes & taxes', pounds: cov.finances.tithes }, ...(income.service ? [{ label: 'Knight service', pounds: income.service }] : []), // a manor's: "taxes to a feudal overlord" (Covenants line 3791)
    ...(income.debt ? [{ label: 'Debt interest (Indebted)', pounds: income.debt }] : []),
    ...(loanInterest(cov) ? [{ label: 'Interest on money owed', pounds: loanInterest(cov) }] : []),
    ...(yearlyTotal ? [{ label: 'Yearly events and guests', pounds: yearlyTotal }] : []),
    { label: 'Sundry', pounds: cov.finances.sundry },
    ...(cov.finances.enumerus ? [{ label: 'The Pound of Enumerus', pounds: 1 }] : []),
  ];
  const savings: { label: string; pounds: number }[] = [];
  const catTotals: Record<CostCategory, number> = { Buildings: buildings, Consumables: consumables, Laboratories: labPoints / 10, Provisions: provisions, 'Weapons and Armor': weapons, 'Writing Materials': writers };
  const catSaved: Record<CostCategory, number> = { Buildings: 0, Consumables: 0, Laboratories: 0, Provisions: 0, 'Weapons and Armor': 0, 'Writing Materials': 0 };
  // laborers: 1 pound each, at most half the Provisions; nothing while the covenfolk are on strike
  const laborerSaving = strike ? 0 : Math.min(f.laborers, provisions / 2);
  if (f.laborers && !strike) savings.push({ label: `Laborers (${f.laborers})`, pounds: -round1(laborerSaving) });
  catSaved.Provisions += laborerSaving;
  // craftsmen: each craft saves up to its limit in each category it serves, never more than the category costs
  const byCraft = new Map<string, { craft: CraftDef; people: number; potential: number }>();
  const noCraft: Specialist[] = [];
  for (const s of strike ? [] : present) {
    if (s.role !== 'craftsman') continue;
    const craft = craftOf(s);
    if (!craft || !craft.categories.length) {
      if (!craft) noCraft.push(s);
      continue;
    }
    const e = byCraft.get(craft.id) ?? { craft, people: 0, potential: 0 };
    e.people += countOf(s);
    // what they work at: their Craft with what their Virtues and Flaws always add
    e.potential += countOf(s) * craftsmanSaving(workingCraft(s), s.rare ?? craft.rare);
    byCraft.set(craft.id, e);
  }
  // members who make the covenant's wares in their working seasons count as its craftsmen, by their best Craft
  const work = new Set(cov.finances.craftWork ?? []);
  for (const m of strike ? [] : counted.filter((x) => work.has(x.id))) {
    const best = memberCraft(m);
    if (!best) continue;
    const e = byCraft.get(best.craft.id) ?? { craft: best.craft, people: 0, potential: 0 };
    e.people += 1;
    e.potential += craftsmanSaving(best.score, best.craft.rare);
    byCraft.set(best.craft.id, e);
  }
  // older files: craft savings entered without a craftsman
  for (const cs of cov.finances.craftSavings ?? []) {
    const craft = findCraftOrCustom(cs.craft, cs.category as CostCategory);
    const e = byCraft.get(craft.id) ?? { craft, people: 0, potential: 0 };
    e.people += 1;
    e.potential += craftsmanSaving(cs.score, cs.rare);
    byCraft.set(craft.id, e);
  }
  const crafts: CraftLine[] = [];
  for (const { craft, people, potential } of byCraft.values()) {
    let left = potential;
    const applied: CraftLine['applied'] = [];
    for (const cat of craft.categories) {
      const limit = catTotals[cat] * CATEGORY_LIMIT[cat];
      const room = Math.max(0, catTotals[cat] - catSaved[cat]);
      const pounds = Math.max(0, Math.min(left, limit, room));
      applied.push({ category: cat, pounds: round1(pounds), limit: round1(limit) });
      catSaved[cat] += pounds;
      left -= pounds;
    }
    const saved = round1(applied.reduce((t, a) => t + a.pounds, 0));
    crafts.push({ craft, people, potential, applied, saved });
    if (saved) savings.push({ label: `${craft.name}${people > 1 ? ` ×${people}` : ''} (${applied.filter((a) => a.pounds).map((a) => a.category).join(' + ')})`, pounds: -saved });
  }
  // hard times: spending left unpaid costs nothing now, and brings its trouble at the year's end
  for (const n of cov.finances.neglect ?? []) {
    const cat: CostCategory = n;
    const left = catTotals[cat] - catSaved[cat];
    if (left > 0) savings.push({ label: `Left unpaid: ${n}`, pounds: -round1(left) });
    catSaved[cat] = catTotals[cat];
  }
  if (cov.finances.magicSavings) savings.push({ label: 'Magic items / rituals', pounds: -cov.finances.magicSavings });
  // craft magic cast in place of craftsmen, at the storyguide's discretion (Covenants ch.5)
  for (const u of cov.craftMagic ?? []) {
    const fig = craftMagicFigures(u, 0);
    if (fig.saving) savings.push({ label: `Craft magic: ${u.name || 'a craft spell'}${u.ritual ? ` (Ritual ×${u.castsPerYear})` : ''}`, pounds: -fig.saving });
  }
  // devices doing the work save a pound a magnitude (they add up: two devices do two devices' work), but
  // never more than the spending left for them to replace
  const spendingLeft = Math.max(0, expenditures.reduce((t, e) => t + e.pounds, 0) + savings.reduce((t, x) => t + x.pounds, 0));
  const poundItems = Math.min(servingAs('pounds'), spendingLeft);
  if (poundItems) savings.push({ label: `Enchanted devices at work (${working.filter((it) => it.serves === 'pounds').map((it) => it.name).join(', ')}: a pound per magnitude${poundItems < servingAs('pounds') ? `, held to the ${round1(spendingLeft)} £ left to save` : ''})`, pounds: -round1(poundItems) });
  const categories = (Object.keys(catTotals) as CostCategory[]).map((c) => ({ category: c, total: round1(catTotals[c]), perCraft: round1(catTotals[c] * CATEGORY_LIMIT[c]), saved: round1(catSaved[c]) }));
  const totalExpenditure = round1(expenditures.reduce((t, e) => t + e.pounds, 0) + savings.reduce((t, s) => t + s.pounds, 0));
  return {
    inhabitantPoints: round1(inhabitantPoints), servantsRequired, teamstersRequired, labPoints, expenditures, savings, categories, crafts, noCraft, totalExpenditure,
    income: income.income, incomeLines: income.lines, incomeIssues: income.issues, debt: income.debt, balance: round1(income.income - totalExpenditure), writersCount: writers,
    laborerSaving: round1(laborerSaving), people, soldiers, yearly, strike,
  };
}

/** A member's best Craft that saves the covenant money, and its score (from experience: Virtues aside). */
export function memberCraft(m: Character): { craft: CraftDef; score: number; name: string } | undefined {
  // the Craft they work at: the score, with what their Virtues and Flaws always add (Puissant +2, Palsied Hands −2)
  return m.abilities
    .filter((a) => a.abilityId === 'craft-type')
    .map((a) => ({ craft: findCraft(a.param), score: Math.max(0, abilityScoreFromXp(Object.values(a.xp).reduce<number>((t, v) => t + (v ?? 0), 0)) + characterWorkMod(m, a.param)), name: a.param ?? 'Craft' }))
    .filter((x): x is { craft: CraftDef; score: number; name: string } => !!x.craft && x.craft.categories.length > 0)
    .sort((a, b) => b.score - a.score)[0];
}

function findCraftOrCustom(name: string, category: CostCategory): CraftDef {
  const known = findCraft(name);
  if (known && known.categories.includes(category)) return known;
  return { id: `custom:${name.toLowerCase()}|${category}`, name: name || 'Craft', categories: [category], rare: false };
}

/**
 * Yearly spending after a change, with servants and teamsters at the numbers that change needs:
 * otherwise laborers never get to spare the teamsters they replace, and the best looks like none.
 * Works on a light copy (the change may add specialists or alter their counts), so the optimizers can
 * try many changes quickly.
 */
export function expenditureWith(cov: Covenant, members: Character[], labs: DerivedLab[], change: (c: Covenant) => void): number {
  const c: Covenant = { ...cov, covenfolk: { ...cov.covenfolk }, specialists: cov.specialists.map((s) => ({ ...s })), finances: { ...cov.finances } };
  change(c);
  c.covenfolk.servants = 0;
  c.covenfolk.teamsters = 0;
  return computeFinances(c, members, labs, members.filter((m) => m.type === 'magus').length).totalExpenditure;
}

/** Set servants and teamsters to the numbers the covenant needs (Covenants ch.5), after laborers or craftsmen change. */
export function fitCovenfolk(cov: Covenant, members: Character[], labs: DerivedLab[]): void {
  cov.covenfolk.servants = 0;
  cov.covenfolk.teamsters = 0;
  const f = computeFinances(cov, members, labs, members.filter((m) => m.type === 'magus').length);
  cov.covenfolk.servants = f.servantsRequired;
  cov.covenfolk.teamsters = f.teamstersRequired;
}

/**
 * The number of laborers that keeps yearly spending lowest: each saves a pound of Provisions (up to
 * half) and every five spare a teamster, but each also counts as an inhabitant (Covenants ch.5). Past
 * the half-of-Provisions limit a laborer costs about a pound and spares only a fifth of a teamster, so
 * a covenant keeps some teamsters however many laborers it has.
 */
export function optimalLaborers(cov: Covenant, members: Character[], labs: DerivedLab[]): number {
  let best = 0;
  let bestCost = Infinity;
  const limit = Math.max(50, Math.ceil(cov.covenfolk.laborers * 2 + 200));
  for (let n = 0; n <= limit; n++) {
    const cost = expenditureWith(cov, members, labs, (c) => void (c.covenfolk.laborers = n));
    if (cost < bestCost - 1e-9) ((bestCost = cost), (best = n));
  }
  return best;
}

/** The number of craftsmen of one entry's kind that keeps yearly spending lowest. */
export function optimalCraftsmen(cov: Covenant, members: Character[], labs: DerivedLab[], specialistUid: string): number {
  let best = 0;
  let bestCost = Infinity;
  for (let n = 0; n <= 60; n++) {
    const cost = expenditureWith(cov, members, labs, (c) => void (c.specialists.find((s) => s.uid === specialistUid)!.count = n));
    if (cost < bestCost - 1e-9) ((bestCost = cost), (best = n));
  }
  return best;
}

/** The youngest of the age brackets that allows a starting score (DE p.48): 20, 30, 36, 41 or 46. */
export function ageForScore(score: number): number {
  return [20, 30, 36, 41, 46].find((a) => abilityCapAtAge(a) >= score) ?? 46;
}

/** What a Build Point spent on a craftsman is reckoned to be worth a year, against the pounds they save. */
const BP_WORTH = 0.05;

/**
 * Add craftsmen while one more saves money and the Build Points last (`bp`: those left to spend, or
 * Infinity for craftsmen recruited in play, who cost none). Carpenters come first, since what they
 * save fills Buildings and then Consumables; then each craft in turn where it saves most; then a
 * pass that lets a craftsman go, or puts another in their place, while that saves more. `score` is
 * the Craft score for every new craftsman, or 'best' to try several (a higher score saves more for
 * the same mouths to feed, but costs more Build Points); `maxEach` is the most one may cost. A
 * craftsman is also an inhabitant who must be fed, housed and paid, so savings run out on their own
 * (Covenants ch.5).
 */
export function addCostSavingCraftsmen(x: Covenant, members: Character[], labs: DerivedLab[], score: number | 'best', bp: number, maxEach = bp): string[] {
  const crafts = craftsFor(x);
  const bought = bp !== Infinity;
  const worth = bought ? BP_WORTH : 0;
  const scoresFor = (c: CraftDef) => (score === 'best' ? (c.rare ? [6, 9] : [4, 6, 8]) : [score]);
  const before = new Map(x.specialists.map((s) => [s.uid, countOf(s)]));
  const added = () => x.specialists.filter((s) => s.role === 'craftsman' && countOf(s) > (before.get(s.uid) ?? 0));
  const bpUsed = () => added().reduce((t, s) => t + (countOf(s) - (before.get(s.uid) ?? 0)) * (bought ? s.score : 0), 0);
  const objective = (y: Covenant) => expenditureWith(y, members, labs, () => undefined);
  const removeOne = (y: Covenant, uid: string) => {
    const s = y.specialists.find((z) => z.uid === uid)!;
    if (countOf(s) > 1) s.count = countOf(s) - 1;
    else y.specialists = y.specialists.filter((z) => z.uid !== uid);
  };
  for (const pool of [crafts.filter((c) => c.id === 'carpenter'), crafts]) {
    for (let n = 0; n < 200; n++) {
      const now = objective(x);
      let best: { craft: CraftDef; score: number; gain: number } | undefined;
      for (const craft of pool)
        for (const sc of scoresFor(craft)) {
          // no dearer than one purse can pay: the covenant's own Build Points or a single pool's (pools take a craftsman only whole)
          if (bought && (bpUsed() + sc > bp || sc > maxEach)) continue;
          const saving = now - expenditureWith(x, members, labs, (y) => addCraftsman(y, craft, sc, bought));
          const gain = saving - worth * (bought ? sc : 0);
          if (saving > 0.5 && gain > 0 && (!best || gain > best.gain)) best = { craft, score: sc, gain };
        }
      if (!best) break;
      addCraftsman(x, best.craft, best.score, bought);
    }
  }
  // improve: one fewer, or another in their place, while spending (and the Build Points' worth) falls
  for (let pass = 0; pass < 30; pass++) {
    const now = objective(x) + worth * bpUsed();
    let change: ((y: Covenant) => void) | undefined;
    let bestDrop = 0.05;
    for (const s of added()) {
      const drop = now - (expenditureWith(x, members, labs, (y) => removeOne(y, s.uid)) + worth * (bpUsed() - (bought ? s.score : 0)));
      if (drop > bestDrop) ((bestDrop = drop), (change = (y) => removeOne(y, s.uid)));
      for (const craft of crafts)
        for (const sc of scoresFor(craft)) {
          if (craft.id === craftOf(s)?.id && sc === s.score) continue;
          const used = bpUsed() - (bought ? s.score : 0) + (bought ? sc : 0);
          if (bought && (used > bp || sc > maxEach)) continue;
          const d = now - (expenditureWith(x, members, labs, (y) => (removeOne(y, s.uid), addCraftsman(y, craft, sc, bought))) + worth * used);
          if (d > bestDrop) ((bestDrop = d), (change = (y) => (removeOne(y, s.uid), addCraftsman(y, craft, sc, bought))));
        }
    }
    if (!change) break;
    change(x);
  }
  fitCovenfolk(x, members, labs);
  const counts = new Map<string, number>();
  for (const s of added()) counts.set(craftOf(s)?.name ?? s.name, (counts.get(craftOf(s)?.name ?? s.name) ?? 0) + countOf(s) - (before.get(s.uid) ?? 0));
  return [...counts].map(([craft, k]) => `${k} ${craft.toLowerCase()}${k > 1 ? 's' : ''}`);
}

/**
 * The craftsmen just hired, met as people: each new one may have a Virtue or Flaw that matters at
 * the work (rollCraftTraits), some lucky and some not. One who has is their own named entry, with the
 * score they work at setting their savings and their cost; the rest stay in their craft's group.
 * Returns a line for each one met who stands out.
 */
export function meetCraftsmen(cov: Covenant, before: Map<string, number>, rng: () => number, name: () => string): string[] {
  const lines: string[] = [];
  const emptied = new Set<string>();
  for (const s of [...cov.specialists]) {
    if (s.role !== 'craftsman' || s.hired) continue;
    const fresh = countOf(s) - (before.get(s.uid) ?? 0);
    for (let i = 0; i < fresh; i++) {
      const traits = rollCraftTraits(rng, craftOf(s)?.name);
      if (!traits.length) continue;
      let who = s;
      if (countOf(s) > 1 || before.has(s.uid)) {
        // one of a group: their own entry from now on
        s.count = countOf(s) - 1;
        if (!s.count) emptied.add(s.uid);
        who = { ...structuredClone(s), uid: newUid(), count: 1, boughtFor: undefined, workshop: undefined, history: undefined };
        cov.specialists.push(who);
      }
      who.name = name();
      who.traits = traits;
      const craft = craftOf(who);
      const line = craftTraitsLine(traits.map((id) => CRAFT_TRAITS.find((t) => t.id === id)!).map((t) => ({ ...t, name: TRAIT_NAMES[t.id] ?? t.id })), who.score);
      lines.push(`${who.name}, ${craft ? `a ${craft.name.toLowerCase()}` : 'a craftsman'} at Craft ${who.score}: ${line}`);
    }
  }
  cov.specialists = cov.specialists.filter((x) => !emptied.has(x.uid));
  return lines;
}

/** One more craftsman of a craft: another in an entry the covenant has at that score, or a new entry. */
function addCraftsman(x: Covenant, craft: CraftDef, score: number, bought: boolean): void {
  const have = x.specialists.find((s) => craftOf(s)?.id === craft.id && s.score === score && !!s.free === !bought);
  if (have) have.count = (have.count ?? 1) + 1;
  else
    x.specialists.push({
      uid: newUid(), name: craft.name, role: 'craftsman', ability: `Craft (${craft.name})`, craft: craft.id, score, count: 1, rare: craft.rare, free: !bought, age: ageForScore(score),
      abilities: [{ id: 'craft-type', param: craft.name, score }], chars: { Dex: 0 },
    });
}

/** The covenant most of a saga's play happens at: the most magi among its members, then the most members, then the last changed. */
export function homeCovenant(covs: Covenant[], chars: Character[]): Covenant | undefined {
  const count = (c: Covenant) => {
    const m = chars.filter((x) => c.memberIds.includes(x.id));
    return { magi: m.filter((x) => x.type === 'magus').length, all: m.length };
  };
  return [...covs].sort((a, b) => count(b).magi - count(a).magi || count(b).all - count(a).all || (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''))[0];
}

/** Magnitudes of an item's working effects: what it saves the covenant (Covenants, Cost Saving). */
export function itemMagnitudes(it: EnchantedItem): number {
  return it.effects.filter((e) => !e.pending).reduce((t, e) => t + Math.ceil(e.modifiedLevel / 5), 0);
}

function round1(n: number) {
  return Math.round(n * 10) / 10;
}

export function computeLoyalty(cov: Covenant, members: Character[], data: GameData): LoyaltyResult {
  const magi = members.filter((m) => m.type === 'magus');
  const parts: { label: string; value: number }[] = [];
  // unGifted council members whose votes count equally add 0 each to the average (Covenants ch.4)
  const council = magi.length + Math.max(0, cov.loyalty.unGiftedCouncil ?? 0);
  const base = council ? Math.round(magi.reduce((t, m) => t + memberGiftMod(m, data), 0) / council) : 0;
  parts.push({ label: cov.loyalty.unGiftedCouncil ? `Base (Gift of the magi, with ${cov.loyalty.unGiftedCouncil} unGifted on the council)` : 'Base (Gift of the magi)', value: base });
  const lc = cov.finances.livingConditions;
  if (lc) parts.push({ label: 'Living conditions', value: lc * 10 });
  // the Healthy Feature, Unhealthy Environment, Vivid Environment, and Loyal or Rebellious Covenfolk (Covenants ch.2)
  parts.push(...boonLoyalty(cov, base));
  const eq = { inexpensive: -10, standard: 0, 'standard+expensive': 10, any: 20 }[cov.finances.equipment];
  if (eq) parts.push({ label: 'Equipment', value: eq });
  const wages = { none: -20, miserly: -10, standard: 0, generous: 10, lavish: 20 }[cov.finances.wages];
  if (wages) parts.push({ label: 'Wages', value: wages });
  if (cov.finances.pension) parts.push({ label: 'Pension', value: 10 });
  for (const sp of cov.specialists) parts.push(...officerLoyalty(sp));
  const years = Math.max(0, (cov.loyalty.yearsFounded ?? 0));
  const familiarity = Math.min(years * 2, Math.abs(base));
  if (familiarity) parts.push({ label: `Familiarity (${years} years)`, value: familiarity });
  if (cov.loyalty.actionPoints) parts.push({ label: 'Actions & events', value: cov.loyalty.actionPoints });
  const points = parts.reduce((t, p) => t + p.value, 0);
  const score = points < 0 ? -abilityScoreFromXp(-points) : abilityScoreFromXp(points);
  return { base, points, score, parts };
}

export function newCovenant(sagaId: string, year: number): Covenant {
  const now = new Date().toISOString();
  return {
    id: Math.random().toString(16).slice(2, 14),
    sagaId,
    schemaVersion: 1,
    name: '',
    tribunal: '',
    season: 'Spring',
    foundedYear: year,
    description: '',
    aura: 3,
    auraRealm: 'Magic',
    powerLevel: 'Medium',
    buildPoints: 800,
    memberIds: [],
    hooksBoons: [],
    library: [],
    visSources: [],
    visStocks: [],
    items: [],
    specialists: [],
    labs: [],
    spareLabs: 0,
    covenfolk: { grogs: 6, companions: 0, specialists: 3, craftsmen: 0, laborers: 0, servants: 0, teamsters: 0, dependents: 0, horses: 0 },
    income: [{ uid: 'inc1', name: 'Principal income', type: 'Agriculture', level: 'Typical', pounds: 100, customPounds: false }],
    finances: {
      treasury: 0, inflation: 0, tithes: 0, sundry: 0, enumerus: true, wages: 'standard', pension: false, equipment: 'standard',
      livingConditions: 0, weaponArmorPoints: 320, magicSavings: 0, craftSavings: [], paidSoldierPennies: 0,
    },
    loyalty: { actionPoints: 0, yearsFounded: 0 },
    log: [],
    notes: '',
    createdAt: now,
    updatedAt: now,
  };
}

/** The three DE base covenant packages (p.178). */
export const BASE_COVENANTS = {
  Weak: {
    buildPoints: 200, power: 'Low' as const,
    library: [
      { kind: 'summa', level: 15, quality: 12 }, { kind: 'summa', level: 12, quality: 12 }, { kind: 'summa', level: 6, quality: 21 },
      { kind: 'abilitySumma', level: 4, quality: 10 }, { kind: 'tractatus', quality: 11 }, { kind: 'tractatus', quality: 10 },
      { kind: 'tractatus', quality: 10 }, { kind: 'tractatus', quality: 9 },
    ],
    labTextLevels: 200, maxLabText: 25, visPerYear: 4, visStock: 0, itemLevels: 0,
  },
  Medium: {
    buildPoints: 800, power: 'Medium' as const,
    library: [
      ...Array(3).fill({ kind: 'summa', level: 16, quality: 15 }), ...Array(5).fill({ kind: 'summa', level: 6, quality: 21 }),
      { kind: 'abilitySumma', level: 5, quality: 20 }, ...Array(2).fill({ kind: 'abilitySumma', level: 6, quality: 15 }),
      ...Array(2).fill({ kind: 'tractatus', quality: 11 }), ...Array(4).fill({ kind: 'tractatus', quality: 10 }), { kind: 'tractatus', quality: 9 },
    ],
    labTextLevels: 1000, maxLabText: 40, visPerYear: 20, visStock: 100, itemLevels: 200,
  },
  Powerful: {
    buildPoints: 2000, power: 'High' as const,
    library: [
      { kind: 'summa', level: 20, quality: 11 }, { kind: 'summa', level: 18, quality: 13 },
      ...Array(5).fill({ kind: 'summa', level: 16, quality: 15 }), ...Array(10).fill({ kind: 'summa', level: 6, quality: 21 }),
      ...Array(3).fill({ kind: 'abilitySumma', level: 6, quality: 17 }), ...Array(3).fill({ kind: 'abilitySumma', level: 5, quality: 20 }),
      ...Array(12).fill({ kind: 'tractatus', quality: 11 }), ...Array(9).fill({ kind: 'tractatus', quality: 10 }), ...Array(9).fill({ kind: 'tractatus', quality: 9 }),
    ],
    labTextLevels: 2500, maxLabText: Infinity, visPerYear: 50, visStock: 250, itemLevels: 500,
  },
};

/** Apply a DE base package: its Build Points and power level, a generic library, lab texts and vis (subjects to be chosen). */
export function applyBaseCovenant(x: Covenant, k: keyof typeof BASE_COVENANTS): void {
  const b = BASE_COVENANTS[k];
  x.buildPoints = b.buildPoints;
  x.powerLevel = b.power;
  for (const bk of b.library) {
    const isAbility = bk.kind === 'abilitySumma';
    x.library.push({
      uid: newUid(), title: `${isAbility ? 'Ability summa' : bk.kind === 'summa' ? 'Art summa' : 'Tractatus'} (choose subject)`, kind: isAbility ? 'summa' : (bk.kind as 'summa' | 'tractatus'),
      subjectType: isAbility ? 'ability' : 'art', subject: isAbility ? '' : 'Cr', level: 'level' in bk ? (bk.level as number) : 0, quality: bk.quality, language: 'Latin',
    });
  }
  if (b.labTextLevels) x.library.push({ uid: newUid(), title: `Lab texts (${b.labTextLevels} levels, max ${b.maxLabText === Infinity ? 'any' : b.maxLabText})`, kind: 'labText', subjectType: 'other', subject: 'various', level: b.labTextLevels, quality: 0, language: 'Latin', collectionMax: b.maxLabText === Infinity ? undefined : b.maxLabText });
  if (b.visPerYear) x.visSources.push({ uid: newUid(), name: 'Vis sources (to detail)', art: 'Vi', pawnsPerYear: b.visPerYear });
  if (b.visStock) x.visStocks.push({ art: 'Vi', pawns: b.visStock });
}

/** Covenant situations (DE p.177): packages of Hooks and Boons. */
export const SITUATIONS: Record<string, { hooks: [string, 'Major' | 'Minor', number?][]; boons: [string, 'Major' | 'Minor', number?][] }> = {
  'Autumn Power': {
    hooks: [['Hermetic Politics', 'Minor'], ['Protector', 'Minor'], ['Castle', 'Major'], ['Rival', 'Major'], ['Superiors', 'Major']],
    boons: [['Aura', 'Minor', 2], ['Edifice', 'Minor'], ['Hidden Resources', 'Minor'], ['Prestige', 'Minor'], ['Curtain Walls and Mural Towers', 'Major'], ['Wealth', 'Major']],
  },
  'Mundane Lord': { hooks: [['Castle', 'Major'], ['Mundane Politics', 'Major']], boons: [['Edifice', 'Minor'], ['Tower Keep', 'Minor'], ['Wealth', 'Minor'], ['Prestige', 'Major']] },
  'Powerful Location': { hooks: [['Monster', 'Minor', 2], ['Regio', 'Major']], boons: [['Aura', 'Minor', 5]] },
  Struggling: { hooks: [['Contested Resource', 'Minor'], ['Poverty', 'Major']], boons: [['Aura', 'Minor', 2], ['Regio', 'Minor'], ['Seclusion', 'Minor']] },
  Urban: { hooks: [['Urban', 'Major']], boons: [['Aura', 'Minor'], ['Regio', 'Minor'], ['Wealth', 'Minor']] },
  'Winter Ruins': {
    hooks: [['Contested Resource', 'Minor', 3], ['Monster', 'Major'], ['Poverty', 'Minor']],
    boons: [['Aura', 'Minor', 2], ['Edifice', 'Minor', 2], ['Hidden Resources', 'Minor', 3]],
  },
};

// Assembles the reference data: extracted JSON + hand-coded mechanics + saga-level
// customizations (custom content, disabled books, edited mechanics).

import vfJson from './generated/virtuesFlaws.json';
import abilitiesJson from './generated/abilities.json';
import spellsJson from './generated/spells.json';
import guidelinesJson from './generated/guidelines.json';
import guidelineNotesJson from './generated/guidelineNotes.json';
import labVFJson from './generated/labVirtuesFlaws.json';
import labFeaturesJson from './generated/labFeatures.json';
import hooksBoonsJson from './generated/hooksBoons.json';
import shapeMaterialJson from './generated/shapeMaterial.json';
import { ARMOR, ARMOR_EXTRAS, WEAPONS } from './arms';
import vfRefsJson from './generated/vfRefs.json';
import { MECHANICS, type Mechanics } from './mechanics';
import { CROSS_REF_MECHANICS } from './crossRefs';
import { REPEATS } from './repeats';
import { LAB_ONLY_VF, NOT_REAL_VF, RESTRICTIONS } from './restrictions';
import { buildVfTags, vfHouses } from './vfTags';
import { mysteryVirtueDefs } from './mysteries';
import { tribunalAbilityDefs, tribunalVirtueDefs } from './tribunals';
import { divineAbilityDefs, divineVirtueDefs } from './divine';
import { societatesAbilityDefs, societatesVirtueDefs } from './societates';
import { tmreAbilityDefs, tmreVirtueDefs } from './tmre';
import { faerieAbilityDefs, faerieVirtueDefs } from './faerie';
import { learnedAbilityDefs } from './hedgeLearned';
import { elementalAbilityDefs } from './hedgeElemental';
import { folkWitchAbilityDefs, folkWitchVirtueDefs } from './hedgeFolkWitch';
import { gruagachAbilityDefs } from './hedgeGruagach';
import { vitkirAbilityDefs } from './hedgeVitkir';
import { HP_LAB_FEATURES, HP_LAB_VF, HP_SHAPE_MATERIAL } from './hermeticProjects';
import type {
  AbilityDef, ArmorDef, ArmorExtraDef, GuidelineDef, HookBoonDef, LabFeatureDef, LabVFDef, ShapeMaterialDef,
  SpellDef, VirtueFlawDef, WeaponDef, Effect, AbilityType, RuleSection, VFRef,
} from './types';

export * from './types';
export * from './constants';

const BOOK_VF = (vfJson as unknown as VirtueFlawDef[]).filter((v) => !NOT_REAL_VF.has(v.id) && !LAB_ONLY_VF[v.id]);
/** with the House Mysteries and Criamon stations (Houses of Hermes: Mystery Cults) and the Tribunal books' Virtues the Virtue list lacks */
const BOOK_VF_IDS = new Set(BOOK_VF.map((v) => v.id));
const RAW_VF = [...BOOK_VF, ...mysteryVirtueDefs(BOOK_VF_IDS), ...tribunalVirtueDefs(BOOK_VF_IDS), ...divineVirtueDefs(BOOK_VF_IDS), ...societatesVirtueDefs(BOOK_VF_IDS), ...tmreVirtueDefs(BOOK_VF_IDS), ...faerieVirtueDefs(BOOK_VF_IDS), ...folkWitchVirtueDefs(BOOK_VF_IDS)];
/** Laboratory Virtues and Flaws that were extracted with the character ones. */
/** An aligned Magic aura as a Site Boon or Hook (Realms of Power: Magic, Covenant Boons and Hooks): set its alignment on the covenant's Aura card. */
const ALIGNED_AURA_HOOKS: HookBoonDef[] = [
  { id: 'boon-Major-fine-aura', name: 'Fine Aura', kind: 'boon', size: 'Major', category: 'Site', requires: null, text: 'The Magic aura of the covenant has an alignment that benefits most of those within it. For example, it has the characteristic "lucky" or is favorable for healing.', source: { book: 'RoP_M', line: 852 } },
  { id: 'boon-Minor-favorable-aura', name: 'Favorable Aura', kind: 'boon', size: 'Minor', category: 'Site', requires: null, text: 'The Magic aura of the covenant has an alignment that favors one particular activity. For example, it is aligned with one of the Arts, or with a characteristic that is often beneficial, such as "attentive" or "respectful."', source: { book: 'RoP_M', line: 856 } },
  { id: 'hook-Minor-troublesome-aura', name: 'Troublesome Aura', kind: 'hook', size: 'Minor', category: 'Site', requires: null, text: 'The Magic aura of the covenant has an alignment that sometimes makes activities that should have been simple much harder, and thus provokes stories. An aura aligned to Perdo is an example, as would be one aligned to "rashness," or "discourtesy."', source: { book: 'RoP_M', line: 860 } },
];

const LAB_FROM_VF: LabVFDef[] = (vfJson as unknown as VirtueFlawDef[])
  .filter((v) => LAB_ONLY_VF[v.id])
  .map((v) => ({
    id: LAB_ONLY_VF[v.id].id,
    name: v.name,
    kind: v.kind,
    size: v.sizes[0],
    group: 'Supernatural',
    repeatable: false,
    text: v.text.replace(/\s*\*[^*]*\*\s*$/, ''),
    modText: v.text.match(/\*([^*]*)\*\s*$/)?.[1] ?? '',
    mods: { ...LAB_ONLY_VF[v.id].mods, choicePoints: null, choice: null } as LabVFDef['mods'],
    source: v.source,
  }));
const BOOK_ABILITIES = abilitiesJson as unknown as AbilityDef[];
const BOOK_ABILITY_IDS = new Set(BOOK_ABILITIES.map((a) => a.id));
/**
 * Abilities a later book prints again under another name: one Ability, the core book's, carrying the
 * other book as a second source. Saved characters are moved over (store/migrate).
 */
export const ABILITY_ALIASES: Record<string, string> = { 'rabbinical-law': 'rabbinic-law' };
const RAW_ABILITIES = [...BOOK_ABILITIES, ...tribunalAbilityDefs(BOOK_ABILITY_IDS), ...divineAbilityDefs(BOOK_ABILITY_IDS), ...societatesAbilityDefs(BOOK_ABILITY_IDS), ...tmreAbilityDefs(BOOK_ABILITY_IDS), ...faerieAbilityDefs(BOOK_ABILITY_IDS), ...learnedAbilityDefs(BOOK_ABILITY_IDS), ...elementalAbilityDefs(BOOK_ABILITY_IDS), ...folkWitchAbilityDefs(BOOK_ABILITY_IDS), ...gruagachAbilityDefs(BOOK_ABILITY_IDS), ...vitkirAbilityDefs(BOOK_ABILITY_IDS)]
  .filter((a) => !ABILITY_ALIASES[a.id])
  .map((a) => {
    const others = BOOK_ABILITIES.filter((b) => ABILITY_ALIASES[b.id] === a.id);
    return others.length ? { ...a, alsoIn: [...(a.alsoIn ?? []), ...others.map((b) => (b.name === a.name ? b.source : { ...b.source, group: b.name }))] } : a;
  });
// the extractor took a few enchanted-item headings for spells ("Invested 2 Herbam vis, took 1 season to enchant");
// some books set spell names in capitals, shown here in title case
const NOT_SPELLS = /^(enchanted item\b|invested \d)/i;
const smallWords = new Set(['of', 'the', 'a', 'an', 'and', 'to', 'in', 'on', 'for', 'from', 'by', 'with', 'at', 'or']);
const titleCase = (name: string) =>
  /[a-z]/.test(name) ? name : name.toLowerCase().replace(/[a-z][a-z']*/g, (w, i: number) => (i > 0 && smallWords.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1)));
const RAW_SPELLS = (spellsJson as unknown as SpellDef[]).filter((s) => !NOT_SPELLS.test(s.name)).map((s) => ({ ...s, name: titleCase(s.name) }));

// --------------------------------------------------------------------------------------
// Language & parameterized abilities

export const DEAD_LANGUAGES = ['Latin', 'Classical Greek', 'Hebrew', 'Aramaic', 'Gothic', 'Avestan', 'Coptic', 'Syriac', 'Old Irish'];
export const LIVING_LANGUAGES = [
  'French', 'Occitan', 'German', 'English', 'Norse', 'Italian', 'Castilian', 'Catalan', 'Portuguese', 'Irish Gaelic',
  'Scots Gaelic', 'Welsh', 'Breton', 'Flemish', 'Frisian', 'Polish', 'Hungarian', 'Czech', 'Russian', 'Greek',
  'Arabic', 'Persian', 'Turkish', 'Armenian', 'Hebrew (vernacular)', 'Basque', 'Danish', 'Swedish',
];

/** Abilities that take a free-text parameter (area, language, craft...). */
export const PARAMETERIZED_ABILITIES: Record<string, string> = {
  'area-lore': 'Area',
  'living-language': 'Language',
  'dead-language': 'Language',
  'craft-type': 'Craft',
  'profession-type': 'Profession',
  'organization-lore': 'Organization',
  'mystery-cult-lore': 'Mystery Cult',
  'form-resistance': 'Form',
};

export function isLanguageAbility(abilityId: string): boolean {
  return abilityId === 'living-language' || abilityId === 'dead-language' || abilityId.startsWith('dead-language-');
}

/**
 * Does a character's ability instance match an ability reference used in rules data?
 * Rules data refers to e.g. 'latin', 'area-lore', 'profession-storyteller', 'craft'.
 */
export function abilityMatches(ref: string, abilityId: string, param?: string): boolean {
  const p = (param ?? '').toLowerCase().trim();
  if (ref === abilityId) return true;
  const langs: Record<string, string[]> = {
    latin: ['latin'], greek: ['greek', 'classical greek'], hebrew: ['hebrew', 'hebrew (vernacular)'], aramaic: ['aramaic'],
    arabic: ['arabic'], persian: ['persian'],
  };
  if (ref in langs && isLanguageAbility(abilityId)) return langs[ref].includes(p);
  if (ref === 'living-language') return abilityId === 'living-language';
  if (ref === 'dead-language') return abilityId === 'dead-language' || abilityId.startsWith('dead-language-');
  if (ref === 'craft') return abilityId === 'craft-type';
  if (ref === 'profession') return abilityId === 'profession-type';
  if (ref.startsWith('profession-')) {
    const want = ref.slice('profession-'.length).replace(/-/g, ' ');
    return (abilityId === 'profession-type' && p === want) || abilityId === ref;
  }
  if (ref === 'organization-lore') return abilityId.startsWith('organization-lore');
  if (ref === 'area-lore') return abilityId === 'area-lore';
  return false;
}

// --------------------------------------------------------------------------------------
// Heuristics

const CREATURE_NOTE = /animals only|beasts only|corrupted beasts/i;
const CREATURE_TEXT = /^(The|This) (creature|beast|faerie|demon|spirit|animal)\b/i;

function inferGrant(v: VirtueFlawDef, abilityIds: Set<string>): Effect[] {
  if (v.kind !== 'virtue' || !v.categories.includes('Supernatural')) return [];
  const t = v.text.replace(/\s+/g, ' ');
  const m = t.match(/(?:confers|gives?|grants?|provides?|has|have|gain|gains|start(?:s)? with|begin(?:s)? with)[^.]{0,40}?(?:the )?(?:Supernatural )?Ability (?:of )?([A-Z][\w'’ -]+?)(?:,)? (?:at (?:a score of )?1|1\b|at a score|with a score of 1)/);
  const nameSlug = v.name.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  if (m) {
    const s = m[1].toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    return [{ type: 'grantAbility', ability: s, score: 1 }];
  }
  if (abilityIds.has(nameSlug)) return [{ type: 'grantAbility', ability: nameSlug, score: 1 }];
  return [];
}

function autoTags(v: VirtueFlawDef): string[] {
  const t = (v.name + ' ' + v.text).toLowerCase();
  const tags = new Set<string>();
  const rules: [RegExp, string][] = [
    [/\b(combat|attack|soak|weapon|wound|martial|initiative)\b/, 'combat'],
    [/\b(lab total|laboratory)\b/, 'lab'],
    [/\b(casting total|casting score|spontaneous|formulaic)\b/, 'casting'],
    [/\bpenetration\b/, 'penetration'],
    [/\b(presence|communication|charm|social|reputation)\b/, 'social'],
    [/\b(faerie|fae|fay)\b/, 'faerie'],
    [/\b(divine|holy|angel|saint|faith)\b/, 'divine'],
    [/\b(infernal|demon|devil|tainted)\b/, 'infernal'],
    [/\b(study|advancement total|source quality|experience points)\b/, 'study'],
    [/\b(academic|latin|artes liberales|scholar|university)\b/, 'scholar'],
    [/\b(animal|beast)\b/, 'animals'],
    [/\b(stealth|hide|sneak|disguise)\b/, 'stealth'],
    [/\b(wealth|money|rich|silver)\b/, 'wealth'],
    [/\b(heal|disease|wound)\b/, 'healing'],
    [/\b(enchant|item|talisman)\b/, 'enchanting'],
    [/\b(craft|smith)\b/, 'craft'],
    [/\b(travel|journey|language)\b/, 'travel'],
    [/\b(aging|longevity)\b/, 'longevity'],
  ];
  for (const [re, tag] of rules) if (re.test(t)) tags.add(tag);
  return [...tags];
}

/**
 * Virtues several books give, whose quoted text only points into the book it was taken from: the
 * text a reader of any of them can use. It is in the toolkit's words, so it is shown as a summary.
 */
const VF_TEXT_FIXES: Record<string, string> = {
  ceremony:
    'You have the Supernatural Ability Ceremony, with an initial score of 1. It lets you lead a group in a rite so that their efforts add together. In Realms of Power: The Divine it focuses a group of people on holy prayer, making it possible for them to bring about greater holy effects together (Game Table › Dice › Faith & miracles); Realms of Power: Faerie and The Infernal give the same Ability for the rites of those realms.',
};

/**
 * Combine the restriction data, the hand-written mechanics and a saga's override for one
 * Virtue/Flaw. Later layers win, except that the lists of prerequisites and incompatibilities
 * from the first two layers are combined (an override replaces them outright).
 */
/**
 * Two restrictionTexts for one Virtue are both shown, joined as a cut quotation: neither is lost. Give a
 * Virtue's in one place, in the book's order, where they come from one paragraph; `quotations.test.ts`
 * checks the joined text is the book's.
 */
export function joinRestrictionText(a?: string, b?: string): string | undefined {
  if (!a || !b || a === b || a.includes(b)) return a ?? b;
  return b.includes(a) ? b : `${a} … ${b}`;
}

export function mergeMechanics(restr: Mechanics = {}, mech: Mechanics = {}, override: Partial<Mechanics> = {}): Mechanics {
  const union = (a?: string[], b?: string[]) => (a || b ? [...new Set([...(a ?? []), ...(b ?? [])])] : undefined);
  const out: Mechanics = { ...restr, ...mech };
  const text = joinRestrictionText(restr.restrictionText, mech.restrictionText);
  if (text) out.restrictionText = text;
  const excludes = union(restr.excludes, mech.excludes);
  const requires = union(restr.requires, mech.requires);
  const needs = restr.needs || mech.needs ? [...(restr.needs ?? []), ...(mech.needs ?? [])] : undefined;
  if (excludes) out.excludes = excludes;
  if (requires) out.requires = requires;
  if (needs) out.needs = needs;
  return { ...out, ...override };
}

/**
 * Add what a Virtue or Flaw's references to others give it (data/crossRefs.ts) to its hand-coded
 * mechanics: lists are joined, per-parameter and per-size effects are added to, and anything the
 * hand-coded mechanics already set is kept.
 */
export function addCrossRefs(m: Mechanics, x?: Mechanics): Mechanics {
  if (!x) return m;
  const union = (a?: string[], b?: string[]) => (a || b ? [...new Set([...(a ?? []), ...(b ?? [])])] : undefined);
  const join = <K extends string>(a?: Partial<Record<K, Effect[]>>, b?: Partial<Record<K, Effect[]>>) => {
    if (!a && !b) return undefined;
    const out: Partial<Record<K, Effect[]>> = { ...a };
    for (const [k, v] of Object.entries(b ?? {}) as [K, Effect[]][]) out[k] = [...(out[k] ?? []), ...v];
    return out;
  };
  const out: Mechanics = { ...x };
  for (const [k, v] of Object.entries(m)) if (v !== undefined) (out as Record<string, unknown>)[k] = v;
  out.excludes = union(m.excludes, x.excludes);
  out.requires = union(m.requires, x.requires);
  out.restrictionText = joinRestrictionText(x.restrictionText, m.restrictionText);
  out.needs = m.needs || x.needs ? [...(m.needs ?? []), ...(x.needs ?? [])] : undefined;
  out.paramEffects = join(m.paramEffects, x.paramEffects) as Mechanics['paramEffects'];
  out.sizeEffects = join(m.sizeEffects, x.sizeEffects) as Mechanics['sizeEffects'];
  delete out.effects;
  return out;
}

// --------------------------------------------------------------------------------------
// Saga customization

export interface CustomContent {
  virtuesFlaws: VirtueFlawDef[];
  abilities: AbilityDef[];
  spells: SpellDef[];
  labVirtuesFlaws: LabVFDef[];
  hooksBoons: HookBoonDef[];
  shapeMaterial: ShapeMaterialDef[];
  weapons: WeaponDef[];
}

export const emptyCustomContent = (): CustomContent => ({
  virtuesFlaws: [], abilities: [], spells: [], labVirtuesFlaws: [], hooksBoons: [], shapeMaterial: [], weapons: [],
});

export interface DataOptions {
  /** book ids that are allowed in this saga; undefined = all */
  enabledBooks?: string[];
  /** per-V&F mechanics overrides from house rules */
  mechanicsOverrides?: Record<string, Partial<Mechanics>>;
  custom?: CustomContent;
}

export interface GameData {
  virtuesFlaws: VirtueFlawDef[];
  vfById: Map<string, VirtueFlawDef>;
  abilities: AbilityDef[];
  abilityById: Map<string, AbilityDef>;
  spells: SpellDef[];
  spellById: Map<string, SpellDef>;
  guidelines: GuidelineDef[];
  guidelineNotes: Record<string, { text: string; source: { book: string; line: number; anchor: string } }>;
  labVirtuesFlaws: LabVFDef[];
  labVFById: Map<string, LabVFDef>;
  labFeatures: LabFeatureDef[];
  hooksBoons: HookBoonDef[];
  hookBoonById: Map<string, HookBoonDef>;
  shapeMaterial: ShapeMaterialDef[];
  weapons: WeaponDef[];
  weaponById: Map<string, WeaponDef>;
  armor: ArmorDef[];
  armorById: Map<string, ArmorDef>;
  /** Lords of Men's surcoats and greaves (LoM line 6096) */
  armorExtras: ArmorExtraDef[];
  isBookEnabled: (book: string) => boolean;
  /** whether the saga uses a book this is printed in: the one its text is quoted from, or another that carries it too */
  inBooks: (x: { source: { book: string }; alsoIn?: { book: string }[] }) => boolean;
  /** sections of the books that Virtues and Flaws cite for their rules */
  ruleSections: Record<string, RuleSection>;
}

const VF_REFS = vfRefsJson as unknown as { refs: Record<string, VFRef[]>; sections: Record<string, RuleSection> };

const cache = new Map<string, GameData>();

export function buildGameData(opts: DataOptions = {}): GameData {
  const key = JSON.stringify(opts);
  const hit = cache.get(key);
  if (hit) return hit;
  const enabled = opts.enabledBooks ? new Set([...opts.enabledBooks, 'DE', 'custom']) : null;
  const isBookEnabled = (b: string) => !enabled || enabled.has(b);
  const inBooks: GameData['inBooks'] = (x) => isBookEnabled(x.source.book) || !!x.alsoIn?.some((a) => isBookEnabled(a.book));
  const custom = opts.custom ?? emptyCustomContent();

  const abilities: AbilityDef[] = [...RAW_ABILITIES, ...custom.abilities].map((a) => ({
    ...a,
    parameterized: a.id in PARAMETERIZED_ABILITIES,
    isLanguage: isLanguageAbility(a.id),
  }));
  const abilityIds = new Set(abilities.map((a) => a.id));

  const vfs: VirtueFlawDef[] = [...RAW_VF, ...custom.virtuesFlaws].map((v) => {
    const base = mergeMechanics(RESTRICTIONS[v.id], MECHANICS[v.id]);
    const cross = CROSS_REF_MECHANICS[v.id];
    const override = opts.mechanicsOverrides?.[v.id] ?? {};
    const mech: Mechanics = { ...addCrossRefs(base, cross), ...override };
    // a Virtue defined in the app (data/tribunals.ts, data/divine.ts) may carry its own effects
    const effects = override.effects ?? [...(base.effects ?? v.effects ?? inferGrant(v, abilityIds)), ...(cross?.effects ?? [])];
    const creatureOnly = mech.creatureOnly ?? (CREATURE_NOTE.test(v.notes ?? '') || (v.source.book.startsWith('RoP') && CREATURE_TEXT.test(v.text)));
    return {
      ...v,
      ...(VF_TEXT_FIXES[v.id] ? { text: VF_TEXT_FIXES[v.id], textIsSummary: true as const } : {}),
      ...mech,
      // taken more than once only where the book says so (data/repeats.ts)
      repeatable: mech.repeatable ?? (v.id in REPEATS || !!v.repeatable),
      effects,
      refs: v.refs ?? VF_REFS.refs[v.id],
      creatureOnly,
      tags: [...new Set([...(mech.tags ?? []), ...autoTags(v)])],
      requiresGift: mech.requiresGift ?? (v.categories.includes('Hermetic') ? true : undefined),
    };
  });
  // "A cannot be taken with B" works both ways.
  const byId = new Map(vfs.map((v) => [v.id, v]));
  for (const v of vfs) {
    for (const ex of v.excludes ?? []) {
      const other = byId.get(ex);
      if (other && !(other.excludes ?? []).includes(v.id)) other.excludes = [...(other.excludes ?? []), v.id];
    }
  }
  for (const v of vfs) {
    v.ruleTags = buildVfTags(v, (id) => byId.get(id)?.name ?? id);
    v.houseIds = vfHouses(v);
  }

  const spells = [...RAW_SPELLS, ...custom.spells];
  const labVF = [...(labVFJson as unknown as LabVFDef[]), ...HP_LAB_VF, ...LAB_FROM_VF, ...custom.labVirtuesFlaws];
  const hb = [...(hooksBoonsJson as unknown as HookBoonDef[]), ...ALIGNED_AURA_HOOKS, ...custom.hooksBoons].map((h) => ({
    ...h,
    requires: h.requires ?? (/shell keep|tower keep|curtain walls/i.test(h.name) ? 'Castle' : null),
  }));
  const weapons = [...WEAPONS, ...custom.weapons];
  const armor = ARMOR;

  const data: GameData = {
    virtuesFlaws: vfs,
    vfById: new Map(vfs.map((v) => [v.id, v])),
    ruleSections: VF_REFS.sections,
    abilities,
    abilityById: new Map(abilities.map((a) => [a.id, a])),
    spells,
    spellById: new Map(spells.map((s) => [s.id, s])),
    guidelines: guidelinesJson as unknown as GuidelineDef[],
    guidelineNotes: guidelineNotesJson as GameData['guidelineNotes'],
    labVirtuesFlaws: labVF,
    labVFById: new Map(labVF.map((l) => [l.id, l])),
    labFeatures: [...(labFeaturesJson as unknown as LabFeatureDef[]), ...HP_LAB_FEATURES],
    hooksBoons: hb,
    hookBoonById: new Map(hb.map((h) => [h.id, h])),
    shapeMaterial: [...(shapeMaterialJson as unknown as ShapeMaterialDef[]), ...HP_SHAPE_MATERIAL, ...custom.shapeMaterial],
    weapons,
    weaponById: new Map(weapons.map((w) => [w.id, w])),
    armor,
    armorById: new Map(armor.map((a) => [a.id, a])),
    armorExtras: ARMOR_EXTRAS,
    isBookEnabled,
    inBooks,
  };
  cache.set(key, data);
  return data;
}

export function abilityTypeOf(data: GameData, abilityId: string): AbilityType {
  if (isLanguageAbility(abilityId)) return abilityId === 'dead-language' ? 'Academic' : 'General';
  return data.abilityById.get(abilityId)?.type ?? 'General';
}

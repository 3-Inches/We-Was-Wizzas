// Weapons and armor: the core book's tables (generated/weapons.json, armor.json, from the Definitive
// Edition's Weapon and Armor Tables), with Lords of Men's Supplement: Arms & Armor (LoM line 5858;
// generated/armsLoM.json) added. Where a weapon is in both, the core book's statistics stand (it is the
// later printing); Lords of Men adds its damage types, damage levels and period, and its new weapons.

import weaponsJson from "./generated/weapons.json";
import armorJson from "./generated/armor.json";
import lomJson from "./generated/armsLoM.json";
import type {
  ArmorDef,
  ArmorExtraDef,
  ArmorOutfit,
  ArmsPeriod,
  WeaponDef,
} from "./types";

interface LomWeaponRow {
  name: string;
  kind: "melee" | "missile";
  ability: string;
  init: number | null;
  atk: number | null;
  dfn: number | null;
  dam: number | null;
  noStrength?: boolean;
  range?: number | null;
  str: number | null;
  load: number | null;
  cost: string;
  avail: string;
  types: string[];
  damageLevels: number | null;
  note: string;
  line: number;
}
type Outfits = Record<ArmorOutfit, { prot: number; load: number } | null>;
interface LomJson {
  weapons: LomWeaponRow[];
  bodyArmor: ({ name: string; line: number } & Outfits)[];
  extras: {
    name: string;
    prot: number;
    load: number;
    cost: string;
    greaves: boolean;
    line: number;
  }[];
}
const LOM = lomJson as unknown as LomJson;

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/** Lords of Men's Ability column to the Ability's name. No Fifth Edition book defines a Crossbow Ability:
 * The Lion and the Lily's crossbowman has "Bows 5+2 (crossbow)" (LaL line 2845). */
const ABILITY: Record<string, string> = {
  Brawl: "Brawl",
  Single: "Single Weapon",
  Great: "Great Weapon",
  Thrown: "Thrown Weapon",
  Bow: "Bows",
  Crossbow: "Bows",
};

/** Lords of Men's names for weapons the core table names otherwise. */
const SAME_AS: Record<string, string> = {
  "melee:Unarmed": "fist",
  "melee:Spear": "spear-short",
  // "Bow: This is a new, concise name for a short bow" (LoM line 6001)
  "missile:Bow": "bow-short-missile",
};

export const lomWeaponId = (r: { name: string; kind: "melee" | "missile" }) =>
  SAME_AS[`${r.kind}:${r.name}`] ??
  slug(r.name) + (r.kind === "missile" ? "-missile" : "");

const COST: Record<string, string> = {
  "Inexp.": "Inexp.",
  "Std.": "Std.",
  "Exp.": "Exp.",
  Inexpensive: "Inexp.",
  Standard: "Std.",
  Expensive: "Exp.",
};
const period = (a: string): ArmsPeriod =>
  ["Ancient", "Early", "High", "Late"].includes(a) ? (a as ArmsPeriod) : "All";

function lomOf(r: LomWeaponRow): NonNullable<WeaponDef["lom"]> {
  return {
    line: r.line,
    types: r.types.filter(
      (t): t is "C" | "P" | "S" => t === "C" || t === "P" || t === "S",
    ),
    damageLevels: r.damageLevels,
    avail: period(r.avail),
  };
}

const CORE_WEAPONS = weaponsJson as unknown as WeaponDef[];
const coreIds = new Set(CORE_WEAPONS.map((w) => w.id));
const lomById = new Map(LOM.weapons.map((r) => [lomWeaponId(r), r]));

/** The bastard sword is described but not in the table (LoM line 6021): "If used two-handed, treat it as a
 * great sword. If used one handed, its Str and Load remain at +1 and 2, respectively, but all its other
 * statistics are those of a long sword." */
function bastardSword(): WeaponDef[] {
  const long = CORE_WEAPONS.find((w) => w.id === "sword-long")!;
  const great = CORE_WEAPONS.find((w) => w.id === "sword-great")!;
  const lom = (w: WeaponDef) => ({
    ...lomOf(lomById.get(w.id)!),
    line: 6021,
    avail: "Late" as const,
  });
  return [
    {
      ...long,
      id: "sword-bastard-one-handed",
      name: "Sword, Bastard (one hand)",
      str: great.str,
      load: great.load,
      book: "LoM",
      lom: lom(long),
    },
    {
      ...great,
      id: "sword-bastard-two-handed",
      name: "Sword, Bastard (two hands)",
      book: "LoM",
      lom: lom(great),
    },
  ];
}

/** The weapons of both tables: the core book's with Lords of Men's columns, then Lords of Men's new ones. */
export const WEAPONS: WeaponDef[] = [
  ...CORE_WEAPONS.map((w) => {
    const r = lomById.get(w.id);
    return r ? { ...w, lom: lomOf(r) } : w;
  }),
  ...LOM.weapons
    .filter((r) => !coreIds.has(lomWeaponId(r)))
    .map(
      (r): WeaponDef => ({
        id: lomWeaponId(r),
        name: r.name,
        kind: r.kind,
        ability: ABILITY[r.ability] ?? r.ability,
        init: r.init ?? (r.name.startsWith("Shield") ? 0 : null),
        atk: r.atk ?? (r.name.startsWith("Shield") ? 0 : null),
        dfn: r.dfn,
        dam: r.dam ?? (r.name.startsWith("Shield") ? 0 : null),
        str: r.str,
        load: r.load,
        ...(r.kind === "missile" ? { range: r.range ?? null } : {}),
        cost: COST[r.cost] ?? r.cost,
        lom: lomOf(r),
        book: "LoM",
        ...(r.ability === "Crossbow" ? { crossbow: true } : {}),
        ...(r.name === "Shield, Infantry" ? { onFootOnly: true } : {}),
      }),
    ),
  ...bastardSword(),
];

/**
 * Where Lords of Men's consolidated table prints a core weapon otherwise than the core book. The core book's
 * numbers are kept; the test checks this list is all of them, so a new difference is seen.
 */
export const LOM_DIFFERS: Record<string, string> = {
  cudgel: "Dam: LoM +2, core +7",
  warhammer: "Cost: LoM Inexp., core Std.",
  "bow-short-missile": "Load: LoM 1, core 2",
  "axe-throwing-missile": "Atk and Dfn: LoM +0 and +2, core +2 and +0",
};

/** Materials of the Expanded Armor Table (LoM line 6029): which are inexpensive, standard, expensive. */
const MATERIAL_COST: Record<string, string> = {
  Padded: "Inexp.",
  "Boiled Leather": "Inexp.",
  Reinforced: "Std.",
  "Rigid Scale": "Std.",
  "Metal Scale": "Std.",
  Mail: "Exp.",
  Plate: "Exp.",
  "Plate and Mail": "Exp.",
};

/** Outfittings not in use in 1220 (LoM lines 6074-6075): the plate cuirass is ancient ("by the early Middle Ages,
 * all-plate harness fell out of use"); full plate is "late-medieval, Gothic style plate (c. 1400)"; plate worn
 * with mail was "not common until about 1300". */
const OUTFIT_PERIOD: Record<string, Partial<Record<ArmorOutfit, ArmsPeriod>>> = {
  Plate: { cuirass: "Ancient", full: "Late" },
  "Plate and Mail": { cuirass: "Late", haubergeon: "Late", hauberk: "Late", full: "Late" },
};

const ceil = (x: number | undefined | null) =>
  x == null ? null : Math.ceil(x);

/** Lords of Men's armor materials, as armor a character can wear. partial/full are the hauberk and full rows,
 * for the places that read only those (the outfitting chosen is used where the sheet has one). */
export const LOM_ARMOR: ArmorDef[] = LOM.bodyArmor.map((a) => {
  const outfits: Outfits = {
    cuirass: a.cuirass,
    haubergeon: a.haubergeon,
    hauberk: a.hauberk,
    full: a.full,
  };
  const partial = a.hauberk ?? a.cuirass;
  return {
    id: "lom-" + slug(a.name),
    name: a.name,
    partialProt: ceil(partial?.prot),
    partialLoad: ceil(partial?.load),
    fullProt: ceil(a.full?.prot),
    fullLoad: ceil(a.full?.load),
    cost: MATERIAL_COST[a.name] ?? "Std.",
    outfits,
    book: "LoM",
    line: a.line,
    ...(OUTFIT_PERIOD[a.name] ? { outfitPeriod: OUTFIT_PERIOD[a.name] } : {}),
  };
});

export const ARMOR: ArmorDef[] = [
  ...(armorJson as unknown as ArmorDef[]),
  ...LOM_ARMOR,
];

/** Surcoats and greaves (LoM line 6096). Plate-and-mail jambes are late medieval only (the Helmets table's
 * repeat of these rows, LoM line 6116). */
export const ARMOR_EXTRAS: ArmorExtraDef[] = LOM.extras.map((x) => ({
  id: slug(x.name),
  name: x.name,
  prot: x.prot,
  load: x.load,
  cost: COST[x.cost] ?? x.cost,
  greaves: x.greaves,
  line: x.line,
  avail: x.name === "Plate-and-mail jambes" ? "Late" : "All",
}));

export const OUTFIT_NAMES: Record<ArmorOutfit, string> = {
  cuirass: "Cuirass or jerkin",
  haubergeon: "Haubergeon",
  hauberk: "Hauberk",
  full: "Full",
};

/** The four periods of Equipment Availability (LoM line 5864), in the words of the toolkit. */
export const PERIOD_NAMES: Record<ArmsPeriod, string> = {
  All: "every period",
  Ancient: "ancient (to about 480)",
  Early: "early medieval (6th to 10th centuries)",
  High: "high medieval (11th to 13th centuries)",
  Late: "late medieval (14th century on)",
};

export const TYPE_NAMES: Record<"C" | "P" | "S", string> = {
  C: "crushing",
  P: "piercing",
  S: "slashing",
};

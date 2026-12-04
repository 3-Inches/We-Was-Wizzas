// Arms and armor beyond the core tables: Lords of Men's Supplement: Arms & Armor (LoM line 5858).
// Quality, stone and blunted weapons, crossbows, untrained use, the expanded armor and its outfittings,
// and the three options (the other end, the clash of weapons, fighting without a helmet).

import type { ArmorOutfit, GameData, WeaponDef } from "../data";
import { OUTFIT_NAMES } from "../data/arms";
import type { Character } from "./types";
import type { ItemQuality } from "./workshop";

type Equipment = Character["equipment"];

// ---------------------------------------------------------------- quality

/**
 * The quality a loadout's number stands for: −1 shoddy, 0 (or none) standard, 1 superior, 2 or more
 * excellent, whose bonus is the number ("+2, +3, or even higher", LoM line 5884).
 */
export const qualityName = (q?: number): ItemQuality =>
  !q ? "standard" : q < 0 ? "shoddy" : q === 1 ? "superior" : "excellent";

/**
 * Quality's bonus to a weapon (LoM line 5882): "Superior weapons have a +1 bonus to Attack ... For weapons,
 * the [excellent] bonus applies to both Attack and Defense rolls." A shield's goes to Defense.
 */
export function weaponQuality(q?: number): { atk: number; dfn: number } {
  if (!q || q < 0) return { atk: 0, dfn: 0 };
  return q === 1 ? { atk: 1, dfn: 0 } : { atk: q, dfn: q };
}
export const shieldQuality = (q?: number): number => (!q || q < 0 ? 0 : q);
/** "Superior armor grants +1 to Protection"; excellent, its bonus (LoM line 5882). */
export const armorQuality = (q?: number): number => (!q || q < 0 ? 0 : q);

// ---------------------------------------------------------------- damage

/** Whether a weapon can be blunted: "Slashing and piercing weapons may be blunted" (LoM line 5894). */
export const canBlunt = (w: WeaponDef) =>
  !!w.lom?.types.some((t) => t === "P" || t === "S");

/**
 * The weapon's Damage modifier as made (LoM line 5892): stone, "Subtract 2 from their Damage modifiers, to
 * a minimum Damage modifier of +1" (a modifier already below +1 is left as it is); blunted, "Subtract 3 ...
 * This can reduce the Damage modifier below zero."
 */
export function damageModifier(
  w: WeaponDef,
  make?: "stone" | "blunted",
): number | null {
  if (w.dam === null) return null;
  if (make === "stone") return Math.max(Math.min(w.dam, 1), w.dam - 2);
  if (make === "blunted" && canBlunt(w)) return w.dam - 3;
  return w.dam;
}

/** "The user's Strength does not add to Damage for crossbows" (LoM line 5987). */
export const damageTotal = (
  str: number,
  w: WeaponDef,
  make?: "stone" | "blunted",
): number | null => {
  const m = damageModifier(w, make);
  return m === null ? null : (w.crossbow ? 0 : str) + m;
};

/** "Apply a –1 Attack penalty if it is used to deal its other damage type" (LoM line 5900): the option, for a
 * weapon with two types used for the one listed second. */
export const otherEndPenalty = (w: WeaponDef, type?: "C" | "P" | "S") =>
  type && (w.lom?.types.length ?? 0) > 1 && type !== w.lom!.types[0] ? -1 : 0;

// ---------------------------------------------------------------- botch dice

/**
 * Untrained use (DE line 7212, LoM line 6048): with no experience in the weapon's Ability a character uses it
 * at zero "but rolling three extra botch dice"; "A character who has placed a single experience point into
 * an Ability may use it ... with no extra botch dice". Crossbows are the exception: "The usual three extra
 * botch dice for untrained Ability use do not apply to crossbows" (LoM line 5985).
 */
export function untrainedDice(
  ability?: { effectiveXp: number; score: number },
  w?: WeaponDef,
): number {
  if (w?.crossbow) return 0;
  return !ability || (ability.effectiveXp <= 0 && ability.score <= 0) ? 3 : 0;
}

/** Whether they wear a helmet: as chosen, else when they wear armor (the core book's armors include one, DE line 17028). */
export const wearsHelmet = (eq: Equipment) =>
  eq.helmet ?? (!!eq.armorId && eq.armorCoverage !== "none");

/** The option (LoM line 6132): "add an extra botch die to melee Defense (and Evasion) rolls for any character so
 * foolish as to fight without head protection." */
export const noHelmetDice = (eq: Equipment, on: boolean) =>
  on && !wearsHelmet(eq) ? 1 : 0;

// ---------------------------------------------------------------- armor

export interface ArmorPart {
  label: string;
  prot: number;
  load: number;
}
export interface ArmorTotal {
  name: string;
  prot: number;
  load: number;
  parts: ArmorPart[];
  /** an outfitting or piece not in wide use before the 14th century (LoM lines 6074-6075, 6116) */
  late: boolean;
  outfit?: ArmorOutfit;
}

/** The outfitting worn of an Expanded Armor Table material: the one chosen, else by the coverage (partial a
 * hauberk, full the full suit), and where the material has none of that kind ("n/a"), its cuirass. */
export function outfitOf(
  eq: Equipment,
  outfits: Record<ArmorOutfit, unknown>,
): ArmorOutfit {
  const want: ArmorOutfit =
    eq.armorCoverage === "full"
      ? "full"
      : eq.armorOutfit && eq.armorOutfit !== "full"
        ? eq.armorOutfit
        : "hauberk";
  return outfits[want] ? want : "cuirass";
}

/**
 * The armor a character wears: its Protection and Load. For a material of Lords of Men's Expanded Armor Table
 * (LoM line 6077) "Add together the Protection and Load of the body armor, helmet, and any surcoat worn.
 * Retain fractions until the end of the calculation and then round up to the next whole number." Greaves
 * "are already included in the full armor listed; don't add them again." Quality adds to Protection.
 */
export function armorOf(eq: Equipment, data: GameData): ArmorTotal | null {
  const a =
    eq.armorId && eq.armorCoverage !== "none"
      ? data.armorById.get(eq.armorId)
      : undefined;
  if (!a) return null;
  const parts: ArmorPart[] = [];
  let late = false;
  let outfit: ArmorOutfit | undefined;
  if (a.outfits) {
    outfit = outfitOf(eq, a.outfits);
    const o = a.outfits[outfit]!;
    parts.push({
      label: `${a.name}, ${OUTFIT_NAMES[outfit].toLowerCase()}`,
      prot: o.prot,
      load: o.load,
    });
    late = !!a.lateOutfits?.includes(outfit);
    for (const id of eq.armorExtras ?? []) {
      const x = data.armorExtras.find((e) => e.id === id);
      if (!x || (x.greaves && outfit === "full")) continue;
      parts.push({ label: x.name, prot: x.prot, load: x.load });
      if (x.avail === "Late") late = true;
    }
  } else {
    const full = eq.armorCoverage === "full" && a.fullProt !== null;
    parts.push({
      label: `${a.name}, ${full ? "full" : "partial"}`,
      prot: (full ? a.fullProt : a.partialProt) ?? 0,
      load: (full ? a.fullLoad : a.partialLoad) ?? 0,
    });
  }
  const q = armorQuality(eq.armorQuality);
  if (q)
    parts.push({
      label: `${qualityName(eq.armorQuality)} quality`,
      prot: q,
      load: 0,
    });
  const sum = (k: "prot" | "load") =>
    Math.ceil(parts.reduce((s, p) => s + p[k], 0) - 1e-9);
  const name = a.outfits
    ? `${a.name} ${OUTFIT_NAMES[outfit!].toLowerCase()}`
    : `${a.name} (${eq.armorCoverage})`;
  return { name, prot: sum("prot"), load: sum("load"), parts, late, outfit };
}

/** Pieces of the Expanded Armor Table worn with this armor: none with the core book's armors, whose partial and
 * full suits already assume their surcoat (LoM line 6122); greaves not with full armor. */
export function extrasFor(eq: Equipment, data: GameData) {
  const a = eq.armorId ? data.armorById.get(eq.armorId) : undefined;
  if (!a?.outfits) return [];
  const full = outfitOf(eq, a.outfits) === "full";
  return data.armorExtras.filter((x) => !(x.greaves && full));
}

// ---------------------------------------------------------------- the clash of weapons

/**
 * The option (LoM line 5969): "Check for weapon breakage whenever the attacker's melee Attack Total exactly
 * equals the defender's Defense Total." Each rolls "Strength + Weapon Ability + a simple die"; "Whoever rolls
 * lower must then roll to see if his weapon breaks." A tie names no one: the book is silent, and they roll again.
 */
export function clashLoser(
  attacker: number,
  defender: number,
): "attacker" | "defender" | "again" {
  return attacker < defender
    ? "attacker"
    : defender < attacker
      ? "defender"
      : "again";
}

/** "Weapon Breakage: stress die + Weapon Ability vs. Ease Factor 9"; for improvised weapons "much higher: 15"
 * (LoM lines 5973, 5977). A failure costs a damage level. */
export const breakageEase = (improvised: boolean) => (improvised ? 15 : 9);

/**
 * A weapon's or shield's damage levels under the option: the table's (LoM line 5975: "Most weapons and shields
 * have two damage levels ... spears and lances ... only one"). Quality changes them as City & Guild's do (its
 * standard item has two levels, superior three, excellent four): a superior or excellent item gains the same
 * steps over the table's count. A shoddy item is "destroyed after failing a single stress check" (LoM line 5880).
 */
export function clashLevels(w: WeaponDef, q?: number): number | null {
  const base = w.lom?.damageLevels;
  if (base == null) return null;
  const quality = qualityName(q);
  if (quality === "shoddy") return 1;
  return base + (quality === "superior" ? 1 : quality === "excellent" ? 2 : 0);
}

// ---------------------------------------------------------------- what the saga offers

/** Weapons the saga's books offer: Lords of Men's own only when the saga uses that book. */
export const offeredWeapons = (data: GameData) =>
  data.weapons.filter((w) => w.book !== "LoM" || data.isBookEnabled("LoM"));
export const offeredArmor = (data: GameData) =>
  data.armor.filter((a) => a.book !== "LoM" || data.isBookEnabled("LoM"));

// The armor and weapon choices of Lords of Men's Supplement: Arms & Armor (LoM line 5858), for the
// equipment editor: the expanded armor, its outfittings, surcoat and greaves, a helmet, and quality.

import type { ArmorOutfit, ArmsPeriod, GameData, HelmetKind, WeaponDef } from "../../data";
import { OUTFIT_NAMES, PERIOD_NAMES } from "../../data/arms";
import {
  armorOf,
  canBlunt,
  canStone,
  extrasFor,
  helmetOf,
  offeredArmor,
} from "../../engine/arms";
import type { Character, WeaponLoadout } from "../../engine/types";
import { Field, Total } from "../kit";

type Eq = Character["equipment"];
type Update = (fn: (x: Character) => void) => void;

const QUALITIES: [number, string][] = [
  [-1, "shoddy"],
  [0, "standard"],
  [1, "superior"],
  [2, "excellent +2"],
  [3, "excellent +3"],
];

/** A quality as the book names it (LoM line 5876): −1 shoddy, 1 superior, 2 or more excellent with that bonus. */
export function QualitySelect({
  value,
  onChange,
  label,
}: {
  value?: number;
  onChange: (q: number | undefined) => void;
  label: string;
}) {
  const v = value ?? 0;
  return (
    <select
      value={v}
      aria-label={label}
      onChange={(e) => onChange(Number(e.target.value) || undefined)}
    >
      {QUALITIES.map(([q, n]) => (
        <option key={q} value={q}>
          {n}
        </option>
      ))}
      {v > 3 && <option value={v}>excellent +{v}</option>}
    </select>
  );
}

/** " — late medieval" after a weapon not yet in use in 1220. A weapon's Avail is the period "in which the weapon
 * first came into widespread use" (LoM line 5864), so an ancient or early one is still in use. */
export const periodNote = (avail?: string) =>
  avail === "Late" ? ` — ${outOfPeriod("Late")}` : "";

/** An outfitting's period, when it is not in use in 1220: ancient (out of use since) or late medieval (LoM line 6074). */
export const outOfPeriod = (p?: ArmsPeriod) =>
  p === "Ancient" || p === "Late" ? PERIOD_NAMES[p].replace(/ \(.*/, "") : "";

export const weaponLabel = (w: WeaponDef) =>
  `${w.name} (${w.ability})${periodNote(w.lom?.avail)}`;

/** Weapon options: the core book's, then Lords of Men's new ones in a group of their own. */
export function WeaponOptions({ list }: { list: WeaponDef[] }) {
  const core = list.filter((w) => w.book !== "LoM");
  const lom = list.filter((w) => w.book === "LoM");
  const opt = (w: WeaponDef) => (
    <option key={w.id} value={w.id}>
      {weaponLabel(w)}
    </option>
  );
  return (
    <>
      {core.map(opt)}
      {lom.length > 0 && (
        <optgroup label="Lords of Men">{lom.map(opt)}</optgroup>
      )}
    </>
  );
}

/** Quality and make of one weapon, and its shield's quality (Lords of Men only). */
export function WeaponMake({
  w,
  def,
  shield,
  set,
}: {
  w: WeaponLoadout;
  def?: WeaponDef;
  shield?: WeaponDef;
  set: (fn: (lo: WeaponLoadout) => void) => void;
}) {
  if (!def) return null;
  return (
    <div className="row small" style={{ marginBottom: 6, gap: 6 }}>
      <QualitySelect
        label={`${def.name}: quality`}
        value={w.quality}
        onChange={(q) => set((lo) => void (lo.quality = q))}
      />
      <select
        aria-label={`${def.name}: made of`}
        value={w.make ?? ""}
        onChange={(e) =>
          set(
            (lo) =>
              void (lo.make = (e.target.value ||
                undefined) as WeaponLoadout["make"]),
          )
        }
      >
        <option value="">metal</option>
        {(canStone(def) || w.make === "stone") && (
          <option value="stone">stone (−2 Damage)</option>
        )}
        {(canBlunt(def) || w.make === "blunted") && (
          <option value="blunted">blunted (−3 Damage)</option>
        )}
      </select>
      {shield && (
        <span className="inline">
          shield:{" "}
          <QualitySelect
            label={`${shield.name}: quality`}
            value={w.shieldQuality}
            onChange={(q) => set((lo) => void (lo.shieldQuality = q))}
          />
        </span>
      )}
    </div>
  );
}

/** The armor: the core book's, or a material of the Expanded Armor Table with its outfitting and pieces. */
export function ArmorFields({
  c,
  data,
  update,
  lom,
}: {
  c: Character;
  data: GameData;
  update: Update;
  lom: boolean;
}) {
  const eq = c.equipment;
  const a = eq.armorId ? data.armorById.get(eq.armorId) : undefined;
  const list = offeredArmor(data);
  if (a && !list.includes(a)) list.push(a);
  const core = list.filter((x) => !x.outfits);
  const expanded = list.filter((x) => x.outfits);
  const worn = armorOf(eq, data);
  const setArmor = (id: string) =>
    update((x) => {
      const e = x.equipment;
      e.armorId = id || undefined;
      if (!id) e.armorCoverage = "none";
      else if (e.armorCoverage === "none") e.armorCoverage = "partial";
      const next = data.armorById.get(id);
      if (!next?.outfits) delete e.armorOutfit;
      else if (e.armorCoverage === "full" && !next.outfits.full)
        e.armorCoverage = "partial";
      if (!next?.outfits) delete e.armorExtras;
    });
  const setOutfit = (o: ArmorOutfit) =>
    update((x) => {
      x.equipment.armorOutfit = o;
      x.equipment.armorCoverage = o === "full" ? "full" : "partial";
      if (o === "full")
        x.equipment.armorExtras = x.equipment.armorExtras?.filter(
          (id) => !data.armorExtras.find((p) => p.id === id)?.greaves,
        );
    });
  return (
    <>
      <Field label="Armor">
        <div className="row">
          <select
            value={eq.armorId ?? ""}
            onChange={(e) => setArmor(e.target.value)}
            aria-label="Armor"
          >
            <option value="">No armor</option>
            {core.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name} ({x.cost})
              </option>
            ))}
            {expanded.length > 0 && (
              <optgroup label="Lords of Men: by material">
                {expanded.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name} ({x.cost})
                  </option>
                ))}
              </optgroup>
            )}
          </select>
          {a?.outfits ? (
            <select
              value={worn?.outfit ?? "hauberk"}
              onChange={(e) => setOutfit(e.target.value as ArmorOutfit)}
              aria-label="Outfitting"
            >
              {(Object.keys(OUTFIT_NAMES) as ArmorOutfit[])
                .filter((o) => a.outfits![o])
                .map((o) => (
                  <option key={o} value={o}>
                    {OUTFIT_NAMES[o].toLowerCase()}
                    {outOfPeriod(a.outfitPeriod?.[o]) &&
                      ` — ${outOfPeriod(a.outfitPeriod?.[o])}`}
                  </option>
                ))}
            </select>
          ) : (
            <select
              value={eq.armorCoverage}
              onChange={(e) =>
                update(
                  (x) =>
                    void (x.equipment.armorCoverage = e.target
                      .value as Eq["armorCoverage"]),
                )
              }
              aria-label="Coverage"
            >
              <option value="none">—</option>
              <option value="partial">partial</option>
              <option value="full">full</option>
            </select>
          )}
          {lom && a && (
            <QualitySelect
              label="Armor quality"
              value={eq.armorQuality}
              onChange={(q) =>
                update((x) => void (x.equipment.armorQuality = q))
              }
            />
          )}
        </div>
      </Field>
      {lom && (
        <div className="row small" style={{ gap: 10, flexWrap: "wrap" }}>
          {extrasFor(eq, data).map((p) => (
            <label key={p.id}>
              <input
                type="checkbox"
                checked={!!eq.armorExtras?.includes(p.id)}
                onChange={(e) =>
                  update(
                    (x) =>
                      void (x.equipment.armorExtras = e.target.checked
                        ? [...(x.equipment.armorExtras ?? []), p.id]
                        : (x.equipment.armorExtras ?? []).filter(
                            (id) => id !== p.id,
                          )),
                  )
                }
              />{" "}
              {p.name} ({p.cost}
              {p.avail === "Late" ? ", late medieval" : ""})
            </label>
          ))}
          <label title="Lords of Men: helmets “don't add much” to Protection, and “iron caps and mail coifs don't add appreciably to Protection at all” (LoM line 6130). A closed helm adds +0.5 and Load 0.5 to its armor, the toolkit's reading.">
            Helmet{" "}
            <select
              aria-label="Helmet"
              value={helmetOf(eq)}
              onChange={(e) =>
                update(
                  (x) =>
                    void (x.equipment.helmet = e.target.value as HelmetKind),
                )
              }
            >
              <option value="none">none</option>
              <option value="open">open helmet, cap or coif</option>
              <option value="closed">closed helm</option>
            </select>
          </label>
        </div>
      )}
      {worn && a?.outfits && (
        <div className="small muted">
          Protection{" "}
          <Total
            value={`+${worn.prot}`}
            parts={worn.parts.map((p) => ({ label: p.label, value: p.prot }))}
            notes={["Fractions kept, then rounded up (Lords of Men)."]}
          />
          , Load{" "}
          <Total
            value={worn.load}
            parts={worn.parts
              .filter((p) => p.load)
              .map((p) => ({ label: p.label, value: p.load }))}
          />
          {outOfPeriod(worn.period) && (
            <span className="warn-text"> — {outOfPeriod(worn.period)}</span>
          )}
        </div>
      )}
    </>
  );
}

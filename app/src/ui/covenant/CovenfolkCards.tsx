// Cards on the Covenfolk page for what goes beyond the head count: soldiers from the Residents Boons,
// what the covenant spends every year besides upkeep (Redcap visits, feast days, guests), how its
// covenfolk are organized and who counts among its inhabitants, the Guild Hook, and craft magic
// cast in place of craftsmen (Covenants ch.2, ch.4, ch.5; DE; Grogs; City & Guild).

import { craftsmanSaving } from '../../engine/covenantRules';
import { memberCraft } from '../../engine/covenant';
import { ResultLog } from '../play';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { R } from '../routes';
import { covenantSoldierGroups, fightingGroups } from '../../engine/battle';
import { ART_NAMES, type Form, type Technique } from '../../data';
import { deriveCharacter } from '../../engine/character/derive';
import {
  CRAFT_GUIDELINES, CRAFT_TASKS, FEAST_CYCLE, ORGANIZATIONS, SOLDIER_KINDS, SOLDIER_KIND_BY_ID, SPAN_CASTS, SPAN_LABEL, YEARLY_EVENTS, craftMagicFigures, guildDemands, guildHookOf,
  newSoldierGroup, soldierBoonsWithoutGroups, soldierKindOf, weaponArmorEstimate, yearlyEventPounds,
} from '../../engine/covenfolk';
import { DURATIONS, RANGES, TARGETS, addMagnitudes, findOpt } from '../../engine/spellDesign';
import type { Covenant, CraftMagicUse, SoldierGroup } from '../../engine/types';
import { useStore } from '../../store/store';
import { applyCovenfolkBoons, applyCovenfolkBoonsToSpecialist, covenfolkBoonLines, takeImmunityFlaw } from '../../engine/covenantBoons';
import { seeded } from '../../engine/generate/random';
import { uid } from '../../util/id';
import { Card, Field, HowItWorks, Stepper } from '../kit';
import { RulesNote } from '../RulesNote';
import type { CovTabProps } from './shared';

export { TurbCard } from './TurbCard'; // the turb's day, in a file of its own

// ------------------------------------------------------------------------------ Soldiers

export function SoldiersCard({ cov, update, dc }: Omit<CovTabProps, 'data'>) {
  const [kind, setKind] = useState('veteran');
  const groups = cov.finances.soldiers ?? [];
  const missing = soldierBoonsWithoutGroups(cov);
  const t = dc.finances.soldiers;
  const setG = (u: string, fn: (g: SoldierGroup) => void) => update((x) => void fn((x.finances.soldiers ?? []).find((g) => g.uid === u)!));
  return (
    <Card title={`Soldiers (${t.people})`} tour="soldiers" fold="cov-soldiers" summary={t.people ? `${t.people} soldiers.` : 'None: a soldier Boon or a Free Choice brings them.'}>
      <RulesNote
        book="Cov"
        line={643}
        endLine={731}
        detail={
          <>
            Soldiers from the Residents Boons and Free Choices: paid soldiers cost a pound a year for each penny a day (Covenants ch.5); those who live at the covenant count as grogs among the
            inhabitants, their horses a point each. List them here rather than under Grogs.
          </>
        }
      >
        Soldiers your Boons bring, and their pay.
      </RulesNote>
      {groups.length === 0 && missing.length === 0 && <div className="small muted">None. A soldier Boon (Veteran Fighters, Crossbowmen, Cavalry…) or a Free Choice brings them.</div>}
      {!cov.living && (
        <div className="small" data-tour="soldiers-army">
          At war, the covenant {fightingGroups(covenantSoldierGroups(cov).groups) > 0 ? 'musters its soldiers by fives and hires mercenaries' : 'hires mercenaries from its treasury'}: <Link to={R.battle(cov.sagaId, { cov: cov.id })}>Game Table › Massed combat ›</Link>
        </div>
      )}
      {groups.map((g) => {
        const k = SOLDIER_KIND_BY_ID.get(g.kind);
        const hb = cov.hooksBoons.find((h) => h.uid === g.hbUid);
        return (
          <div key={g.uid} className="list-row" style={{ flexWrap: 'wrap' }}>
            <select value={g.kind} onChange={(e) => setG(g.uid, (x) => void (x.kind = e.target.value))} title={k?.hint}>
              {SOLDIER_KINDS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
            {hb && <span className="badge info">{hb.name} ({hb.size})</span>}
            <Field label="How many">
              <Stepper value={g.count} min={0} width={40} onChange={(v) => setG(g.uid, (x) => void (x.count = v))} />
            </Field>
            <Field label="Pennies a day each">
              <Stepper value={g.pennies} min={0} width={30} onChange={(v) => setG(g.uid, (x) => void (x.pennies = v))} />
            </Field>
            <Field label="Horses each">
              <Stepper value={g.horses} min={0} max={4} width={30} onChange={(v) => setG(g.uid, (x) => void (x.horses = v))} />
            </Field>
            <Field label="Kit (weapons & armor points each)">
              <Stepper value={g.gear} min={0} step={4} width={40} onChange={(v) => setG(g.uid, (x) => void (x.gear = v))} />
            </Field>
            <label className="inline small" title="Tenants who serve as part of their rent live at home and are not inhabitants">
              <input type="checkbox" checked={g.inhabitants} onChange={(e) => setG(g.uid, (x) => void (x.inhabitants = e.target.checked))} /> live at the covenant
            </label>
            <span className="badge">{g.count * g.pennies} £ a year</span>
            <button className="small ghost" onClick={() => update((x) => void (x.finances.soldiers = (x.finances.soldiers ?? []).filter((y) => y.uid !== g.uid)))}>
              ✕
            </button>
            {k && <div className="small muted" style={{ flexBasis: '100%' }}>{k.hint}</div>}
          </div>
        );
      })}
      <div className="row small" style={{ marginTop: 6 }}>
        {missing.map((h) => (
          <button key={h.uid} className="small" onClick={() => update((x) => void (x.finances.soldiers ??= []).push(newSoldierGroup(soldierKindOf(h.name)!.id, h.size === 'Major' ? 20 : 10, h.uid)))}>
            + {h.size === 'Major' ? 20 : 10} {soldierKindOf(h.name)!.label.toLowerCase()} for {h.name}
          </button>
        ))}
        <select value={kind} onChange={(e) => setKind(e.target.value)}>
          {SOLDIER_KINDS.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>
        <button className="small" onClick={() => update((x) => void (x.finances.soldiers ??= []).push(newSoldierGroup(kind, 6)))}>
          + Add soldiers
        </button>
      </div>
      {t.people > 0 && (
        <p className="small muted" style={{ margin: '6px 0 0' }}>
          {t.inhabitants} live at the covenant, with {t.horses} horses; {t.pennies} £ a year in pay (under Wages); {t.gear} points of weapons and armor.
        </p>
      )}
    </Card>
  );
}

// ------------------------------------------------------------------------------ Weapons and armor

export function GearHelper({ cov, update, dc, data }: CovTabProps) {
  const est = weaponArmorEstimate(cov, dc.members, data);
  return (
    <div className="stack" style={{ gap: 4 }}>
      <span className="row tight">
        <Stepper value={cov.finances.weaponArmorPoints} min={0} step={32} width={56} onChange={(v) => update((x) => void (x.finances.weaponArmorPoints = v))} />
        {est.total !== cov.finances.weaponArmorPoints && (
          <button className="small" title={est.lines.map((l) => `${l.label}: ${l.points}`).join('\n')} onClick={() => update((x) => void (x.finances.weaponArmorPoints = est.total))}>
            = {est.total} worked out
          </button>
        )}
      </span>
      <HowItWorks label="How it is worked out">
        A pound a year for every 320 points (Covenants ch.5). Weapon or shield 1 / 4 / 16, partial armor 2 / 8 / 32, full armor 4 / 16 / 64 (inexpensive / standard / expensive); a ballista
        16, a trebuchet 32. Worked out: {est.lines.map((l) => `${l.label} = ${l.points}`).join('; ') || 'nobody armed yet'}.
        <span className="row tight" style={{ marginTop: 4 }}>
          Stores and siege engines
          <Stepper value={cov.finances.arsenalPoints ?? 0} min={0} step={16} width={46} onChange={(v) => update((x) => void (x.finances.arsenalPoints = v || undefined))} />
        </span>
      </HowItWorks>
    </div>
  );
}

// ------------------------------------------------------------------------------ Each year

export function YearlyCard({ cov, update, dc }: Omit<CovTabProps, 'data'>) {
  const list = cov.finances.yearly ?? [];
  const count = (id: string) => list.find((e) => e.id === id)?.count ?? 0;
  const setCount = (id: string, n: number) =>
    update((x) => {
      const y = (x.finances.yearly ??= []);
      const e = y.find((v) => v.id === id);
      if (e) e.count = n;
      else y.push({ id, count: n });
      x.finances.yearly = y.filter((v) => v.count > 0);
    });
  const total = dc.finances.yearly.reduce((t, e) => t + e.pounds, 0);
  return (
    <Card title={`Each year (${Math.round(total * 10) / 10} £)`} tour="yearly" fold="cov-yearly" summary={`Feasts, guests, festivals and Redcap visits: ${Math.round(total * 10) / 10} £ a year.`}>
      <RulesNote
        book="Cov"
        line={3978}
        endLine={4112}
        detail="From the price list (Covenants ch.5). Unlike Sundry, these stay from year to year. A regular cycle of four or more feast days earns a Loyalty point every year (Covenants ch.4)."
      >
        What the covenant spends each year besides its upkeep: feasts, guests, festivals. It feeds about {dc.finances.people} people.
      </RulesNote>
      <div className="grid grid-2">
        {YEARLY_EVENTS.map((e) => (
          <Field key={e.id} label={e.label} hint={e.hint}>
            <span className="row tight">
              <Stepper value={count(e.id)} min={0} width={36} onChange={(v) => setCount(e.id, v)} />
              <span className="small muted">
                {yearlyEventPounds({ id: e.id, count: count(e.id) }, dc.finances.people)} £{e.id === 'feasts' && count(e.id) >= FEAST_CYCLE ? ' · +1 Loyalty a year' : ''}
              </span>
            </span>
          </Field>
        ))}
      </div>
    </Card>
  );
}

// ------------------------------------------------------------------------------ Organization, who counts, and the Guild Hook

export function OrganizationCard({ cov, update, dc }: Omit<CovTabProps, 'data'>) {
  const org = ORGANIZATIONS.find((x) => x.id === cov.organization);
  const guild = guildHookOf(cov);
  const demands = guildDemands(cov);
  const own = new Set(cov.finances.ownUpkeep ?? []);
  return (
    <Card title="How the covenfolk live" tour="covenfolk-organization" fold="cov-organization" summary={`${org ? org.label : 'No set organization'}${cov.finances.magiLiving ? `; the magi live ${cov.finances.magiLiving === 'pauper' ? 'as covenfolk' : 'as companions'}` : ''}${own.size ? `; ${own.size} pay their own way` : ''}.`}>
      <div className="row">
        <Field label="Organization" hint="DE, The Organization of Covenfolk">
          <select value={cov.organization ?? ''} onChange={(e) => update((x) => void (x.organization = (e.target.value || undefined) as typeof x.organization))}>
            <option value="">— not decided —</option>
            {ORGANIZATIONS.map((x) => (
              <option key={x.id} value={x.id}>
                {x.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Magi live" hint="Covenants ch.5: a poorer life costs fewer points, and earns the Redcaps’ gossip">
          <select value={cov.finances.magiLiving ?? ''} onChange={(e) => update((x) => void (x.finances.magiLiving = (e.target.value || undefined) as typeof x.finances.magiLiving))}>
            <option value="">as magi (full points)</option>
            <option value="impoverished">impoverished (a companion’s points)</option>
            <option value="pauper">as covenfolk (a specialist’s points; companions too)</option>
          </select>
        </Field>
      </div>
      {org && (
        <RulesNote book="DE" line={org.line}>
          {org.text}
        </RulesNote>
      )}
      {dc.members.length > 0 && (
        <details>
          <summary className="small">Members who pay their own upkeep ({own.size})</summary>
          <div className="row small">
            {dc.members.map((m) => (
              <label key={m.id} className="inline" title="Characters of independent means, or who work for one of the covenant's income sources, are not counted (Covenants ch.5)">
                <input
                  type="checkbox"
                  checked={own.has(m.id)}
                  onChange={(e) => update((x) => void (x.finances.ownUpkeep = e.target.checked ? [...(x.finances.ownUpkeep ?? []), m.id] : (x.finances.ownUpkeep ?? []).filter((u) => u !== m.id)))}
                />{' '}
                {m.name || 'Unnamed'}
              </label>
            ))}
          </div>
        </details>
      )}
      {dc.members.some((m) => memberCraft(m)) && (
        <details>
          <summary className="small">Members who make the covenant&apos;s wares ({dc.members.filter((m) => (cov.finances.craftWork ?? []).includes(m.id)).length})</summary>
          <p className="small muted" style={{ margin: '4px 0' }}>
            <i>Covenants</i> counts craftsmen among the covenfolk, so a companion or grog who spends their working seasons making the covenant&apos;s wares is the troupe&apos;s call. Ticked,
            they save as a craftsman does: 1 + half their Craft (the whole of it for a rare craft), up to the craft&apos;s limit. Their working seasons then go to the covenant, not to
            their own workshop. Pay: covenfolk are not paid as such; the Wages line, a penny a week for each point of inhabitants (a companion 3 points, a craftsman 2), is their pocket
            money, and the covenant&apos;s food and roof the rest. Anything more is an allowance from the covenant (Finances, Each year) or their own business.
          </p>
          <div className="row small">
            {dc.members
              .filter((m) => memberCraft(m))
              .map((m) => {
                const best = memberCraft(m)!;
                const on = (cov.finances.craftWork ?? []).includes(m.id);
                return (
                  <label key={m.id} className="inline">
                    <input
                      type="checkbox"
                      checked={on}
                      disabled={own.has(m.id)}
                      onChange={(e) => update((x) => void (x.finances.craftWork = e.target.checked ? [...(x.finances.craftWork ?? []), m.id] : (x.finances.craftWork ?? []).filter((u) => u !== m.id)))}
                    />{' '}
                    {m.name || 'Unnamed'}: {best.name} {best.score} (saves up to {craftsmanSaving(best.score, best.craft.rare)} £)
                    {own.has(m.id) ? ' (pays their own way)' : ''}
                  </label>
                );
              })}
          </div>
        </details>
      )}
      {guild && (
        <div className="stack small" style={{ marginTop: 6 }}>
          <b>The covenfolk’s guild (Guild Hook)</b>
          <span className="muted">
            It can call the covenfolk out together, agitates for better wages, shorter hours and safer work, and keeps funds for the sick, the old, widows and funerals. Its craftsmen hold guild
            ranks (City &amp; Guild ch.3), checked on the craftsmen below.
          </span>
          {demands.length ? <span className="warn-text">It wants: {demands.join('; ')}.</span> : <span className="good-text">Its demands are met.</span>}
          <label className="inline">
            <input type="checkbox" checked={!!guild.active} onChange={(e) => update((x) => void (x.hooksBoons.find((h) => h.uid === guild.uid)!.active = e.target.checked))} /> on strike: laborers
            and craftsmen save nothing until it ends
          </label>
        </div>
      )}
    </Card>
  );
}

// ------------------------------------------------------------------------------ Craft magic

const SPANS: CraftMagicUse['span'][] = ['day', 'month', 'season', 'year'];

export function CraftMagicCard({ cov, update, dc, data }: CovTabProps) {
  const saga = useStore((s) => s.sagas[cov.sagaId]);
  const magi = dc.members.filter((m) => m.type === 'magus');
  const [guide, setGuide] = useState(CRAFT_GUIDELINES[7].id);
  const [range, setRange] = useState('Touch');
  const [duration, setDuration] = useState('Momentary');
  const [target, setTarget] = useState('Group');
  const [extra, setExtra] = useState(0);
  const g = CRAFT_GUIDELINES.find((x) => x.id === guide)!;
  const mags = (findOpt(RANGES, range)?.magnitude ?? 0) + (findOpt(DURATIONS, duration)?.magnitude ?? 0) + (findOpt(TARGETS, target)?.magnitude ?? 0) + extra;
  const level = addMagnitudes(g.base, mags);
  const known = magi.flatMap((m) =>
    m.spells
      .map((s) => ({ m, def: s.spellId ? data.spellById.get(s.spellId) : undefined, s }))
      .filter((x) => x.def && (x.def.technique === 'Re' || x.def.technique === 'Cr') && ['An', 'He', 'Te', 'Aq', 'Ig'].includes(x.def.form) && x.def.level !== null),
  );
  const uses = cov.craftMagic ?? [];
  const add = (u: Omit<CraftMagicUse, 'uid'>) => update((x) => void (x.craftMagic ??= []).push({ uid: uid(), ...u }));
  const setU = (u: string, fn: (x: CraftMagicUse) => void) => update((x) => void fn((x.craftMagic ?? []).find((y) => y.uid === u)!));
  const casterTotals = (id?: string) => {
    const m = magi.find((x) => x.id === id);
    if (!m || !saga) return undefined;
    const d = deriveCharacter(m, data, saga.houseRules);
    const fin = d.abilities.filter((a) => a.abilityId === 'finesse').reduce((t, a) => Math.max(t, a.total), 0);
    return { d, perFinesse: d.characteristics.Per.value + fin, cast: (t: Technique, f: Form) => d.arts[t].score + d.arts[f].score + d.characteristics.Sta.value + dc.aura };
  };
  return (
    <Card title={`Craft magic${uses.length ? ` (${uses.length})` : ''}`} tour="craft-magic" fold="cov-craft-magic" summary={uses.length ? `${uses.length} craft spell${uses.length > 1 ? 's' : ''} at work.` : 'Spells that do the covenant’s craft work, in place of craftsmen.'}>
      <RulesNote
        book="Cov"
        line={2732}
        endLine={2895}
        detail={
          <>
            Rego can do any craftsman’s work from materials at hand, with a Perception + Finesse roll at least 3 above the craft’s Ease Factor: +3 for a month’s work in one casting, +6 a season’s,
            +9 a year’s. Failure makes a mess; a botch hides a flaw. Creo needs no Finesse roll. At the storyguide’s discretion, a spell cast over and over saves a pound a year per magnitude, like a
            device; each casting of a Ritual about five pounds per magnitude (Covenants ch.5).
          </>
        }
      >
        Spells that do a craftsman’s work save the covenant money.
      </RulesNote>
      <div className="row small">
        <Field label="Guideline">
          <select value={guide} onChange={(e) => setGuide(e.target.value)} style={{ maxWidth: 260 }}>
            {CRAFT_GUIDELINES.map((x) => (
              <option key={x.id} value={x.id}>
                {x.technique}
                {x.form} {x.base}: {x.label}
              </option>
            ))}
          </select>
        </Field>
        {(
          [
            ['Range', RANGES, range, setRange],
            ['Duration', DURATIONS, duration, setDuration],
            ['Target', TARGETS, target, setTarget],
          ] as const
        ).map(([label, list, v, setV]) => (
          <Field key={label} label={label}>
            <select value={v} onChange={(e) => setV(e.target.value)}>
              {list
                .filter((o) => !o.requires)
                .map((o) => (
                  <option key={o.name} value={o.name}>
                    {o.name} (+{o.magnitude})
                  </option>
                ))}
            </select>
          </Field>
        ))}
        <Field label="Material and complexity" hint="+1 stone or glass, +2 metal or gems; +1 or +2 for complex work">
          <Stepper value={extra} min={0} max={6} width={30} onChange={setExtra} />
        </Field>
        <span className="badge">
          {g.technique}
          {g.form} {level}
        </span>
        <button
          className="small"
          onClick={() =>
            add({ name: g.label, technique: g.technique, form: g.form, level, taskEase: 6, span: 'day', castsPerYear: SPAN_CASTS.day, noFinesse: g.technique === 'Cr', active: false, casterId: magi[0]?.id })
          }
        >
          + Use it
        </button>
        {known.length > 0 && (
          <select
            value=""
            onChange={(e) => {
              const k = known[Number(e.target.value)];
              if (k?.def) add({ name: k.def.name, technique: k.def.technique, form: k.def.form as Form, level: k.def.level!, taskEase: 6, span: 'day', castsPerYear: SPAN_CASTS.day, noFinesse: k.def.technique === 'Cr', ritual: !!k.def.ritual, active: false, casterId: k.m.id });
            }}
          >
            <option value="">or a spell a magus knows…</option>
            {known.map((k, i) => (
              <option key={i} value={i}>
                {k.m.name}: {k.def!.name} ({k.def!.technique}
                {k.def!.form} {k.def!.level})
              </option>
            ))}
          </select>
        )}
      </div>
      {uses.map((u) => {
        const c = casterTotals(u.casterId);
        const f = craftMagicFigures(u, c?.perFinesse ?? 0);
        const cast = c?.cast(u.technique, u.form);
        return (
          <div key={u.uid} className="list-row" style={{ flexWrap: 'wrap' }}>
            <input value={u.name} style={{ width: 170 }} onChange={(e) => setU(u.uid, (x) => void (x.name = e.target.value))} />
            <span className="badge">
              {u.technique}
              {u.form} {u.level}
            </span>
            <select value={u.casterId ?? ''} onChange={(e) => setU(u.uid, (x) => void (x.casterId = e.target.value || undefined))}>
              <option value="">— caster —</option>
              {magi.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
            {!u.noFinesse && (
              <select value={u.taskEase} title="The mundane craft task" onChange={(e) => setU(u.uid, (x) => void (x.taskEase = Number(e.target.value)))}>
                {CRAFT_TASKS.map((t) => (
                  <option key={t.label} value={t.ease}>
                    {t.label} ({t.ease})
                  </option>
                ))}
              </select>
            )}
            <select value={u.span} onChange={(e) => setU(u.uid, (x) => void ((x.span = e.target.value as CraftMagicUse['span']), (x.castsPerYear = SPAN_CASTS[x.span])))}>
              {SPANS.map((s) => (
                <option key={s} value={s}>
                  {SPAN_LABEL[s]} a casting
                </option>
              ))}
            </select>
            <Field label="Castings a year" hint="A craftsman’s three working seasons: about 180 days, 9 months, 3 seasons or 1 year">
              <Stepper value={u.castsPerYear} min={0} width={44} onChange={(v) => setU(u.uid, (x) => void (x.castsPerYear = v))} />
            </Field>
            <label className="inline small">
              <input type="checkbox" checked={!!u.ritual} onChange={(e) => setU(u.uid, (x) => void (x.ritual = e.target.checked || undefined))} /> Ritual
            </label>
            <label className="inline small" title="Creo draws on the realm of Forms: always at least roughly right">
              <input type="checkbox" checked={!!u.noFinesse} onChange={(e) => setU(u.uid, (x) => void (x.noFinesse = e.target.checked || undefined))} /> no Finesse roll
            </label>
            <label className="inline small" title="Count what it saves in this year's expenditure">
              <input type="checkbox" checked={u.active} onChange={(e) => setU(u.uid, (x) => void (x.active = e.target.checked))} /> in use (saves {u.ritual ? 5 * f.magnitude * u.castsPerYear : f.magnitude} £)
            </label>
            <button className="small ghost" onClick={() => update((x) => void (x.craftMagic = (x.craftMagic ?? []).filter((y) => y.uid !== u.uid)))}>
              ✕
            </button>
            <div className="small" style={{ flexBasis: '100%' }}>
              {u.noFinesse
                ? 'No Finesse roll. '
                : `Perception + Finesse ${f.finesse} + stress die vs ${f.ease}: ${Math.round(f.success * 100)}% success, ${Math.round(f.botch * 1000) / 10}% botch; ${f.rolls} rolls a year — about ${f.failures} spoiled and ${f.botches} hidden flaws. `}
              {cast !== undefined && `Casting Score ${cast} (with aura ${dc.aura}) vs level ${u.level}: ${cast >= u.level ? 'cast without Fatigue' : cast + 10 >= u.level ? 'a Fatigue level unless the die helps' : 'needs a good roll'}. `}
              {ART_NAMES[u.technique]} {ART_NAMES[u.form]}.
            </div>
          </div>
        );
      })}
    </Card>
  );
}

/** What the covenant's Boons and Hooks make of its people (Covenants ch.2), and a way to give it to those already here. */
export function CovenfolkBoonsCard({ cov, update, dc, data }: CovTabProps) {
  const lines = covenfolkBoonLines(cov, data);
  const putCharacter = useStore((s) => s.putCharacter);
  if (!lines.length) return null;
  const grogs = dc.members.filter((m) => m.type === 'grog');
  const giveAll = () => {
    if (!window.confirm(`Give the covenant's ${cov.specialists.length} specialists and craftsmen and ${grogs.length} grogs what its Boons and Hooks give? Undo takes it back.`)) return;
    const rng = seeded(cov.specialists.length * 31 + grogs.length);
    update((x) => void x.specialists.forEach((s) => applyCovenfolkBoonsToSpecialist(s, x, rng, data)));
    for (const g of grogs) {
      const c = structuredClone(g);
      const flaw = takeImmunityFlaw(c, cov, data, rng);
      if (applyCovenfolkBoons(c, cov, data, rng).length || flaw) putCharacter(c);
    }
  };
  return (
    <Card title="What the covenant's Boons and Hooks make of its people" fold="cov-folk-boons" summary={`${lines.length} Boon${lines.length > 1 ? 's' : ''} or Hook${lines.length > 1 ? 's' : ''} shape the covenfolk.`}>
      <ul className="small" style={{ margin: 0, paddingLeft: 18 }}>
        {lines.map((l, i) => (
          <li key={i}>{l}</li>
        ))}
      </ul>
      <div className="row" style={{ marginTop: 6 }}>
        <button className="small" onClick={giveAll}>
          Give it to the people already here
        </button>
        <span className="small muted">Those Quick build makes here get it as they are made; the Residents Boons do not touch the player characters, who buy their own Virtues.</span>
      </div>
    </Card>
  );
}

const MOVES: { key: 'servants' | 'laborers' | 'teamsters' | 'grogs' | 'craftsmen' | 'specialists'; label: string }[] = [
  { key: 'servants', label: 'a servant' },
  { key: 'laborers', label: 'a laborer' },
  { key: 'teamsters', label: 'a teamster' },
  { key: 'grogs', label: 'a grog' },
  { key: 'craftsmen', label: 'a craftsman' },
  { key: 'specialists', label: 'a specialist' },
];

/**
 * The covenant's people coming and going as the years pass (Covenants ch.4: dependents are counted
 * from five years old, and move to another category once they can work; Grogs: covenfolk marry among
 * themselves; the Dumping Ground Hook brings nobles' aged or impaired kin, for favors and a stipend).
 * The counts change, and each change goes on the covenant's log.
 */
export function ComingsCard({ cov, update, year }: Pick<CovTabProps, 'cov' | 'update'> & { year: number }) {
  const [to, setTo] = useState<(typeof MOVES)[number]['key']>('servants');
  const [from, setFrom] = useState<(typeof MOVES)[number]['key']>('grogs');
  const [stipend, setStipend] = useState(0);
  const [msg, setMsg] = useState<string[]>([]);
  const dumping = cov.hooksBoons.some((h) => /dumping ground/i.test(h.name));
  const infants = cov.hooksBoons.find((h) => /^infants$/i.test(h.name));
  const f = cov.covenfolk;
  const label = (k: string) => MOVES.find((m) => m.key === k)?.label ?? k;
  const change = (text: string, fn: (c: Covenant['covenfolk']) => void, pounds = 0) => {
    update((x) => {
      fn(x.covenfolk);
      if (pounds) x.finances.treasury = Math.round((x.finances.treasury + pounds) * 1000) / 1000;
      x.log.push({ uid: uid(), year, text, ...(pounds ? { treasuryDelta: pounds } : {}) });
    });
    setMsg((m) => [text, ...m].slice(0, 6));
  };
  return (
    <Card title={`${cov.name}: comings and goings`} tour="folk-comings" fold="folk-comings" summary={`${f.grogs} grogs, ${f.servants} servants, ${f.laborers} laborers, ${f.teamsters} teamsters, ${f.dependents} dependent${f.dependents === 1 ? '' : 's'}.`}>
      <p className="small muted" style={{ marginTop: 0 }}>
        Dependents are fed and housed but do no useful work: children from five years old (younger ones eat next to nothing), idle spouses, the infirm and the retired. A child old
        enough to work moves to another category (Covenants ch.4). Covenfolk are encouraged to marry among themselves (Grogs).
        {infants ? ` Infants (Hook): ${infants.note || 'the aura touches the covenant’s children'}.` : ''}
      </p>
      <div className="row small" style={{ flexWrap: 'wrap' }}>
        <button className="small" onClick={() => change('A child of the covenfolk turns five, and is counted among the dependents.', (c) => void (c.dependents += 1))}>
          + A child turns five
        </button>
        <span className="row tight">
          <button className="small" disabled={f.dependents < 1} onClick={() => change(`A child of the covenant comes of age and goes to work as ${label(to)}.`, (c) => void ((c.dependents -= 1), (c[to] += 1)))}>
            A child comes of age, as
          </button>
          <select value={to} onChange={(e) => setTo(e.target.value as typeof to)} aria-label="Goes to work as">
            {MOVES.map((m) => (
              <option key={m.key} value={m.key}>
                {m.label}
              </option>
            ))}
          </select>
        </span>
        <span className="row tight">
          <select value={from} onChange={(e) => setFrom(e.target.value as typeof from)} aria-label="Who retires">
            {MOVES.map((m) => (
              <option key={m.key} value={m.key}>
                {m.label}
              </option>
            ))}
          </select>
          <button className="small" disabled={f[from] < 1} onClick={() => change(`${label(from).replace(/^a /, 'A ')} retires, and lives on among the dependents${cov.finances.pension ? ', on a pension' : ''}.`, (c) => void ((c[from] -= 1), (c.dependents += 1)))}>
            retires
          </button>
          <button className="small ghost" disabled={f[from] < 1} onClick={() => change(`${label(from).replace(/^a /, 'A ')} dies, or leaves the covenant.`, (c) => void (c[from] -= 1))}>
            dies or leaves
          </button>
          <button className="small ghost" onClick={() => change(`A newcomer joins the covenant as ${label(from)}.`, (c) => void (c[from] += 1))}>
            + a newcomer
          </button>
        </span>
        <button className="small ghost" disabled={f.dependents < 1} onClick={() => change('A dependent dies, or leaves the covenant.', (c) => void (c.dependents -= 1))}>
          A dependent dies or leaves
        </button>
      </div>
      {dumping && (
        <div className="row small" style={{ marginTop: 6, flexWrap: 'wrap' }}>
          <span>Dumping Ground: a noble sends an aged or impaired relative to be cared for, for favors and a stipend.</span>
          <Field label="Stipend paid now (£)">
            <Stepper value={stipend} min={0} max={200} width={44} onChange={setStipend} />
          </Field>
          <button className="small" onClick={() => change(`A noble's ${Math.random() < 0.75 ? 'aged' : 'impaired'} relative is sent to the covenant to be cared for${stipend ? `, with a stipend of ${stipend} £` : ''} (Dumping Ground).`, (c) => void (c.dependents += 1), stipend)}>
            + A noble&apos;s relative arrives
          </button>
        </div>
      )}
      <ResultLog lines={msg} />
    </Card>
  );
}

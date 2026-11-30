// Folk witches (Hedge Magic, Revised Edition, Chapter Three). On Game Table › Dice › Hedge magic: a power
// used by incantation or fetish against its Ease Factor, a potion drunk, and the Witch Moon that each new
// Warping Score brings. On the Seasons page: a season in the kitchen (a brew of potions, a fetish, a curse
// woven, vis drawn from the aura, a longevity ritual, a familiar bound), its vis from the stores.

import { useState } from 'react';
import { WITCH_CURSES, WITCH_POWERS } from '../../data/hedgeFolkWitch';
import { describeStress, stressDie } from '../../engine/dice';
import {
  firstKitchenWork, healingCost, potionAbility, witchCastingScore, witchMoonMonth,
  witchMoonWound, witchBotchDice, witchPenetration, witchPowers, witchWarping, type KitchenWork,
} from '../../engine/folkWitch';
import { visInPlaces } from '../../engine/vis';
import { bestFirst } from '../../engine/firstChoice';
import type { AuraState } from '../../engine/magic';
import type { WitchThing } from '../../engine/types';
import { warpingScoreFromPoints } from '../../engine/xp';
import { nowOf, owedReaction } from '../../engine/warping';
import { FOLK_APPRENTICESHIP } from '../../engine/character/derive';
import { Card, Field, Stepper, Total } from '../kit';
import type { CharEditor } from '../character/useChar';
import { useSeasonWork, useVisSource } from '../seasonWork';
import { KITCHEN_DEFAULTS, kitchenExposure, kitchenPick, kitchenPlan, kitchenSeasonWork, kitchenTitle, witchEffects, type KitchenChoice } from '../../engine/kitchenWork';
import { characterBotchDice } from '../../engine/botchDice';

function Lines({ lines }: { lines: string[] }) {
  if (!lines.length) return null;
  return (
    <div className="log small" aria-live="polite">
      {lines.map((l, i) => (
        <div key={i}>{l}</div>
      ))}
    </div>
  );
}

const score = (d: NonNullable<CharEditor['d']>, id: string) => d.abilities.filter((a) => a.abilityId === id).reduce((m, a) => Math.max(m, a.total), 0);

const effectsOf = witchEffects;

export function WitchPowerCard({ ed, aura }: { ed: CharEditor; aura: AuraState }) {
  const { c, d, update } = ed;
  const powers = c && d ? witchPowers(c, d).filter((p) => p.methods.some((m) => m !== 'potion')) : [];
  // it opens on her best power (the card checklist)
  const [power, setPower] = useState(bestFirst(powers, (p) => p.score)[0]?.id ?? '');
  const [ei, setEi] = useState(0);
  const [ease, setEase] = useState(9);
  const [vis, setVis] = useState(0);
  const [fatigue, setFatigue] = useState(0);
  const [lines, setLines] = useState<string[]>([]);
  if (!c || !d || !powers.length) return null;
  const p = powers.find((x) => x.id === power) ?? bestFirst(powers, (x) => x.score)[0];
  const def = WITCH_POWERS.find((x) => x.id === p.id)!;
  const effects = effectsOf(p.id);
  // the last choice of the list is a free Ease Factor
  const eff = ei < effects.length ? effects[ei] : undefined;
  const ef = eff?.ease ?? ease;
  const tot = witchCastingScore(c, d, p.id, aura, { vis, fatigue });
  const method = p.methods.filter((m) => m !== 'potion').join(' or ');
  const pen = score(d, 'penetration');
  const cast = () => {
    const r = stressDie(witchBotchDice(c, tot, eff?.vis));
    const botches = r.zero ? r.botches : 0;
    const total = tot.total + r.value;
    const out = [`${p.name} by ${method}: stress die ${describeStress(r)} + ${tot.total} = ${total}, against ${ef}${eff ? ` (${eff.label})` : ''}.`];
    if (botches) out.push(`BOTCH ×${botches}: the effect happens, uncontrolled and not as the witch meant; ${botches} Warping Point${botches === 1 ? '' : 's'}.`);
    else if (total >= ef) out.push(`It works. Penetration ${witchPenetration(total, ef, pen)} (the total + Penetration ${pen} − the Ease Factor).${eff?.vis ? ` It costs ${eff.vis} pawns of ${def.form} vis.` : ''}`);
    else out.push('It fails.');
    let moon: string | undefined;
    update((x) => {
      if (p.id === 'witch-flight' && p.methods.includes('fetish')) x.longTermFatigueLost = Math.min(5, x.longTermFatigueLost + 1 + botches);
      if (fatigue) x.fatigueLost = Math.min(5, x.fatigueLost + fatigue);
      if (botches) moon = witchWarping(x, botches, { ...nowOf(ed.saga), why: `from a botched ${p.name}` });
    });
    if (p.id === 'witch-flight') out.push(`Flying with a fetish costs a long-term Fatigue level${botches ? `, and ${botches} more for the botch` : ''}.`);
    if (moon) out.push(moon);
    setLines(out);
  };
  return (
    <Card title="Use a folk witch power" tour="witch-power" fold="witch-power" summary={`${p.name} by ${method}`}>
      <div className="row">
        <Field label="Power" hint={def.text}>
          <select value={p.id} onChange={(e) => ((setPower(e.target.value)), setEi(0))}>
            {powers.map((x) => (
              <option key={x.id} value={x.id}>{x.name} {x.score}</option>
            ))}
          </select>
        </Field>
        {effects.length > 0 && (
          <Field label="Effect">
            <select value={ei} onChange={(e) => setEi(Number(e.target.value))}>
              {effects.map((x, i) => (
                <option key={x.label} value={i}>{x.label}</option>
              ))}
              <option value={effects.length}>another Ease Factor (the storyguide decides)</option>
            </select>
          </Field>
        )}
        {!eff && (
          <Field label="Ease Factor" hint="The storyguide sets it by how hard the thing is">
            <Stepper value={ease} min={0} max={30} width={36} onChange={setEase} />
          </Field>
        )}
        {d.hasGift && (
          <Field label="Vis" hint={`+1 a pawn of ${def.form} vis, up to the Ability + the effect's own cost; a botch die each, as for each pawn the effect costs. Take it from the purse by hand.`}>
            <Stepper value={vis} min={0} max={p.score + (eff?.vis ?? 0)} width={32} onChange={setVis} />
          </Field>
        )}
        {c.virtues.some((v) => v.defId === 'life-linked-folk-witch-magic') && (
          <Field label="Fatigue levels" hint="Life-Linked Magic: +5 each">
            <Stepper value={fatigue} min={0} max={5} width={32} onChange={setFatigue} />
          </Field>
        )}
      </div>
      {p.id === 'witch-cursing' && <p className="small muted">A curse by fetish is woven over a season in the kitchen (Game Table › Seasons), and rolled in Resolve when that season ends. This card rolls a curse cast otherwise.</p>}
      <p className="small">
        Casting Score <Total value={tot.total} parts={tot.parts} notes={tot.notes} label="Casting Score" /> + stress die against {ef}.
      </p>
      {tot.notes.map((n) => (
        <p key={n} className="small warn-text">{n}</p>
      ))}
      <button onClick={cast} disabled={!!c.folkWitch?.witchMoon}>
        Roll {p.name}
      </button>
      <Lines lines={lines} />
    </Card>
  );
}

const KITCHEN_BUTTONS: Record<KitchenWork, string> = { brew: 'Brew', fetish: 'Make the fetish', curse: 'Weave the curse', vis: 'Draw vis', longevity: 'Make the ritual', familiar: 'Bind the familiar' };
const KITCHEN_LABELS: Record<KitchenWork, string> = { brew: 'brew potions', fetish: 'make a fetish', curse: 'weave a curse', vis: 'draw vis from the aura', longevity: 'a longevity ritual', familiar: 'bind a familiar' };

/** A season in the kitchen, on the Seasons page: its vis from the purse or the covenant's stores, vis drawn put there. */
export function KitchenCard({ ed, aura }: { ed: CharEditor; aura: AuraState }) {
  const { c, d } = ed;
  const sw = useSeasonWork(ed);
  const powers = c && d ? witchPowers(c, d) : [];
  // it opens on the first work she can do with the vis to hand, with her best power for it (the card checklist)
  const [first] = useState(() => (c && d ? firstKitchenWork(c, d, aura, (arts) => Math.max(...Object.values(visInPlaces(c, sw.cov, arts))), (id) => effectsOf(id)[0]?.vis ?? 0) : undefined));
  const [work, setWork] = useState<KitchenWork>(first?.work ?? KITCHEN_DEFAULTS.work);
  const [power, setPower] = useState(first?.power ?? KITCHEN_DEFAULTS.power);
  const [ei, setEi] = useState(KITCHEN_DEFAULTS.ei);
  const [what, setWhat] = useState(KITCHEN_DEFAULTS.what);
  const [labText, setLabText] = useState(KITCHEN_DEFAULTS.labText);
  const [familiar, setFamiliar] = useState(KITCHEN_DEFAULTS.familiar);
  const [size, setSize] = useState(KITCHEN_DEFAULTS.size);
  const [might, setMight] = useState(KITCHEN_DEFAULTS.might);
  const [curse, setCurse] = useState(KITCHEN_DEFAULTS.curse);
  const [target, setTarget] = useState(KITCHEN_DEFAULTS.target);
  const [lines, setLines] = useState<string[]>([]);
  const choice: KitchenChoice = { work, power, ei, what, labText, familiar, size, might, curse, target };
  const pick = c && d ? kitchenPick(c, d, choice) : undefined;
  const w = pick?.w;
  const src = useVisSource(c, sw.cov, pick?.visArts ?? []);
  const dest = useVisSource(c, sw.cov, ['Vi']);
  if (!c || !d || !powers.length || !w || !pick) return null;
  const { works, pickFrom, p } = pick;
  const plan = kitchenPlan(c, d, aura, choice, pick, src, sw.year, sw.season, sw.busy);
  const { fwmt, effects, curse: k, need, why } = plan;
  const doSeason = () => setLines(sw.work(kitchenTitle(w), kitchenExposure(w, p?.id), kitchenSeasonWork(d, choice, pick, plan, src, dest, sw.year, sw.season)));
  return (
    <Card title="A season in the kitchen" tour="witch-kitchen" fold="witch-kitchen" summary={c.folkWitch?.curse ? `A curse of ${c.folkWitch.curse.name} woven, rolled when the season ends` : `Folk Witch Magic Theory ${fwmt}`}>
      <div className="row">
        <Field label="Work">
          <select value={w} onChange={(e) => ((setWork(e.target.value as KitchenWork)), setEi(0))}>
            {works.map((key) => (
              <option key={key} value={key}>{KITCHEN_LABELS[key]}</option>
            ))}
          </select>
        </Field>
        {(w === 'brew' || w === 'fetish') && pickFrom.length > 0 && (
          <Field label="Power">
            <select value={p?.id} onChange={(e) => ((setPower(e.target.value)), setEi(0))}>
              {pickFrom.map((x) => (
                <option key={x.id} value={x.id}>{x.name} {x.score}</option>
              ))}
            </select>
          </Field>
        )}
        {w === 'brew' && effects.length > 0 && (
          <Field label="Effect">
            <select value={ei} onChange={(e) => setEi(Number(e.target.value))}>
              {effects.map((x, i) => (
                <option key={x.label} value={i}>{x.label}</option>
              ))}
            </select>
          </Field>
        )}
        {(w === 'brew' && !effects.length) || w === 'fetish' ? (
          <Field label={p?.id === 'shapeshifter' ? 'The animal' : 'Note'}>
            <input value={what} onChange={(e) => setWhat(e.target.value)} style={{ width: 140 }} />
          </Field>
        ) : null}
        {w === 'curse' && (
          <>
            <Field label="Curse" hint={k.text}>
              <select value={curse} onChange={(e) => setCurse(Number(e.target.value))}>
                {WITCH_CURSES.map((x, i) => (
                  <option key={x.name} value={i}>{x.name} ({x.ease})</option>
                ))}
              </select>
            </Field>
            <Field label="Its target" hint="The witch holds an Arcane Connection to them as the season begins">
              <input value={target} onChange={(e) => setTarget(e.target.value)} placeholder="whom" style={{ width: 140 }} />
            </Field>
          </>
        )}
      </div>
      <div className="row">
        {w === 'brew' && (
          <Field label="A potion Lab Text's level" hint="A literate witch brews as many more doses">
            <Stepper value={labText} min={0} max={20} width={32} onChange={setLabText} />
          </Field>
        )}
        {need > 0 || w === 'brew' ? src.node() : null}
        {w === 'vis' && dest.node(true)}
        {w === 'familiar' && (
          <>
            <Field label="Its Size">
              <Stepper value={size} min={-10} max={5} width={32} onChange={setSize} />
            </Field>
            <Field label="Its Magic Might">
              <Stepper value={might} min={0} max={50} width={32} onChange={setMight} />
            </Field>
          </>
        )}
        <Field label="A familiar's help" hint="Its Intelligence + Folk Witch Magic Theory">
          <Stepper value={familiar} min={0} max={20} width={32} onChange={setFamiliar} />
        </Field>
      </div>
      <p className="small">
        Lab Total <Total value={plan.lt.total} parts={plan.lt.parts} notes={plan.lt.notes} label="Kitchen Lab Total" />. {plan.text} {src.line(need)}
      </p>
      <button onClick={doSeason} disabled={!!why}>
        {KITCHEN_BUTTONS[w]} (a season)
      </button>
      {why && <span className="small muted"> {why}</span>}
      <Lines lines={lines} />
    </Card>
  );
}

export function WitchThingsCard({ ed }: { ed: CharEditor }) {
  const { c, update } = ed;
  const [lines, setLines] = useState<string[]>([]);
  const things = c?.folkWitch?.things ?? [];
  if (!c || !things.length) return null;
  const drink = (t: WitchThing) => {
    const r = stressDie(characterBotchDice(c, 1));
    const total = (t.potency ?? 0) + r.value;
    const pa = potionAbility(t.potency ?? 0);
    const out = [`${t.name}: Brew Potency ${t.potency} + stress die ${describeStress(r)} = ${total}${r.zero && r.botches ? ': BOTCH' : ''}. It must penetrate the drinker's Magic Resistance (no Penetration bonus).`];
    if (['animal-ken', 'second-sight'].includes(t.power)) out.push(`The drinker has the Ability at ${pa.score} for ${pa.days} days.`);
    if (['dowsing', 'witch-flight'].includes(t.power)) out.push(`The drinker has the Ability at ${pa.score} for one ${t.power === 'dowsing' ? 'search' : 'flight'}.`);
    if (t.power === 'shapeshifter') out.push(`The drinker takes the animal's form for ${pa.days} days.`);
    const heal = t.effect?.match(/\((\d+)/);
    if (heal && (t.power === 'witch-healing' || t.power === 'animal-healing')) {
      const h = healingCost(/Fatigue/.test(t.effect ?? '') ? 'fatigue' : 'wound', Number(heal[1]));
      out.push(total >= Number(heal[1]) ? `It heals a ${h?.what ?? 'wound'}, or the worst lesser one.` : 'Too weak to heal.');
    }
    update((x) => void (x.folkWitch = { ...(x.folkWitch ?? {}), things: (x.folkWitch?.things ?? []).flatMap((y) => (y.uid !== t.uid ? [y] : (y.doses ?? 0) > 1 ? [{ ...y, doses: (y.doses ?? 1) - 1 }] : [])) }));
    setLines(out);
  };
  return (
    <Card title="Potions and fetishes" tour="witch-things" fold="witch-things" summary={things.map((t) => (t.kind === 'potion' ? `${t.name} ×${t.doses}` : t.name)).join(' · ')}>
      {things.map((t) => (
        <div key={t.uid} className="row small">
          <b>{t.name}</b>
          {t.kind === 'potion' ? <span>potency {t.potency}, {t.doses} dose{t.doses === 1 ? '' : 's'}</span> : <span>a fetish</span>}
          {t.madeYear ? <span className="muted">made {t.madeYear}{c.virtues.some((v) => v.defId === 'unstable-magic-flaw') ? ', lasts a year and a day' : ''}</span> : null}
          {t.kind === 'potion' && (
            <button className="small" onClick={() => drink(t)}>
              Drink a dose
            </button>
          )}
          <button className="small ghost" aria-label="Remove" onClick={() => update((x) => void (x.folkWitch = { ...(x.folkWitch ?? {}), things: (x.folkWitch?.things ?? []).filter((y) => y.uid !== t.uid) }))}>
            ✕
          </button>
        </div>
      ))}
      <Lines lines={lines} />
    </Card>
  );
}

export function WitchMoonCard({ ed }: { ed: CharEditor }) {
  const { c, d, update } = ed;
  const [lines, setLines] = useState<string[]>([]);
  if (!c || !d) return null;
  const moon = c.folkWitch?.witchMoon;
  const ws = warpingScoreFromPoints(c.warpingPoints);
  const wound = witchMoonWound(c);
  const owed = owedReaction(c, 'witch-moon');
  const month = () => {
    if (!moon) return;
    const r = stressDie(characterBotchDice(c, 1));
    const out: string[] = [];
    update((x) => {
      const m = witchMoonMonth(x, d, r);
      if (!m) return;
      out.push(`Month ${m.months} of the Witch Moon${wound ? `, a ${wound} Wound of fever (a disease)` : ''}: Stamina − Warping Score ${m.base} + stress die ${describeStress(r)} = ${m.total} against 6.`);
      if (m.passed) out.push(`It passes. ${m.outcome.text}`);
      else out.push(`It goes on another month: ${m.add} Warping Point${m.add === 1 ? '' : 's'}${m.botches ? ` (a botch: ${m.botches} more)` : ''}.`);
    });
    setLines(out);
  };
  return (
    <Card title="The Witch Moon" tour="witch-moon" fold="witch-moon" startOpen={!!moon} summary={moon ? `Under the Witch Moon, ${moon.months} month${moon.months === 1 ? '' : 's'} so far` : `Warping Score ${ws}`}>
      <p className="small muted" style={{ marginTop: 0 }}>
        Each time a folk witch&apos;s Warping Score rises, they suffer the Witch Moon in place of Twilight. For at least a month they lose their Supernatural Abilities (potions still work){wound ? ` and suffer a ${wound} Wound of fever` : ''}. At each month&apos;s end, Stamina − Warping Score + stress die against 6 ends it; a failure adds a Warping Point and another month.
      </p>
      {moon ? (
        <>
          {owed && <p className="small" style={{ marginTop: 0 }}>{owed.text}</p>}
          <button onClick={month}>Roll the month&apos;s end</button>
        </>
      ) : (
        <div className="row tight small">
          <span className="muted">It begins by itself when the toolkit adds Warping Points.</span>
          <button className="small ghost" title="When the Warping Score was raised by hand on the sheet" onClick={() => update((x) => void (x.folkWitch = { ...(x.folkWitch ?? {}), witchMoon: { months: 0, warpingScore: ws, pointsGained: 0 } }))}>
            Begin it by hand
          </button>
        </div>
      )}
      <Lines lines={lines} />
    </Card>
  );
}

/** On the sheet: the apprenticeship's years (200 experience points in their place) and the folk witch's things. */
export function FolkWitchSheetCard({ ed }: { ed: CharEditor }) {
  const { c, d, update } = ed;
  if (!c || !d || !c.virtues.some((v) => v.defId === 'folk-witch') || c.type === 'magus') return null;
  const budget = d.budgets.find((b) => b.id === FOLK_APPRENTICESHIP);
  return (
    <Card title="Folk witch" tour="folk-witch-card" fold="folk-witch-card" summary={budget ? `${budget.spent} of ${budget.total} apprenticeship experience spent` : 'A folk witch'}>
      <p className="small muted" style={{ marginTop: 0 }}>
        Adopted by a witch at about ten, a folk witch is apprenticed for about ten years: those years give 200 experience points for any Abilities in place of their later-life experience
        (Well-Trained adds 50, Poorly Trained takes 50). They must take at least one Flaw that limits their magic. Powers, potions and the kitchen are on the Game Table, Dice › Hedge magic.
      </p>
      <div className="row">
        <Field label="Years of apprenticeship">
          <Stepper value={c.folkWitch?.apprenticeYears ?? 10} min={0} max={Math.max(0, c.age - 5)} width={36} onChange={(v) => update((x) => void (x.folkWitch = { ...(x.folkWitch ?? {}), apprenticeYears: v }))} />
        </Field>
        {budget && <span className="small">{budget.spent} of {budget.total} experience spent.</span>}
      </div>
    </Card>
  );
}

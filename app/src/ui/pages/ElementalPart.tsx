// Elementalists (Hedge Magic, Revised Edition, Chapter Two). On Game Table › Dice › Hedge magic:
// Summoning, Controlling and Divining rolled with the Forms chosen (and vis of the element), what the
// total reaches for the type of target, its Fatigue. On the Seasons page: a season's Refining, the
// longevity potion, vis extracted from an aura or moved, a being's Might restored or drained, its vis
// from the purse or the covenant's stores.

import { useState } from 'react';
import { ELEMENTAL_TECHNIQUES, type ElementId, type ElementalTechniqueId, type ElementalType } from '../../data/hedgeElemental';
import { describeStress, stressDie } from '../../engine/dice';
import {
  controlledEmotion, controlledSoak, diviningAid, elementalArts, elementalBotchDice, elementalTotal, elementalVisLimit, THEURGY_REALMS, type MightRelation, summoningNeeds, summoningReach,
} from '../../engine/elementalMagic';
import { REFINING_DEFAULTS, refiningElements, refiningPick, refiningPlan, refiningSeasonWork, refiningTitle, type RefineWork, type RefiningChoice } from '../../engine/refiningWork';
import { useSeasonWork, useVisSource } from '../seasonWork';
import type { AuraState } from '../../engine/magic';
import { Card, Field, Stepper, Total } from '../kit';
import { CHAR_NAMES } from '../../data';
import type { CharEditor } from '../character/useChar';
import { gainWarping, nowOf } from '../../engine/warping';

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

function ElementPicker({ forms, value, onChange }: { forms: { id: ElementId; name: string; score: number }[]; value: ElementId[]; onChange: (v: ElementId[]) => void }) {
  return (
    <div className="row small" role="group" aria-label="Elements">
      <span>Elements:</span>
      {forms.map((f) => (
        <label key={f.id} className="inline">
          <input type="checkbox" checked={value.includes(f.id)} onChange={(e) => onChange(e.target.checked ? [...value, f.id] : value.filter((x) => x !== f.id))} /> {f.name.replace('Elementalist ', '')} {f.score}
        </label>
      ))}
    </div>
  );
}

/** What a rolled total does for a Technique and a type of target. */
function outcome(technique: ElementalTechniqueId, type: ElementalType, total: number, might: number, size: number): string {
  const reach = summoningReach(total);
  if (technique === 'summoning') {
    const need = summoningNeeds(might, size);
    return `${total >= need ? 'It comes' : `Too weak: it needs ${need}`} (the total reaches Might ${reach.might} and Size ${reach.size >= 0 ? '+' : ''}${reach.size}, ${reach.note}). ${type === 'Theurgical' ? 'An elemental is brought into being from the material at hand; it is wild unless held in a prepared container.' : type === 'Philosophical' ? 'The element, or animals of its temperament, come to the elementalist’s reach.' : 'The humors are drawn in or out: a disease cured, a crisis resolved, or a disease caused.'}`;
  }
  if (technique === 'controlling') {
    if (type === 'Medicinal') return `An emotion of the element as a Personality Trait of ±${controlledEmotion(total)}; or a command to a spirit within a body, if the total beats its Might (${might}).`;
    if (type === 'Philosophical') return `+${controlledSoak(total)} Soak against the material while concentrating; an animal of the temperament obeys if the total beats its Might and Size (${summoningNeeds(might, size)}).`;
    return total >= might ? `The being (Might ${might}) carries out one command, or is banished. It must penetrate, unless held in its container (the effect then counts as level 0).` : `Too weak against Might ${might}.`;
  }
  if (technique === 'divining') {
    const sense = `It senses targets up to Size ${reach.size >= 0 ? '+' : ''}${reach.size} within a hundred paces, and vis of the element.`;
    if (type === 'Medicinal') return `${sense} Ministering through a recovery: +${diviningAid(total)} magical aid.`;
    return sense;
  }
  return '';
}

export function ElementalCard({ ed, aura }: { ed: CharEditor; aura: AuraState }) {
  const { c, d, update } = ed;
  const arts = c && d ? elementalArts(c, d) : { techniques: [], forms: [] };
  const rollable = arts.techniques.filter((t) => t.id !== 'refining');
  const [tech, setTech] = useState<ElementalTechniqueId>(rollable[0]?.id ?? 'summoning');
  const [type, setType] = useState<ElementalType | ''>('');
  const [els, setEls] = useState<ElementId[]>(arts.forms[0] ? [arts.forms[0].id] : []);
  const [vis, setVis] = useState(0);
  const [might, setMight] = useState(10);
  const [size, setSize] = useState(0);
  const [lines, setLines] = useState<string[]>([]);
  if (!c || !d || !rollable.length) return null;
  const t = rollable.find((x) => x.id === tech) ?? rollable[0];
  const ty = (type && t.types.includes(type) ? type : t.types[0]) ?? 'Philosophical';
  const def = ELEMENTAL_TECHNIQUES.find((x) => x.id === t.id)!;
  const visMax = elementalVisLimit(d);
  const tot = elementalTotal(c, d, t.id, els, aura, { vis: Math.min(vis, visMax) });
  const roll = () => {
    const r = stressDie(elementalBotchDice(c, tot, vis, visMax));
    const botch = r.zero && r.botches > 0;
    const total = tot.total + r.value;
    const out = [`${t.name} (${ty}): stress die ${describeStress(r)} + ${tot.total} = ${total}.`];
    out.push(botch ? `BOTCH ×${r.botches}: the power runs wild: the target comes without safeguards, something else answers, or the humors are thrown out of balance (sickness or injury).` : outcome(t.id, ty, total, might, size));
    update((x) => {
      if (t.id === 'summoning') x.longTermFatigueLost = Math.min(5, x.longTermFatigueLost + 1);
      if (t.id === 'controlling') x.fatigueLost = Math.min(5, x.fatigueLost + 1);
      if (botch) gainWarping(x, d, { points: r.botches, why: `from a botched ${t.name}`, botch: true, ...nowOf(ed.saga) });
    });
    if (def.cost !== 'no Fatigue') out.push(`Cost: ${def.cost}.`);
    setLines(out);
  };
  return (
    <Card title="Elemental magic" tour="hedge-elemental" fold="hedge-elemental" summary={`${t.name} (${ty}), ${els.length ? els.join(' + ') : 'no element'}`}>
      <div className="row">
        <Field label="Technique" hint={def.text}>
          <select value={t.id} onChange={(e) => ((setTech(e.target.value as ElementalTechniqueId)), setType(''))}>
            {rollable.map((x) => (
              <option key={x.id} value={x.id}>{x.name} {x.score}</option>
            ))}
          </select>
        </Field>
        <Field label="Type of target">
          <select value={ty} onChange={(e) => setType(e.target.value as ElementalType)}>
            {(t.types.length ? t.types : ['Philosophical' as const]).map((x) => (
              <option key={x} value={x}>{x}: {TYPE_GLOSS[x]}</option>
            ))}
          </select>
        </Field>
        <Field label="Vis" hint={`+2 a pawn of the element's vis (Aquam, Auram, Ignem, Terram), up to ${visMax} (the four Forms); a botch die each. Take it from the purse by hand.`}>
          <Stepper value={Math.min(vis, visMax)} min={0} max={visMax} width={32} onChange={setVis} />
        </Field>
      </div>
      <ElementPicker forms={arts.forms} value={els} onChange={setEls} />
      {t.id !== 'divining' && (
        <div className="row">
          <Field label="The target's Might" hint="0 for a thing without Might">
            <Stepper value={might} min={0} max={100} width={36} onChange={setMight} />
          </Field>
          {(t.id === 'summoning' || ty === 'Philosophical') && (
            <Field label="Its Size">
              <Stepper value={size} min={-21} max={21} width={36} onChange={setSize} />
            </Field>
          )}
        </div>
      )}
      <p className="small">
        Total <Total value={tot.total} parts={tot.parts} label={`${t.name} total`} /> + stress die. Cost: {def.cost}.
        {t.id === 'summoning' ? ` Needs ${summoningNeeds(might, size)} for Might ${might} and Size ${size}.` : ''}
      </p>
      <button onClick={roll} disabled={!els.length}>
        Roll {t.name}
      </button>
      <Lines lines={lines} />
    </Card>
  );
}

/** What each type of elemental magic works on (HMRE, Elementalists). */
const TYPE_GLOSS: Record<ElementalType, string> = { Medicinal: 'bodies and their humors', Philosophical: 'natural things and animals', Theurgical: 'elemental spirits' };

/** A season of Refining, on the Seasons page: its vis from the purse or the covenant's stores, vis drawn or moved put there. The work is the engine's (refiningWork.ts), which the clock does too for a living covenant's people. */
export function RefiningCard({ ed, aura }: { ed: CharEditor; aura: AuraState }) {
  const { c, d } = ed;
  const [type, setType] = useState<ElementalType | ''>(REFINING_DEFAULTS.type);
  const [els, setEls] = useState<ElementId[]>(c && d ? refiningElements(c, d) : []);
  const [work, setWork] = useState<RefineWork>(REFINING_DEFAULTS.work);
  const [pawns, setPawns] = useState(REFINING_DEFAULTS.pawns);
  const [might, setMight] = useState(REFINING_DEFAULTS.might);
  const [pool, setPool] = useState(REFINING_DEFAULTS.pool);
  const [relation, setRelation] = useState<MightRelation>(REFINING_DEFAULTS.relation);
  const [drainOther, setDrainOther] = useState(REFINING_DEFAULTS.drainOther);
  const [realmLore, setRealmLore] = useState<string>(REFINING_DEFAULTS.realmLore);
  const [forOther, setForOther] = useState(REFINING_DEFAULTS.forOther);
  const [otherAge, setOtherAge] = useState(REFINING_DEFAULTS.otherAge);
  const [charac, setCharac] = useState<string>(REFINING_DEFAULTS.charac);
  const [current, setCurrent] = useState(REFINING_DEFAULTS.current);
  const [lines, setLines] = useState<string[]>([]);
  const sw = useSeasonWork(ed);
  const choice: RefiningChoice = { type, els, work, pawns, might, pool, relation, drainOther, realmLore, forOther, otherAge, charac, current };
  const pick = c && d ? refiningPick(c, d, choice) : undefined;
  const src = useVisSource(c, sw.cov, pick?.visArts ?? []);
  const dest = useVisSource(c, sw.cov, pick ? [pick.elArt] : []);
  if (!c || !d || !pick?.refining) return null;
  const { arts, refining, ty } = pick;
  const plan = refiningPlan(c, d, aura, choice, pick, src, sw.year, sw.season, sw.busy);
  const { tot, el, opposed, others, other, chars, ch, need, why, works } = plan;
  const doSeason = () => setLines(sw.work(refiningTitle(work), 'elemental-refining', refiningSeasonWork(choice, pick, plan, src, dest, sw.year)));
  return (
    <Card title="A season of Refining" tour="hedge-refining" fold="hedge-refining" summary={`Refining ${refining.score} (${ty})`}>
      <div className="row">
        <Field label="Type">
          <select value={ty} onChange={(e) => setType(e.target.value as ElementalType)}>
            {(refining.types.length ? refining.types : ['Philosophical' as const]).map((x) => (
              <option key={x} value={x}>{x}: {TYPE_GLOSS[x]}</option>
            ))}
          </select>
        </Field>
        <Field label="Work">
          <select value={work} onChange={(e) => setWork(e.target.value as RefineWork)}>
            {works.map(([k, l]) => (
              <option key={k} value={k}>{l}</option>
            ))}
          </select>
        </Field>
        {work === 'longevity' && ty === 'Medicinal' && (
          <label className="inline small">
            <input type="checkbox" checked={forOther} onChange={(e) => setForOther(e.target.checked)} /> for someone else
          </label>
        )}
        {other && (
          <Field label="The drinker's age" hint="Sets the vis: the age ÷ 5">
            <Stepper value={otherAge} min={1} max={150} width={36} onChange={setOtherAge} />
          </Field>
        )}
        {work === 'characteristic' && (
          <>
            <Field label="Characteristic" hint="Those the element's temperament governs">
              <select value={ch} onChange={(e) => setCharac(e.target.value)}>
                {chars.map((x) => (
                  <option key={x} value={x}>{CHAR_NAMES[x]}</option>
                ))}
              </select>
            </Field>
            <Field label="The drinker's score now">
              <Stepper value={current} min={-5} max={5} width={32} onChange={setCurrent} />
            </Field>
          </>
        )}
        {work === 'move' && (
          <Field label="Pawns">
            <Stepper value={pawns} min={1} max={50} width={32} onChange={setPawns} />
          </Field>
        )}
        {work === 'might' && (
          <>
            <Field label="The being's Might">
              <Stepper value={might} min={0} max={100} width={36} onChange={(v) => ((setMight(v)), setPool(Math.min(pool, v)))} />
            </Field>
            <Field label="Might Points it has now" hint="Its Might Pool, at most its Might Score">
              <Stepper value={Math.min(pool, might)} min={0} max={might} width={36} onChange={setPool} />
            </Field>
          </>
        )}
        {ty === 'Theurgical' && (work === 'might' || work === 'other') && (
          <Field label="The target's realm" hint="Its realm's Lore is added to the Refining Total">
            <select value={realmLore} onChange={(e) => setRealmLore(e.target.value)}>
              {THEURGY_REALMS.map((r) => (
                <option key={r.lore} value={r.lore}>{r.realm}</option>
              ))}
            </select>
          </Field>
        )}
      </div>
      {work === 'might' && el && (
        <div className="row">
          <Field label={`The being's element, against ${el.name}`}>
            <select value={relation} onChange={(e) => setRelation(e.target.value as MightRelation)}>
              <option value="own">the same ({el.name.replace('Elementalist ', '')}): restores Might</option>
              <option value="opposed">the opposed one ({opposed?.name.replace('Elementalist ', '')}): drains Might</option>
              <option value="other">another ({others?.map((e) => e.name.replace('Elementalist ', '')).join(' or ')}): half, either way</option>
            </select>
          </Field>
          {relation === 'other' && (
            <label className="inline small">
              <input type="checkbox" checked={drainOther} onChange={(e) => setDrainOther(e.target.checked)} /> drain it (otherwise restore)
            </label>
          )}
        </div>
      )}
      {work !== 'longevity' && <ElementPicker forms={arts.forms} value={els} onChange={setEls} />}
      {(need > 0 || work === 'move') && <div className="row">{src.node()}</div>}
      {work === 'extract' && <div className="row">{dest.node(true)}</div>}
      <p className="small">
        Refining Total <Total value={tot.total} parts={tot.parts} label="Refining Total" /> (no die){work === 'longevity' ? ', the lowest Form a requisite' : ''}. {plan.text} {src.line(need)}
      </p>
      <button onClick={doSeason} disabled={!!why}>
        Refine (a season)
      </button>
      {why && <span className="small muted"> {why}</span>}
      <Lines lines={lines} />
    </Card>
  );
}

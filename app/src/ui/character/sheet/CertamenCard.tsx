// Certamen (DE), on the character's Magic tab: the totals for the chosen Technique and Form, and a round
// rolled against an opponent's numbers. Split from MagicTab.tsx (Batch I), which was at its size limit.

import { useState, type ReactNode } from 'react';
import { ART_NAMES, FORMS, TECHNIQUES, type Form, type Technique } from '../../../data';
import { certamenFatigue, certamenTotals, type CertamenArt } from '../../../engine/magic';
import { describeStress, stressDie } from '../../../engine/dice';
import { characterBotchDice } from '../../../engine/botchDice';
import { deriveCharacter } from '../../../engine/character/derive';
import { Card, Field, HowItWorks, Stepper, Total } from '../../kit';
import type { CharEditor } from '../useChar';
import { useStore } from '../../../store/store';
import { RollAtTable, fightsCertamen, groupPeople, useAtTable, PeopleOptions } from '../../play';
import { useSagaCharacters, useSagaCovenants } from '../../../store/hooks';

/** Certamen (DE): the totals for the chosen Technique and Form, and a round rolled against an opponent's numbers. */
export function Certamen({ ed, push, begin, recent }: { ed: CharEditor; push: (s: string) => void; begin: (from: string) => void; recent: ReactNode }) {
  const { c, d, data, update, saga } = ed;
  const atTable = useAtTable();
  const others = useSagaCharacters(c?.sagaId);
  const covs = useSagaCovenants(c?.sagaId);
  // an opponent from the saga, the Tribunal's magi too: their totals fill in the numbers
  const [oppId, setOppId] = useState('');
  const [oppAttacks, setOppAttacks] = useState<CertamenArt>('technique');
  const updateCharacter = useStore((s) => s.updateCharacter);
  const [tech, setTech] = useState<Technique>('Re');
  const [form, setForm] = useState<Form>('Te');
  const [attackWith, setAttackWith] = useState<CertamenArt>('technique');
  const [vis, setVis] = useState(0);
  const [opp0, setOpp] = useState({ defense: 10, resistance: 5, attack: 12, weakening: 4 });
  if (!c || !d) return null;
  const t = certamenTotals(d, tech, form);
  const defendWith: CertamenArt = attackWith === 'technique' ? 'form' : 'technique';
  // the opponent's numbers from their sheet: they defend with the Art you do not attack with... their choice, so it is theirs to set
  // certamen is between Hermetic magi
  const groups = groupPeople(others.filter((o) => o.id !== c.id && o.creation.finalized && !o.wounds.dead && fightsCertamen(o)), covs);
  const oppC = others.find((o) => o.id === oppId);
  const oppT = oppC && saga ? certamenTotals(deriveCharacter(oppC, data, saga.houseRules), tech, form) : undefined;
  const oppDefends: CertamenArt = oppAttacks === 'technique' ? 'form' : 'technique';
  const opp = oppT ? { defense: oppT.defense[oppDefends].total, resistance: oppT.resistance.total, attack: oppT.attack[oppAttacks].total, weakening: oppT.weakening.total } : opp0;
  const artName = (w: CertamenArt) => (w === 'technique' ? ART_NAMES[tech] : ART_NAMES[form]);
  const visMax = (w: CertamenArt) => t.visLimit[w];
  const pawns = (w: CertamenArt) => Math.min(vis, visMax(w));
  const roll = (base: number) => {
    const r = stressDie(characterBotchDice(c, 1));
    return { r, total: r.botches ? 0 : base + r.value };
  };
  const rollInitiative = () => {
    begin('certamen');
    const { r, total } = roll(t.initiative.total);
    push(`Certamen initiative: ${t.initiative.total} + ${describeStress(r)} = ${total}.`);
  };
  const attack = () => {
    begin('certamen');
    const p = pawns(attackWith);
    const { r, total } = roll(t.attack[attackWith].total + 2 * p);
    const adv = total - opp.defense;
    const weak = t.weakening.total + Math.max(0, adv);
    const lost = adv > 0 ? certamenFatigue(weak, opp.resistance) : 0;
    push(
      `Certamen attack with ${artName(attackWith)}: ${t.attack[attackWith].total}${p ? ` + ${p} pawns of vis (+${2 * p})` : ''} + ${describeStress(r)} = ${total} vs Defense ${opp.defense}. ` +
        (r.botches ? 'Botch: the storyguide decides what goes wrong.' : adv > 0 ? `Attack Advantage ${adv}; Weakening ${weak} vs Resistance ${opp.resistance}: the opponent loses ${lost} Fatigue level${lost === 1 ? '' : 's'}.` : 'No damage (the defender wins ties).'),
    );
    // the opponent's Fatigue goes on their sheet, when they are of the saga
    if (lost && !r.botches && oppC) updateCharacter(oppC.id, (x) => void (x.fatigueLost = Math.min(5, x.fatigueLost + lost)));
  };

  const defend = () => {
    begin('certamen');
    const p = pawns(defendWith);
    const { r, total } = roll(t.defense[defendWith].total + 2 * p);
    const adv = opp.attack - total;
    const lost = adv > 0 ? certamenFatigue(opp.weakening + adv, t.resistance.total) : 0;
    push(
      `Certamen defense with ${artName(defendWith)}: ${t.defense[defendWith].total}${p ? ` + ${p} pawns of vis (+${2 * p})` : ''} + ${describeStress(r)} = ${total} vs Attack ${opp.attack}. ` +
        (r.botches ? 'Botch: the storyguide decides what goes wrong. ' : '') +
        (adv > 0 ? `Their Weakening ${opp.weakening} + Advantage ${adv} vs your Resistance ${t.resistance.total}: you lose ${lost} Fatigue level${lost === 1 ? '' : 's'}.` : 'You hold (the defender wins ties).'),
    );
    if (lost) {
      const over = Math.max(0, c.fatigueLost + lost - 5);
      update((x) => void (x.fatigueLost = Math.min(5, x.fatigueLost + lost)));
      if (over) push(`Unconscious: ${over} more hour${over > 1 ? 's' : ''} for the levels beyond your Fatigue. You lose the certamen.`);
    }
  };
  const stat = (label: string, r: { total: number; parts: { label: string; value: number }[]; notes: string[] }) => (
    <div className="stat">
      <span className="v">
        <Total value={r.total} parts={r.parts} notes={r.notes} label={label} />
      </span>
      <span className="l">{label}</span>
    </div>
  );
  return (
    <Card title="Certamen" fold="magic-certamen" summary="A duel of magic between magi: the Arts chosen, attack and defense, Fatigue.">
      <div className="row">
        <Field label="Technique (the challenger picks)">
          <select value={tech} onChange={(e) => setTech(e.target.value as Technique)}>
            {TECHNIQUES.map((x) => (
              <option key={x} value={x}>
                {ART_NAMES[x]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Form (the defender picks)">
          <select value={form} onChange={(e) => setForm(e.target.value as Form)}>
            {FORMS.map((x) => (
              <option key={x} value={x}>
                {ART_NAMES[x]}
              </option>
            ))}
          </select>
        </Field>
        {stat('Initiative', t.initiative)}
        {stat(`Attack with ${ART_NAMES[tech]}`, t.attack.technique)}
        {stat(`Attack with ${ART_NAMES[form]}`, t.attack.form)}
        {stat(`Defense with ${ART_NAMES[tech]}`, t.defense.technique)}
        {stat(`Defense with ${ART_NAMES[form]}`, t.defense.form)}
        {stat('Weakening', t.weakening)}
        {stat('Resistance', t.resistance)}
      </div>
      {!atTable && <RollAtTable sagaId={c.sagaId} who={c.id} where="magic" what="A certamen is fought, against anyone of the saga or the Tribunal," />}
      {atTable && <>
      <h4>A round</h4>
      {groups.length > 0 && (
        <div className="row small">
          <Field label="Against" hint="Their totals for these Arts fill in their numbers">
            <select value={oppId} onChange={(e) => setOppId(e.target.value)}>
              <option value="">— numbers only —</option>
              <PeopleOptions groups={groups} />
            </select>
          </Field>
          {oppT && (
            <Field label="They attack with">
              <select value={oppAttacks} onChange={(e) => setOppAttacks(e.target.value as CertamenArt)}>
                <option value="technique">{ART_NAMES[tech]} (defending with {ART_NAMES[form]})</option>
                <option value="form">{ART_NAMES[form]} (defending with {ART_NAMES[tech]})</option>
              </select>
            </Field>
          )}
        </div>
      )}
      <div className="row">
        <Field label="This round you attack with">
          <select value={attackWith} onChange={(e) => setAttackWith(e.target.value as CertamenArt)}>
            <option value="technique">{ART_NAMES[tech]} (defend with {ART_NAMES[form]})</option>
            <option value="form">{ART_NAMES[form]} (defend with {ART_NAMES[tech]})</option>
          </select>
        </Field>
        <Field label="Raw vis this round (+2 a pawn)" hint={`Vis of the Art it boosts, no more pawns than your score in that Art (${visMax('technique')} ${tech}, ${visMax('form')} ${form})`}>
          <Stepper value={vis} min={0} max={Math.max(visMax('technique'), visMax('form'))} width={36} onChange={setVis} />
        </Field>
        {oppT ? (
          <span className="small">
            {oppC?.name || 'Their'}: Defense {opp.defense}, Resistance {opp.resistance}, Attack {opp.attack}, Weakening {opp.weakening}.
          </span>
        ) : (
          <>
            <Field label="Opponent's Defense Total">
              <Stepper value={opp.defense} min={-20} max={99} width={40} onChange={(v) => setOpp({ ...opp, defense: v })} />
            </Field>
            <Field label="Opponent's Resistance">
              <Stepper value={opp.resistance} min={-10} max={60} width={40} onChange={(v) => setOpp({ ...opp, resistance: v })} />
            </Field>
            <Field label="Opponent's Attack Total">
              <Stepper value={opp.attack} min={-20} max={99} width={40} onChange={(v) => setOpp({ ...opp, attack: v })} />
            </Field>
            <Field label="Opponent's Weakening">
              <Stepper value={opp.weakening} min={-10} max={60} width={40} onChange={(v) => setOpp({ ...opp, weakening: v })} />
            </Field>
          </>
        )}
      </div>
      <div className="row" style={{ marginTop: 6 }}>
        <button className="small" onClick={rollInitiative}>
          Roll initiative
        </button>
        <button className="small" onClick={attack}>
          Roll attack
        </button>
        <button className="small" onClick={defend} title="Adds the Fatigue levels you lose">
          Roll defense
        </button>
      </div>
      {recent}
      </>}
      <HowItWorks summary="Attack with one Art and defend with the other; Weakening past Resistance costs Fatigue.">
        Each round, use one Art to attack and the other to defend; you may swap them between rounds. Every 5 points (or fraction) of Weakening over Resistance costs a Fatigue level,
        and Fatigue penalties count against Attack and Defense. Certamen causes no wounds. Win by knocking the opponent unconscious (you may then cast one spell of the duel&apos;s
        Arts through their Parma), by their surrender, or by their failed Concentration roll (DE, Certamen).
      </HowItWorks>
    </Card>
  );
}

// A group's orders, under Fighting as a group on Game Table › Dice › Combat & perils (Lords of Men,
// Chapter Nine): shortening the group's training (Advanced Group Combat, line 5735), and, with the
// optional rule Morale and Discipline (line 5767), the leader's Discipline and Morale rolls, the group
// disordered or routed, rallying it, and a group that has lost its vanguard or leader. The rules are in
// engine/morale.ts; the drill was rolled on the covenant's Turb card before, which links here now.

import { useState } from 'react';
import { RALLY_EASES, REPLACE_VANGUARD_EASE, ASSUME_LEADERSHIP_EASE, BATTLEFIELD_SOURCES } from '../../data/battlefield';
import { characterBotchDice } from '../../engine/botchDice';
import type { DerivedCharacter } from '../../engine/character/derive';
import { pct, stressChance } from '../../engine/dice';
import { CHECK_EASES, CHECK_TRAIT, ORDER_LABEL, afterCheck, afterRally, groupRoll, orderEffect, rallyEase, traitBonus, type GroupCheck, type GroupOrder } from '../../engine/morale';
import { optionOn } from '../../engine/optional';
import { GROUP_TRAINING, rollGroupTraining } from '../../engine/turb';
import type { Character, Saga } from '../../engine/types';
import { Field } from '../kit';
import { RulesNote } from '../RulesNote';

export interface GroupMemberSheet {
  c: Character;
  d: DerivedCharacter;
}

const score = (d: DerivedCharacter, id: string) => d.abilities.filter((a) => a.abilityId === id).reduce((m, a) => Math.max(m, a.total), 0);

/** The orders of a group: its leader's rolls for it. `members` are the group, the vanguard first; `leader` an index into them. */
export function GroupOrders({ saga, members, leader, trained, order, setOrder }: { saga: Saga; members: GroupMemberSheet[]; leader: number; trained: boolean; order: GroupOrder; setOrder: (o: GroupOrder) => void }) {
  const [time, setTime] = useState(GROUP_TRAINING[0].ease);
  const [check, setCheck] = useState<GroupCheck>('morale');
  const [ease, setEase] = useState(6);
  const [situation, setSituation] = useState(RALLY_EASES[2].ease);
  const [casualties, setCasualties] = useState<'none' | 'some' | 'half'>('none');
  const [leaderless, setLeaderless] = useState(false);
  const [taker, setTaker] = useState(0);
  const [log, setLog] = useState<string[]>([]);
  const lead = members[leader];
  if (!lead) return null;
  const say = (t: string) => setLog((l) => [t, ...l].slice(0, 6));
  const pre = lead.d.characteristics.Pre.value;
  const ldr = score(lead.d, 'leadership');
  const com = lead.d.characteristics.Com.value;
  const morale = optionOn(saga, 'moraleDiscipline');
  const bonus = traitBonus(members.map((m) => m.c), CHECK_TRAIT[check]);
  const who = lead.c.name || 'The leader';
  const roll = (label: string, e: number, b: number, c = lead) =>
    groupRoll(label, c.d.characteristics.Pre.value, score(c.d, 'leadership'), b, e, characterBotchDice(c.c, 1), undefined, leaderless && label !== 'Assume leadership');
  const rallyAt = rallyEase(situation, casualties);
  const other = members[taker] ?? lead;
  return (
    <details className="small" style={{ marginTop: 6 }} data-tour="group-orders">
      <summary>
        The group’s orders{morale ? `: ${ORDER_LABEL[order].toLowerCase()}` : ''} ({who} leads)
      </summary>
      <div className="stack" style={{ gap: 6, marginTop: 4 }}>
        <p className="muted" style={{ margin: 0 }}>
          Giving orders is a fast action, made when the group acts. A member who does something else (casts a spell, say) is not counted in the group’s bonus or its blows: mark them “acts apart” above (LoM line 5757).
        </p>
        <div className="row">
          <Field label="Shorten its training" hint="a season together makes any group a trained group (LoM line 5735)">
            <select value={time} onChange={(e) => setTime(Number(e.target.value))}>
              {GROUP_TRAINING.map((g) => (
                <option key={g.ease} value={g.ease}>
                  {g.label} (Ease {g.ease})
                </option>
              ))}
            </select>
          </Field>
          <button className="small" onClick={() => say(`${who}: ${rollGroupTraining(com, ldr, time, undefined, characterBotchDice(lead.c, 1)).text}`)}>
            Roll Communication + Leadership {com + ldr} ({pct(stressChance(com + ldr, time, characterBotchDice(lead.c, 1)).chance)})
          </button>
        </div>
        {morale ? (
          <>
            <div className="row">
              <span className={`badge ${order === 'steady' ? 'good' : order === 'routed' ? 'bad' : 'warn'}`}>{ORDER_LABEL[order]}</span>
              <span>{orderEffect(order, trained)}</span>
              <label className="inline">
                <input type="checkbox" checked={leaderless} onChange={(e) => setLeaderless(e.target.checked)} /> its leader has fallen
              </label>
            </div>
            <div className="row">
              <Field label="Check">
                <select
                  value={check}
                  onChange={(e) => {
                    const k = e.target.value as GroupCheck;
                    setCheck(k);
                    setEase(CHECK_EASES[k][0].ease);
                  }}
                >
                  <option value="morale">Morale (when bad things happen)</option>
                  <option value="discipline">Discipline (tempted to break formation)</option>
                </select>
              </Field>
              <Field label="Because">
                <select value={ease} onChange={(e) => setEase(Number(e.target.value))}>
                  {[...new Set(CHECK_EASES[check].map((x) => x.ease))].map((n) => (
                    <option key={n} value={n}>
                      {CHECK_EASES[check].filter((x) => x.ease === n).map((x) => x.label).join('; ')} ({n})
                    </option>
                  ))}
                </select>
              </Field>
              <button
                className="small primary"
                onClick={() => {
                  const r = roll(check === 'morale' ? 'Morale' : 'Discipline', ease, bonus);
                  const next = afterCheck(order, trained, check, r.ok);
                  setOrder(next);
                  say(`${who}: ${r.text}${next !== order ? ` The group is ${ORDER_LABEL[next].toLowerCase()}.` : ''}`);
                }}
              >
                Roll {check === 'morale' ? 'Morale' : 'Discipline'}: {leaderless ? 'no leader' : `${pre + ldr + bonus}${bonus ? ` (with ${CHECK_TRAIT[check]} ${bonus})` : ''} vs ${ease}`}
              </button>
            </div>
            {order !== 'steady' && (
              <div className="row">
                <Field label="Rally, while">
                  <select value={situation} onChange={(e) => setSituation(Number(e.target.value))}>
                    {RALLY_EASES.map((x) => (
                      <option key={x.ease} value={x.ease}>
                        {x.label} ({x.ease})
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Casualties" hint="a Medium Wound or worse, or out of the fight by magic">
                  <select value={casualties} onChange={(e) => setCasualties(e.target.value as typeof casualties)}>
                    <option value="none">none</option>
                    <option value="some">some (+1)</option>
                    <option value="half">half or more (+3)</option>
                  </select>
                </Field>
                <button
                  className="small"
                  onClick={() => {
                    const r = roll('Rally', rallyAt, 0);
                    const next = afterRally(order, r.ok);
                    setOrder(next);
                    say(`${who}: ${r.text}${next !== order ? ` The group is ${ORDER_LABEL[next].toLowerCase()}.` : ''}`);
                  }}
                >
                  Rally (an action): {pre + ldr} vs {rallyAt}
                </button>
              </div>
            )}
            <div className="row">
              <button className="small ghost" onClick={() => say(`${who}: ${roll('Replace the vanguard', REPLACE_VANGUARD_EASE, 0).text} A round without attacking or defending does it with no roll.`)}>
                Replace a fallen vanguard (a fast action, vs {REPLACE_VANGUARD_EASE})
              </button>
              {leaderless && (
                <>
                  <Field label="Who takes command">
                    <select value={taker} onChange={(e) => setTaker(Number(e.target.value))}>
                      {members.map((m, i) => (
                        <option key={m.c.id} value={i}>
                          {m.c.name || 'Unnamed'}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <button
                    className="small"
                    onClick={() => {
                      const r = roll('Assume leadership', ASSUME_LEADERSHIP_EASE, 0, other);
                      if (r.ok) setLeaderless(false);
                      say(`${other.c.name || 'Unnamed'}: ${r.text}${r.ok ? ' They lead the group now: choose them as Leader above.' : ''}`);
                    }}
                  >
                    Assume leadership (vs {ASSUME_LEADERSHIP_EASE})
                  </button>
                </>
              )}
            </div>
          </>
        ) : (
          <div className="muted">Morale and Discipline, the optional rules for disordered and routed groups, are off in this saga’s optional rules.</div>
        )}
        {log.map((l, i) => (
          <div key={i} className={i ? 'muted' : ''}>
            {l}
          </div>
        ))}
        <RulesNote book="LoM" line={BATTLEFIELD_SOURCES.morale.line} endLine={5856}>
          Morale and Discipline: the leader’s Presence + Leadership + a stress die, for the whole group.
        </RulesNote>
      </div>
    </details>
  );
}

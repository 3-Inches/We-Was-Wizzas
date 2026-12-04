// The battle's events (Lords of Men, Battlefield Events, line 4262): for each player character in turn,
// the stage's Battle Ease Factor, their Event Total from the Maneuver, Size and Enemy chosen, played out
// at Game Table › Dice › Combat & perils, then won or lost: the defeated side's losses (line 4336) and its
// commander's Morale roll, and the rally at the next event (line 4338). Part of the battle card.

import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ASSUME_LEADERSHIP_EASE, ATTRITION_MORALE_EASE, ATTRITION_RALLY_EASE, BATTLE_STAGES, BATTLEFIELD_SOURCES, ENEMY_BY_ID, EVENT_ENEMIES, EVENT_SIZES, EXAMPLE_EVENTS, MANEUVERS, MANEUVER_BY_ID, SIZE_BY_ID, type EventEnemyId, type EventSizeId, type ManeuverId } from '../../data/battlefield';
import type { Battle, BattleEvent, BattleRoll } from '../../engine/armyTypes';
import {
  ORDER_TEXT, battleRoll, battleWeight, beginEvent, bonusNeeded, canWin, eventLoser, eventResult, gainReputation, leaderParts, noteMorale, noteRally, sideLeadershipPenalty, stageEase, territorialAdvantage,
} from '../../engine/battlefield';
import { characterBotchDice } from '../../engine/botchDice';
import type { Saga } from '../../engine/types';
import { useSagaCharacters } from '../../store/hooks';
import { useStore } from '../../store/store';
import { Field, Total, signed } from '../kit';
import { canPlay } from '../play';
import { R } from '../routes';
import { useBattleChange, useLeaderScores } from './battleHooks';

export function BattleEvents({ saga, b, say }: { saga: Saga; b: Battle; say: (t: string[]) => void }) {
  const change = useBattleChange(saga.id, b.id);
  const putSagaState = useStore((s) => s.putSagaState);
  const chars = useSagaCharacters(saga.id).filter(canPlay);
  const scoresOf = useLeaderScores(saga);
  const heroes = b.heroes.map((id) => chars.find((c) => c.id === id)).filter((c): c is NonNullable<typeof c> => !!c);
  // the next hero in turn: the first who has led no event yet, else the first
  const nextHero = heroes.find((h) => !b.events.some((e) => e.characterId === h.id)) ?? heroes[0];
  const [heroId, setHeroId] = useState('');
  const [ease, setEase] = useState<number>();
  const [maneuver, setManeuver] = useState<ManeuverId>('defend');
  const [size, setSize] = useState<EventSizeId>('even');
  const [enemy, setEnemy] = useState<EventEnemyId>('standard');
  const [example, setExample] = useState('');
  const [surrendered, setSurrendered] = useState(false);
  if (b.outcome) return null;
  const hero = heroes.find((h) => h.id === heroId) ?? nextHero;
  const open = b.events.find((e) => e.won === undefined);
  const stage = ease ?? stageEase(b.events.length);
  const w = battleWeight(saga.armies, b);
  const ta = territorialAdvantage(b) ?? 0;
  const baggage = sideLeadershipPenalty(saga.armies, b.troupe);
  const hs = hero ? scoresOf({ characterId: hero.id, name: hero.name }).scores : undefined;
  const base = hs ? { stamina: hs.stamina, leadership: hs.leadership, advantage: ta, weight: w.bonus, baggage, surrendered } : undefined;
  const input = base ? { ...base, maneuver, size, enemy } : undefined;
  const preview = input ? beginEvent({ ease: stage, characterId: hero!.id, name: hero!.name || 'Unnamed', maneuver, size, enemy, weight: w.bonus, input }) : undefined;
  const need = base ? bonusNeeded(base, stage) : 0;
  // the rally due from the last event lost, made as the next begins (line 4338)
  const rallying = (['troupe', 'enemy'] as const).filter((k) => b[k].rallyDue || (b[k].order && b[k].order !== 'steady'));
  // the last event's loser rolls Morale before the next begins, and a rally due is made first (line 4338)
  const last = b.events.at(-1);
  const moraleDue = last && last.won !== undefined && !last.morale ? eventLoser(last) : undefined;
  const waiting = moraleDue ? `Roll Morale for ${b[moraleDue].commander.name || 'the losing commander'} first, above.` : (['troupe', 'enemy'] as const).some((k) => b[k].rallyDue) ? 'Make the rally first: it is made at the start of the next event.' : undefined;
  const pickExample = (id: string) => {
    setExample(id);
    const x = EXAMPLE_EVENTS.find((e) => e.id === id);
    if (x) {
      setManeuver(x.maneuver);
      setSize(x.size);
      setEnemy(x.enemy);
    }
  };
  const begin = () => {
    if (!input || !hero || !preview) return;
    const ev = beginEvent({ ease: stage, characterId: hero.id, name: hero.name || 'Unnamed', maneuver, size, enemy, weight: w.bonus, input, ...(example ? { example } : {}), ...(surrendered ? { surrendered } : {}) });
    // choosing the baggage: 1 experience point toward a bad Reputation (line 4332)
    if (enemy === 'baggage') {
      // the event and the Reputation as one change, so Undo takes back both
      ev.badReputation = 'Fell upon the baggage';
      const next = structuredClone(saga);
      next.battles?.find((x) => x.id === b.id)?.events.push(ev);
      const h = structuredClone(hero);
      gainReputation(h, ev.badReputation, 'Local', 1);
      putSagaState({ saga: next, characters: [h], covenants: [] });
    } else change((x) => void x.events.push(ev));
    say([`${ev.name} leads the event: Event Total ${ev.total} against ${ev.ease}${canWin(ev) ? '' : ', which cannot be won'}.${ev.badReputation ? ` ${ev.name} gains 1 experience point toward a bad Reputation (${ev.badReputation}).` : ''} Play it out at Dice › Combat & perils.`]);
    setExample('');
    setSurrendered(false);
    setEase(undefined);
    setHeroId('');
  };
  const rollFor = (side: 'troupe' | 'enemy', eF: number) => {
    const l = b[side].commander;
    const s = scoresOf(l);
    return battleRoll({ name: l.name || 'The commander', characterId: l.characterId }, leaderParts(s.scores, sideLeadershipPenalty(saga.armies, b[side])), characterBotchDice(s.c, 1), eF);
  };
  return (
    <div className="stack" style={{ gap: 6 }} data-tour="battle-events">
      <b className="small">Battlefield events</b>
      {b.events.map((e, i) => (
        <EventRow key={e.uid} saga={saga} b={b} e={e} i={i} say={say} rollFor={rollFor} />
      ))}
      {!open &&
        rallying.map((k) => (
          <div key={k} className="row small">
            <span className={b[k].rallyDue ? 'warn-text' : 'muted'}>
              {b[k].rallyDue ? `${b[k].commander.name || 'The commander'} failed the Morale roll: rally before the next event.` : `${b[k].commander.name || 'The commander'} may rally the army, as an action (LoM line 5827).`}
            </span>
            <button
              className={`small${b[k].rallyDue ? ' primary' : ''}`}
              onClick={() => {
                const r = rollFor(k, ATTRITION_RALLY_EASE);
                let t = '';
                change((x) => void (t = noteRally(x[k], r, x[k].rallyDue ? x.events.at(-1) : undefined)));
                say([`Rally: ${r.parts.map((p) => `${p.label} ${p.value}`).join(' + ')} + ${r.dieText} = ${r.botch ? 'botch' : r.total} against ${ATTRITION_RALLY_EASE}. ${t}`]);
              }}
            >
              Rally ({ATTRITION_RALLY_EASE})
            </button>
            {k === 'troupe' && <TakeCommand saga={saga} b={b} say={say} />}
          </div>
        ))}
      {(['troupe', 'enemy'] as const).filter((k) => b[k].order && b[k].order !== 'steady').map((k) => (
        <div key={k} className="small warn-text">
          {k === 'troupe' ? 'The troupe’s army' : 'The enemy'} is {ORDER_TEXT[b[k].order!]}.
        </div>
      ))}
      {open ? (
        <div className="small muted">
          Play {open.name}’s event out as a combat (five rounds unless the storyguide says otherwise) at <Link to={R.dice(saga.id, 'combat', open.characterId)}>Dice › Combat &amp; perils</Link>, then say how it went above.
        </div>
      ) : waiting ? (
        <div className="small warn-text">{waiting}</div>
      ) : !heroes.length ? (
        <div className="small muted">Tick who takes part, above: each leads an event in turn.</div>
      ) : (
        hero && preview && (
          <div className="list-row" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 4 }}>
            <div className="row small">
              <Field label="Next event, led by">
                <select value={hero.id} onChange={(e) => setHeroId(e.target.value)}>
                  {heroes.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name || 'Unnamed'}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Stage">
                <select value={stage} onChange={(e) => setEase(Number(e.target.value))}>
                  {BATTLE_STAGES.map((s) => (
                    <option key={s.ease} value={s.ease}>
                      {s.label} ({s.ease})
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="One of the book’s events">
                <select value={example} onChange={(e) => pickExample(e.target.value)}>
                  <option value="">— choose each part —</option>
                  {EXAMPLE_EVENTS.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.label} (+{MANEUVER_BY_ID.get(x.maneuver)!.value + SIZE_BY_ID.get(x.size)!.value + ENEMY_BY_ID.get(x.enemy)!.value})
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            {example && <div className="small muted">{EXAMPLE_EVENTS.find((x) => x.id === example)!.gloss}</div>}
            <div className="row small">
              <Field label="Maneuver">
                <select value={maneuver} onChange={(e) => { setManeuver(e.target.value as ManeuverId); setExample(''); }}>
                  {MANEUVERS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label} (+{m.value})
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Size">
                <select value={size} onChange={(e) => { setSize(e.target.value as EventSizeId); setExample(''); }}>
                  {EVENT_SIZES.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label} (+{m.value})
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Enemy">
                <select value={enemy} onChange={(e) => { setEnemy(e.target.value as EventEnemyId); setExample(''); }}>
                  {EVENT_ENEMIES.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label} (+{m.value})
                    </option>
                  ))}
                </select>
              </Field>
              <label className="inline" title="The troupe has the initiative; giving it up gives +1 (LoM line 4288)">
                <input type="checkbox" checked={surrendered} onChange={(e) => setSurrendered(e.target.checked)} /> give up the initiative (+1)
              </label>
            </div>
            <div className="small muted">
              {MANEUVER_BY_ID.get(maneuver)!.gloss} {SIZE_BY_ID.get(size)!.gloss} {ENEMY_BY_ID.get(enemy)!.gloss}
            </div>
            <div className="row small">
              <span>
                Event Total <Total value={preview.total} parts={preview.parts} label="Event Total" /> against {stage}:{' '}
                {canWin(preview) ? <span className="good-text">it can be won</span> : <span className="warn-text">it cannot be won (an Event Bonus of {need} or more is needed); it is still played</span>}.
              </span>
              <button className="small primary" onClick={begin}>
                Begin the event
              </button>
            </div>
          </div>
        )
      )}
      <div className="small muted">
        Event Total: Stamina + Leadership + Territorial Advantage + Weight of Numbers + the Event Bonus (Maneuver + Enemy + Size) (LoM line {BATTLEFIELD_SOURCES.eventTotal.line}).
      </div>
    </div>
  );
}

function EventRow({ saga, b, e, i, say, rollFor }: { saga: Saga; b: Battle; e: BattleEvent; i: number; say: (t: string[]) => void; rollFor: (side: 'troupe' | 'enemy', ease: number) => BattleRoll }) {
  const change = useBattleChange(saga.id, b.id);
  const loser = eventLoser(e);
  const result = (won: boolean) => {
    let out: string[] = [];
    change((x, armies) => {
      const ev = x.events.find((y) => y.uid === e.uid);
      if (ev) out = eventResult(x, armies, ev, won);
    });
    say(out);
  };
  const morale = () => {
    if (!loser) return;
    const r = rollFor(loser, ATTRITION_MORALE_EASE);
    let t = '';
    change((x) => {
      const ev = x.events.find((y) => y.uid === e.uid);
      if (ev) t = noteMorale(x[loser], ev, r);
    });
    say([`Morale: ${r.parts.map((p) => `${p.label} ${p.value}`).join(' + ')} + ${r.dieText} = ${r.botch ? 'botch' : r.total} against ${ATTRITION_MORALE_EASE}. ${t}`]);
  };
  return (
    <div className="list-row small" style={{ flexWrap: 'wrap' }}>
      <span style={{ flex: '1 1 220px' }}>
        {i + 1}. <b>{e.name}</b>: {e.example ? `${EXAMPLE_EVENTS.find((x) => x.id === e.example)?.label}, ` : ''}
        {MANEUVER_BY_ID.get(e.maneuver)!.label}, {SIZE_BY_ID.get(e.size)!.label}, {ENEMY_BY_ID.get(e.enemy)!.label}. Event Total <Total value={e.total} parts={e.parts} label="Event Total" /> against {e.ease}.
        {e.won !== undefined && <> {e.won ? <span className="good-text">Won.</span> : <span className="bad-text">Lost.</span>}</>}
        {e.losses && ` ${e.losses.side === 'enemy' ? 'The enemy' : 'The troupe’s side'} lost ${e.losses.taken.reduce((t, x) => t + x.n, 0)} combat group${e.losses.taken.reduce((t, x) => t + x.n, 0) === 1 ? '' : 's'} elsewhere.`}
        {e.morale && ` Morale ${e.morale.botch ? 'botched' : e.morale.total} against ${e.morale.ease}: ${e.morale.ok ? 'held' : 'failed'}.`}
        {e.rally && ` Rally ${e.rally.botch ? 'botched' : e.rally.total}: ${e.rally.ok ? 'rallied' : 'failed'}.`}
      </span>
      {e.won === undefined && (
        <>
          <button className="small primary" disabled={!canWin(e)} title={canWin(e) ? undefined : 'Its Event Total is short of the Ease Factor'} onClick={() => result(true)}>
            Won
          </button>
          <button className="small" onClick={() => result(false)}>
            Lost
          </button>
          {!canWin(e) && <span className="muted">An Event Total short of {e.ease} cannot win.</span>}
        </>
      )}
      {loser && !e.morale && (
        <button className="small" onClick={morale}>
          Roll Morale for {b[loser].commander.name || (loser === 'troupe' ? 'the troupe’s commander' : 'the enemy commander')} ({ATTRITION_MORALE_EASE})
        </button>
      )}
    </div>
  );
}

/** A player character takes command of a failing army: Assume Leadership in Combat (line 5854), "a simple roll to assume leadership" (line 4340). */
function TakeCommand({ saga, b, say }: { saga: Saga; b: Battle; say: (t: string[]) => void }) {
  const change = useBattleChange(saga.id, b.id);
  const scoresOf = useLeaderScores(saga);
  const chars = useSagaCharacters(saga.id);
  const heroes = b.heroes.map((id) => chars.find((c) => c.id === id)).filter((c): c is NonNullable<typeof c> => !!c && canPlay(c) && c.id !== b.troupe.commander.characterId);
  const [who, setWho] = useState('');
  const h = heroes.find((x) => x.id === who) ?? heroes[0];
  if (!h || b.tookCommand) return null;
  return (
    <>
      <select value={h.id} onChange={(e) => setWho(e.target.value)} aria-label="Who takes command">
        {heroes.map((x) => (
          <option key={x.id} value={x.id}>
            {x.name || 'Unnamed'}
          </option>
        ))}
      </select>
      <button
        className="small"
        onClick={() => {
          const s = scoresOf({ characterId: h.id, name: h.name });
          const r = battleRoll({ name: h.name || 'Unnamed', characterId: h.id }, leaderParts(s.scores, sideLeadershipPenalty(saga.armies, b.troupe)), characterBotchDice(s.c, 1), ASSUME_LEADERSHIP_EASE);
          change((x) => {
            x.tookCommand = r;
            if (r.ok) x.troupe.commander = { characterId: h.id, name: h.name || 'Unnamed' };
          });
          say([`${r.who} tries to take command: ${r.botch ? 'a botch' : r.total} against ${ASSUME_LEADERSHIP_EASE}: ${r.ok ? `${r.who} commands the army now, and makes the rally.` : 'the army does not follow.'}`]);
        }}
      >
        takes command ({ASSUME_LEADERSHIP_EASE}, {signed(scoresOf({ characterId: h.id, name: h.name }).scores.presence + scoresOf({ characterId: h.id, name: h.name }).scores.leadership)})
      </button>
    </>
  );
}

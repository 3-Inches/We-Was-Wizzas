// Game Table › Massed combat: the battle (Lords of Men, Heroic Endeavors, line 4209). The battle is set
// up from the saga's armies, each side with its commander; the commanders' Deployment Totals give the
// Territorial Advantage, the armies' sizes the Weight of Numbers; then a battlefield event for each
// player character in turn (BattleEvents.tsx), and the aftermath (BattleAftermath.tsx). The rules are
// in engine/battlefield.ts; the record is kept on the saga (Saga.battles).

import { useState } from 'react';
import { BATTLEFIELD_SOURCES } from '../../data/battlefield';
import type { Battle, BattleLeader, BattleSide } from '../../engine/armyTypes';
import { fightingGroups } from '../../engine/battle';
import {
  battleRoll, battleWeight, deploymentOf, deploymentParts, newBattle, sideGroups, sideLeadershipPenalty, territorialAdvantage, type LeaderScores,
} from '../../engine/battlefield';
import { characterBotchDice } from '../../engine/botchDice';
import type { Character, Saga } from '../../engine/types';
import { usePlayerCharacters, useSagaCharacters } from '../../store/hooks';
import { useStore } from '../../store/store';
import { uid } from '../../util/id';
import { Card, Confirm, Field, Stepper, Total, signed } from '../kit';
import { ResultLog, canPlay } from '../play';
import { RulesNote } from '../RulesNote';
import { BattleEvents } from './BattleEvents';
import { BattleAftermath } from './BattleAftermath';
import { useBattleChange, useLeaderScores } from './battleHooks';

export function BattleCard({ saga }: { saga: Saga }) {
  const updateSaga = useStore((s) => s.updateSaga);
  const battles = saga.battles ?? [];
  const current = [...battles].reverse().find((b) => !b.outcome);
  const past = battles.filter((b) => b.outcome);
  const standing = (saga.armies ?? []).filter((a) => !a.draft && !a.disbanded);
  const sides = { troupe: standing.filter((a) => a.side === 'troupe').length, enemy: standing.filter((a) => a.side === 'enemy').length };
  const summary = current
    ? `${current.name || 'A battle'} under way: ${current.events.length} event${current.events.length === 1 ? '' : 's'} played.`
    : past.length
      ? `No battle under way; ${past.length} fought.`
      : sides.troupe && sides.enemy
        ? 'The armies stand ready: begin a battle.'
        : 'An army on each side first: raise them above.';
  return (
    <Card title="The battle" tour="battle-battle" fold="battle-battle" summary={summary}>
      <RulesNote book="LoM" line={BATTLEFIELD_SOURCES.heroic.line} endLine={4232}>
        A battle is played as a few heroic moments, each with a player character at its heart. Their success is the army’s.
      </RulesNote>
      {current ? (
        <BattleUnderWay key={current.id} saga={saga} b={current} />
      ) : sides.troupe && sides.enemy ? (
        <button
          className="primary"
          onClick={() => updateSaga(saga.id, (s) => void (s.battles = [...(s.battles ?? []), newBattle(s.armies, { year: s.currentYear, season: s.currentSeason }, uid())]))}
        >
          Begin a battle: the troupe’s {sides.troupe === 1 ? 'army' : `${sides.troupe} armies`} against the enemy’s
        </button>
      ) : (
        <div className="small muted">
          A battle needs an army on each side. Raise one for the troupe’s side and one for the enemy’s (an army raised for a storyguide’s lord starts on the enemy’s side; Change its numbers moves it).
        </div>
      )}
      {past.length > 0 && (
        <details className="small" style={{ marginTop: 6 }}>
          <summary>Battles fought ({past.length})</summary>
          {[...past].reverse().map((b) => (
            <div key={b.id} className="list-row">
              <span>
                <b>{b.name || 'A battle'}</b>, {b.season} {b.year}: {b.outcome === 'won' ? 'won' : b.outcome === 'lost' ? 'lost' : 'a truce'}; {b.events.filter((e) => e.won).length} of {b.events.length} events won.
              </span>
            </div>
          ))}
        </details>
      )}
    </Card>
  );
}

function BattleUnderWay({ saga, b }: { saga: Saga; b: Battle }) {
  const change = useBattleChange(saga.id, b.id);
  const updateSaga = useStore((s) => s.updateSaga);
  const [lines, setLines] = useState<string[]>([]);
  const say = (t: string[]) => setLines((l) => [...t, ...l].slice(0, 12));
  const w = battleWeight(saga.armies, b);
  const ta = territorialAdvantage(b);
  return (
    <div className="stack" style={{ gap: 8 }}>
      <div className="row">
        <Field label="The battle">
          <input value={b.name} placeholder="the ford at Elsheim" onChange={(e) => change((x) => void (x.name = e.target.value))} />
        </Field>
        <Field label="Fought" hint="its objective: if the enemy concedes or loses outright, it is achieved">
          <input value={b.objective ?? ''} placeholder="to take the bridge" onChange={(e) => change((x) => void (x.objective = e.target.value || undefined))} />
        </Field>
      </div>
      <SideCard saga={saga} b={b} side="troupe" say={say} />
      <SideCard saga={saga} b={b} side="enemy" say={say} />
      <Heroes saga={saga} b={b} />
      <div className="small">
        <b>Territorial Advantage</b>{' '}
        {ta === undefined ? (
          <span className="muted">once both commanders have rolled their Deployment Totals.</span>
        ) : (
          <Total value={signed(ta)} parts={[{ label: 'The troupe’s Deployment', value: (deploymentOf(b.troupe)?.total ?? 0) + (b.troupe.magic ?? 0) }, { label: 'The enemy’s Deployment', value: -((deploymentOf(b.enemy)?.total ?? 0) + (b.enemy.magic ?? 0)) }]} label="Territorial Advantage" />
        )}
        {ta !== undefined && <span className="muted"> to every Event Total; it holds until one side leaves the field.</span>}
      </div>
      <div className="small">
        <b>Weight of Numbers</b> <Total value={signed(w.bonus)} parts={[{ label: 'The troupe’s combat groups', value: w.troupe }, { label: 'The enemy’s', value: w.enemy }]} label="Weight of Numbers" />{' '}
        <span className="muted">
          {w.troupe} combat groups against {w.enemy} ({w.ratio}), baggage left out; recounted after each event’s losses.
          {w.bonus > 0 ? ` Each of the troupe’s groups in an event has ${5 + w.bonus} fighters.` : w.bonus < 0 ? ` Each enemy group in an event has ${5 - w.bonus} fighters.` : ''} A Knight Banneret or Mercenary Captain always fights their company as one group.
        </span>
      </div>
      <BattleEvents saga={saga} b={b} say={say} />
      <ResultLog lines={lines} />
      <BattleAftermath saga={saga} b={b} say={say} />
      <div className="row">
        <Confirm
          label="Set the battle aside"
          danger
          message={`Take ${b.name || 'this battle'} off the saga? Its events are forgotten, but the groups the armies lost stay lost (Undo at the top brings it back).`}
          onYes={() => updateSaga(saga.id, (s) => void (s.battles = (s.battles ?? []).filter((x) => x.id !== b.id)))}
        />
      </div>
    </div>
  );
}

/** One side: its armies, its commander, and its Deployment Total. */
function SideCard({ saga, b, side, say }: { saga: Saga; b: Battle; side: 'troupe' | 'enemy'; say: (t: string[]) => void }) {
  const change = useBattleChange(saga.id, b.id);
  // the troupe's characters and the storyguide's with a sheet, not a living covenant's people (who are many), by name
  const all = useSagaCharacters(saga.id);
  const players = usePlayerCharacters(saga.id);
  const chosen = all.find((c) => c.id === b[side].commander.characterId);
  const chars = [...players.filter(canPlay), ...(chosen && !players.includes(chosen) ? [chosen] : [])].sort((x, y) => (x.name || '').localeCompare(y.name || ''));
  const scoresOf = useLeaderScores(saga);
  const [lieutenant, setLieutenant] = useState('');
  const s: BattleSide = b[side];
  const standing = (saga.armies ?? []).filter((a) => !a.draft && !a.disbanded);
  const mine = standing.filter((a) => s.armyIds.includes(a.id));
  const others = standing.filter((a) => !s.armyIds.includes(a.id) && !b[side === 'troupe' ? 'enemy' : 'troupe'].armyIds.includes(a.id));
  const commander = scoresOf(s.commander);
  const penalty = sideLeadershipPenalty(saga.armies, s);
  const dep = s.deployment;
  const used = deploymentOf(s);
  const lt = chars.find((c) => c.id === lieutenant) ?? chars.find((c) => c.id !== s.commander.characterId);
  const roll = (l: BattleLeader, sc: LeaderScores, c: Character | undefined, as: 'lieutenant' | 'commander') => {
    const r = battleRoll({ name: l.name || (as === 'commander' ? 'The commander' : 'The lieutenant'), characterId: l.characterId }, deploymentParts(sc), characterBotchDice(c, 1));
    change((x) => void (x[side].deployment = { ...(x[side].deployment ?? {}), [as]: r }));
    say([`${r.who}’s Deployment Total: Intelligence + Area Lore ${sc.int + sc.areaLore} + ${r.dieText} = ${r.botch ? '0 (a botch: the storyguide says what goes wrong)' : r.total}.${as === 'commander' && dep?.lieutenant ? ' The commander’s own stands, higher or lower.' : ''}`]);
  };
  const label = side === 'troupe' ? 'The troupe’s side' : 'The enemy’s side';
  return (
    <div className="list-row" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 4 }} data-tour={`battle-${side}`}>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <b>{label}</b>
        <span className="small muted">
          {fightingGroups(sideGroups(saga.armies, s))} combat groups{s.order && s.order !== 'steady' ? `, ${s.order}` : ''}
        </span>
      </div>
      <div className="row small">
        {mine.map((a) => (
          <label key={a.id} className="inline">
            <input type="checkbox" checked onChange={() => change((x) => void (x[side].armyIds = x[side].armyIds.filter((id) => id !== a.id)))} /> {a.name} ({fightingGroups(a.groups)})
          </label>
        ))}
        {others.map((a) => (
          <label key={a.id} className="inline muted">
            <input type="checkbox" checked={false} onChange={() => change((x) => void x[side].armyIds.push(a.id))} /> {a.name} ({fightingGroups(a.groups)})
          </label>
        ))}
        {!mine.length && <span className="warn-text">No army on this side: tick one.</span>}
      </div>
      <div className="row small">
        <Field label="Commander" hint={side === 'troupe' ? 'a player or a storyguide character' : 'the storyguide’s'}>
          <select
            value={s.commander.characterId ?? ''}
            onChange={(e) => {
              const c = chars.find((x) => x.id === e.target.value);
              change((x) => void (x[side].commander = c ? { characterId: c.id, name: c.name || 'Unnamed' } : { name: '', int: 0, areaLore: 0, presence: 0, leadership: 0 }));
            }}
          >
            <option value="">— one with no sheet —</option>
            {chars.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name || 'Unnamed'}
              </option>
            ))}
          </select>
        </Field>
        {!s.commander.characterId && (
          <>
            <Field label="Name">
              <input value={s.commander.name} style={{ width: 120 }} onChange={(e) => change((x) => void (x[side].commander.name = e.target.value))} />
            </Field>
            {(['int', 'areaLore', 'presence', 'leadership'] as const).map((k) => (
              <Field key={k} label={{ int: 'Int', areaLore: 'Area Lore', presence: 'Pre', leadership: 'Leadership' }[k]}>
                <Stepper value={s.commander[k] ?? 0} min={k === 'int' || k === 'presence' ? -5 : 0} width={34} onChange={(v) => change((x) => void (x[side].commander[k] = v))} />
              </Field>
            ))}
          </>
        )}
      </div>
      <div className="small muted">
        Presence {signed(commander.scores.presence)}, Leadership {commander.scores.leadership}
        {penalty ? `, ${signed(penalty)} for baggage short (LoM line 4086)` : ''}; Intelligence {signed(commander.scores.int)}, Area Lore {commander.scores.areaLore}.
      </div>
      <div className="row small">
        {used ? (
          <span>
            Deployment Total <b>{used.total}</b> ({used.who}
            {dep?.commander && dep.lieutenant ? ', the commander’s own' : ''})
          </span>
        ) : (
          <>
            <button className="small primary" onClick={() => roll(s.commander, commander.scores, commander.c, 'commander')}>
              Roll the Deployment Total: {s.commander.name || 'the commander'}, {commander.scores.int + commander.scores.areaLore} + a stress die
            </button>
            {lt && (
              <>
                <span className="muted">or a lieutenant:</span>
                <select value={lt.id} onChange={(e) => setLieutenant(e.target.value)} aria-label="Lieutenant">
                  {chars.filter((c) => c.id !== s.commander.characterId).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name || 'Unnamed'}
                    </option>
                  ))}
                </select>
                <button className="small" onClick={() => { const x = scoresOf({ characterId: lt.id, name: lt.name }); roll({ characterId: lt.id, name: lt.name || 'Unnamed' }, x.scores, x.c, 'lieutenant'); }}>
                  The lieutenant rolls
                </button>
              </>
            )}
          </>
        )}
        {dep?.lieutenant && !dep.commander && (
          <button className="small" title="The commander’s own total must be used, even if lower (LoM line 4221)" onClick={() => roll(s.commander, commander.scores, commander.c, 'commander')}>
            The commander rolls instead (and must keep it)
          </button>
        )}
        <Field label="Magic on the ground" hint="the highest magnitude of a spell on the terrain or the troops’ deployment (LoM line 4246)">
          <Stepper value={s.magic ?? 0} min={0} max={20} width={34} onChange={(v) => change((x) => void (x[side].magic = v || undefined))} />
        </Field>
      </div>
    </div>
  );
}

/** The player characters who take part, each leading a combat group (line 4213). */
function Heroes({ saga, b }: { saga: Saga; b: Battle }) {
  const change = useBattleChange(saga.id, b.id);
  const players = usePlayerCharacters(saga.id).filter(canPlay);
  if (!players.length) return null;
  return (
    <div className="small">
      <b>Who takes part</b> <span className="muted">(each leads a combat group of fighters like them, and is the focal character of an event in turn)</span>
      <div className="row">
        {players.map((c) => (
          <label key={c.id} className="inline">
            <input
              type="checkbox"
              checked={b.heroes.includes(c.id)}
              onChange={(e) => change((x) => void (x.heroes = e.target.checked ? [...x.heroes, c.id] : x.heroes.filter((id) => id !== c.id)))}
            />{' '}
            {c.name || 'Unnamed'}
          </label>
        ))}
      </div>
    </div>
  );
}

// Game Table › Massed combat (Lords of Men, Chapter Eight). Raising an army comes first; the saga's
// armies are kept below it, with what the battle will need of each: its combat groups, its baggage and
// the Leadership its leaders lose for baggage short. The battle (Heroic Endeavors, line 4209) is fought
// on its card, second (BattleCard.tsx). The kinds of unit, folded, last.

import { Link, useParams } from 'react-router-dom';
import { BATTLE_SOURCES, NOBLE_TITLE_BY_ID, UNIT_KINDS, UNIT_KIND_DEFS, UNIT_KIND_BY_ID, VALUE_LABEL, WEALTH_LABEL } from '../../data/battle';
import type { Army, ArmyGroups } from '../../engine/armyTypes';
import { baggageNeeded, baggageShort, fightingGroups, groupsText, leadershipPenalty, mixture, raisedArmies, standingArmies } from '../../engine/battle';
import { useSaga, useSagaCharacters, useSagaCovenants } from '../../store/hooks';
import { useStore } from '../../store/store';
import { Card, Confirm, Empty, Field, HowItWorks, Stepper, Total, signed } from '../kit';
import { AtTable } from '../play';
import { RulesNote } from '../RulesNote';
import { R } from '../routes';
import { BattleCard } from './BattleCard';
import { RaiseArmyCard } from './RaiseArmyCard';

export default function BattlePage() {
  const { sagaId } = useParams();
  const saga = useSaga(sagaId);
  if (!saga) return <Empty>Saga not found.</Empty>;
  const usesLoM = saga.enabledBooks.length === 0 || saga.enabledBooks.includes('LoM');
  return (
    <AtTable>
      <div className="stack">
        <p className="small muted" style={{ marginTop: 0 }}>
          Massed combat is war in <i>Lords of Men</i>: a lord calls up vassals, allies and mercenaries, and the player characters lead them in battle. Raise an army here and it is kept for the
          battle; fight it on the card below, one event for each player character.
          {!usesLoM && ' Lords of Men is not among this saga’s books (Saga Overview → Books).'}
        </p>
        <RaiseArmyCard saga={saga} />
        <BattleCard saga={saga} />
        <ArmiesCard sagaId={saga.id} armies={standingArmies(saga.armies)} disbanded={raisedArmies(saga.armies).length - standingArmies(saga.armies).length} />
        <UnitKindsCard />
      </div>
    </AtTable>
  );
}

function ArmiesCard({ sagaId, armies, disbanded }: { sagaId: string; armies: Army[]; disbanded: number }) {
  const troupe = armies.filter((a) => a.side === 'troupe');
  const summary = armies.length
    ? `${armies.length} arm${armies.length === 1 ? 'y' : 'ies'}: ${armies.map((a) => `${a.name} (${fightingGroups(a.groups)})`).join(', ')}.`
    : 'None yet: raise one above.';
  return (
    <Card title="The saga’s armies" tour="battle-armies" fold="battle-armies" summary={summary}>
      {armies.length === 0 ? (
        <div className="small muted">No army yet. One raised above is kept here, for the battle.</div>
      ) : (
        <>
          <p className="small muted" style={{ marginTop: 0 }}>
            {troupe.length} on the troupe’s side, {armies.length - troupe.length} on the enemy’s. An army’s size is its combat groups of five, baggage left out.
          </p>
          {armies.map((a) => (
            <ArmyRow key={a.id} sagaId={sagaId} a={a} />
          ))}
        </>
      )}
      {disbanded > 0 && (
        <div className="small muted">
          {disbanded} disbanded, kept for their lords’ debts, the year’s spending and the Affinity roll’s penalties.
        </div>
      )}
    </Card>
  );
}

function ArmyRow({ sagaId, a }: { sagaId: string; a: Army }) {
  const updateSaga = useStore((s) => s.updateSaga);
  const s0 = useSaga(sagaId)!;
  const chars = useSagaCharacters(sagaId);
  const covs = useSagaCovenants(sagaId);
  const change = (fn: (x: Army) => void) => updateSaga(sagaId, (s) => void fn((s.armies ?? []).find((x) => x.id === a.id)!));
  const size = fightingGroups(a.groups);
  const short = baggageShort(a.groups);
  const lordChar = a.lord.characterId ? chars.find((c) => c.id === a.lord.characterId) : undefined;
  const lordCov = a.lord.covenantId ? covs.find((c) => c.id === a.lord.covenantId) : undefined;
  const parts = UNIT_KINDS.filter((k) => a.groups[k]).map((k) => ({ label: UNIT_KIND_BY_ID.get(k)!.label + (k === 'baggage' ? ' (not counted)' : ''), value: a.groups[k]! }));
  const rank = a.title ? `${NOBLE_TITLE_BY_ID.get(a.title)!.label}${a.wealth ? `, ${WEALTH_LABEL[a.wealth].toLowerCase()}` : ''}` : '';
  return (
    <div className="list-row" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 4 }}>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <b>{a.name}</b>
        <span className={`badge ${a.side === 'troupe' ? 'good' : 'bad'}`}>{a.side === 'troupe' ? 'the troupe’s' : 'the enemy’s'}</span>
      </div>
      <div className="small muted">
        Raised {a.season} {a.year} by{' '}
        {lordChar ? <Link to={R.character(sagaId, lordChar, 'overview')}>{a.lord.name}</Link> : lordCov ? <Link to={R.covenant(sagaId, lordCov.id)}>{a.lord.name}</Link> : a.lord.name}
        {rank ? ` (${rank})` : ''}.
        {a.affinity ? ` Affinity roll ${a.affinity.total}.` : ''}
        {a.hired?.pounds ? ` Mercenaries: ${a.hired.pounds} £ from the ${a.hired.from === 'treasury' ? 'treasury' : 'mercenary budget'}.` : ''}
        {a.hired?.loan ? ` Borrowed ${a.hired.loan.pounds} £, becoming ${WEALTH_LABEL[a.hired.loan.becomes].toLowerCase()}${a.hired.loan.repaid ? '; paid back' : ''}.` : ''}
      </div>
      <div className="small">
        <Total value={`${size} combat group${size === 1 ? '' : 's'}`} parts={parts} label="Combat groups" />: {groupsText(a.groups)}.
      </div>
      <div className={`small ${short ? 'warn-text' : 'muted'}`}>
        Baggage: {a.groups.baggage ?? 0} of the {baggageNeeded(a.groups)} it needs.
        {short ? ` Its leaders take ${signed(leadershipPenalty(a.groups))} to every total with Leadership (LoM line 4086): the battle card takes it off Event Totals, Morale and rallying.` : ''}
      </div>
      <div className="small muted">
        For every ten units: {mixture(a.groups).map((m) => `${m.per10} ${m.label} (a captain looks for ${m.wanted})`).join(', ')}.
      </div>
      <HowItWorks label="Change its numbers" summary="">
        <p className="small muted" style={{ margin: '0 0 4px' }}>
          For groups lost, renewed or come late. A lord may renew the cavalry at no cost during a war, and levies too if they can recruit peasants from outside their lands (LoM line 4106).
        </p>
        <GroupSteppers value={a.groups} onChange={(g) => change((x) => void (x.groups = g))} />
        <div className="row small" style={{ marginTop: 6, flexWrap: 'wrap' }}>
          <Field label="Whose side">
            <select value={a.side} onChange={(e) => change((x) => void (x.side = e.target.value as Army['side']))}>
              <option value="troupe">The troupe’s</option>
              <option value="enemy">The enemy’s</option>
            </select>
          </Field>
          <Confirm
            label="Disband"
            danger
            message={`Disband ${a.name}? It leaves the list and the battle. Its record is kept for ${a.lord.name}’s debt, the year’s spending and the Affinity roll’s penalties.`}
            onYes={() => change((x) => void (x.disbanded = { year: s0.currentYear, season: s0.currentSeason }))}
          />
        </div>
      </HowItWorks>
    </div>
  );
}

function GroupSteppers({ value, onChange }: { value: ArmyGroups; onChange: (g: ArmyGroups) => void }) {
  return (
    <div className="row small" style={{ flexWrap: 'wrap', gap: 8 }}>
      {UNIT_KINDS.map((k) => (
        <Field key={k} label={UNIT_KIND_BY_ID.get(k)!.label}>
          <Stepper value={value[k] ?? 0} min={0} width={44} onChange={(v) => onChange({ ...value, [k]: v })} />
        </Field>
      ))}
    </div>
  );
}

function UnitKindsCard() {
  return (
    <Card title="The kinds of unit" tour="battle-kinds" fold="battle-kinds" summary="Knights to baggage: what each is, its price and its figures in a fight.">
      <RulesNote book="LoM" line={BATTLE_SOURCES.stats.line} endLine={4476}>
        Each combat group is five men. Knights, serjeants and infantry fight as trained groups; the others become trained after a season together.
      </RulesNote>
      {UNIT_KIND_DEFS.map((k) => (
        <div key={k.id} className="list-row" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 2 }}>
          <div>
            <b>{k.label}</b>{' '}
            <span className="small muted">
              {k.value ? `${VALUE_LABEL[k.value]}, ${k.price} £ a group to hire` : 'not for hire'}; {k.trained ? 'trained' : 'untrained'}; Group Bonus {signed(k.groupBonus)}
            </span>
          </div>
          <div className="small">{k.gloss}</div>
          {k.arms.map((w) => (
            <div key={w.weapon} className="small muted">
              {w.weapon}: Init {signed(w.init)}, Atk {signed(w.atk)}, Def {signed(w.def)}, Dam {signed(w.dam)}, Soak {signed(w.soak)}
            </div>
          ))}
        </div>
      ))}
    </Card>
  );
}

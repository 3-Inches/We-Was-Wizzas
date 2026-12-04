// Game Table › Massed combat: raising an army (Lords of Men, Raising an Army, line 4090). Who raises it
// (a lord with a sheet, a covenant, or a lord the storyguide plays), what their vassals or soldiers
// bring, the allies an Affinity roll draws, an ally's forces, and the mercenaries their budget or
// treasury hires. "Raise the army" keeps it among the saga's armies, for the battle.

import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AFFINITY_BONUS, BATTLE_SOURCES, BUDGET_ROW_LABEL, FIGHTING_KINDS, NOBLE_TITLES, NOBLE_TITLE_BY_ID, UNIT_KIND_BY_ID, WEALTH_LABEL, type NobleTitle, type Wealth,
} from '../../data/battle';
import {
  addGroups, affinityModifiers, affinityTotal, alliedForces, alliedProportion, armyThisSeason, baggageNeeded, beginMuster, budgetFor, covenantSoldierGroups, fightingGroups, groupsText, hireCost,
  isLord, loanOptions, lordKey, musterOf, raiseArmy, rollAffinity, scutagePounds, vassalForces, vassalRow, wealthAfterLoan, wealthOf, withoutMusters, yearPurse, type ArmyPlan,
} from '../../engine/battle';
import type { ArmyGroups, ArmyLord } from '../../engine/armyTypes';
import { deriveCharacter } from '../../engine/character/derive';
import { lsd } from '../../engine/economy';
import { pay } from '../../engine/market';
import type { Character, Covenant, Saga } from '../../engine/types';
import { useGameData, usePlayerCharacters, usePlayerCovenants, useSagaCharacters, useSagaCovenants } from '../../store/hooks';
import { useStore } from '../../store/store';
import { uid } from '../../util/id';
import { Card, Confirm, Field, HowItWorks, Stepper, Total, signed } from '../kit';
import { ResultLog, canPlay, groupPeople } from '../play';
import { RulesNote } from '../RulesNote';

type LordChoice = { kind: 'character'; c: Character } | { kind: 'covenant'; cov: Covenant } | { kind: 'other' };

/** The lords and covenants who can raise an army, and the one to open on: a lord's sheet, a covenant with soldiers, else a lord the storyguide plays. */
function useLords(saga: Saga) {
  const chars = useSagaCharacters(saga.id);
  const covs = useSagaCovenants(saga.id);
  const mine = usePlayerCharacters(saga.id);
  const ownCovs = usePlayerCovenants(saga.id);
  return useMemo(() => {
    const groups = groupPeople(chars.filter((c) => canPlay(c) && isLord(c)), covs);
    const playerIds = new Set(mine.map((c) => c.id));
    return { groups, ownCovs, playerIds };
  }, [chars, covs, mine, ownCovs]);
}

export function RaiseArmyCard({ saga }: { saga: Saga }) {
  const { groups, ownCovs, playerIds } = useLords(saga);
  const [params] = useSearchParams();
  const lordChars = groups.flatMap((g) => g.people);
  const firstLord = lordChars.find((c) => playerIds.has(c.id) && !c.npc) ?? lordChars[0];
  const soldiered = ownCovs.find((c) => fightingGroups(covenantSoldierGroups(c).groups) > 0);
  const asked = params.get('who') ? `c:${params.get('who')}` : params.get('cov') ? `v:${params.get('cov')}` : '';
  const [pick, setPick] = useState(asked);
  const [round, setRound] = useState(0);
  const [lines, setLines] = useState<string[]>([]);
  const value =
    (pick.startsWith('c:') && lordChars.some((c) => `c:${c.id}` === pick)) || (pick.startsWith('v:') && ownCovs.some((c) => `v:${c.id}` === pick)) || pick === 'other'
      ? pick
      : firstLord
        ? `c:${firstLord.id}`
        : soldiered
          ? `v:${soldiered.id}`
          : 'other';
  const choice: LordChoice = value.startsWith('c:')
    ? { kind: 'character', c: lordChars.find((c) => `c:${c.id}` === value)! }
    : value.startsWith('v:')
      ? { kind: 'covenant', cov: ownCovs.find((c) => `v:${c.id}` === value)! }
      : { kind: 'other' };
  const who = choice.kind === 'character' ? choice.c.name || 'Unnamed' : choice.kind === 'covenant' ? choice.cov.name || 'The covenant' : 'a lord the storyguide plays';
  return (
    <Card title="Raise an army" tour="battle-raise" fold="battle-raise" startOpen summary={`For ${who}: vassals, allies and mercenaries.`}>
      <RulesNote book="LoM" line={BATTLE_SOURCES.raising.line} endLine={4204}>
        An army comes from a lord&apos;s household and vassals, the allies they draw, and the mercenaries they hire.
      </RulesNote>
      <Field label="Who raises it" hint="A lord is a character with the Landed Noble Virtue. A covenant musters its own soldiers and hires with its treasury.">
        <select value={value} onChange={(e) => setPick(e.target.value)}>
          {ownCovs.length > 0 && (
            <optgroup label="The players’ covenants">
              {ownCovs.map((c) => (
                <option key={c.id} value={`v:${c.id}`}>
                  {c.name || 'Unnamed covenant'}
                </option>
              ))}
            </optgroup>
          )}
          {groups.map((g) => (
            <optgroup key={g.label} label={g.label}>
              {g.people.map((c) => (
                <option key={c.id} value={`c:${c.id}`}>
                  {c.name || 'Unnamed'}
                </option>
              ))}
            </optgroup>
          ))}
          <option value="other">Someone else: a lord the storyguide plays</option>
        </select>
      </Field>
      <RaiseFor
        key={`${value}-${round}`}
        saga={saga}
        choice={choice}
        troupe={choice.kind === 'covenant' || (choice.kind === 'character' && playerIds.has(choice.c.id) && !choice.c.npc)}
        onRaised={(text) => {
          setLines((l) => [text, ...l]);
          setRound((r) => r + 1);
        }}
      />
      <ResultLog lines={lines} />
    </Card>
  );
}

const ZERO: ArmyGroups = {};

function KindSteppers({ value, onChange, price, max }: { value: ArmyGroups; onChange: (g: ArmyGroups) => void; price?: boolean; max?: number }) {
  return (
    <div className="row small" style={{ flexWrap: 'wrap', gap: 8 }}>
      {FIGHTING_KINDS.map((k) => {
        const def = UNIT_KIND_BY_ID.get(k)!;
        return (
          <Field key={k} label={price ? `${def.label} (${def.price} £)` : def.label}>
            <Stepper value={value[k] ?? 0} min={0} max={max} width={44} onChange={(v) => onChange({ ...value, [k]: v })} />
          </Field>
        );
      })}
    </div>
  );
}

function RaiseFor({ saga, choice, troupe, onRaised }: { saga: Saga; choice: LordChoice; troupe: boolean; onRaised: (text: string) => void }) {
  const data = useGameData(saga);
  const putSagaState = useStore((s) => s.putSagaState);
  const updateSaga = useStore((s) => s.updateSaga);
  const c = choice.kind === 'character' ? choice.c : undefined;
  const cov = choice.kind === 'covenant' ? choice.cov : undefined;
  const d = useMemo(() => (c ? deriveCharacter(c, data, saga.houseRules) : undefined), [c, data, saga.houseRules]);
  const when = { year: saga.currentYear, season: saga.currentSeason };
  const [otherName, setOtherName] = useState('');
  const [titlePick, setTitle] = useState<NobleTitle>('landed-noble');
  const [wealthPick, setWealth] = useState<Wealth>();
  const [homePick, setHomeGround] = useState(true);
  const [side, setSide] = useState<'troupe' | 'enemy'>(troupe ? 'troupe' : 'enemy');
  const [scutage, setScutage] = useState(0);
  const [bonusPick, setBonus] = useState<number>();
  const [divided, setDivided] = useState(false);
  const [pre, setPre] = useState(0);
  const [lead, setLead] = useState(0);
  const [ticks, setTicks] = useState<Record<string, boolean>>({});
  const [ally, setAlly] = useState<ArmyGroups>(ZERO);
  const [hire, setHire] = useState<ArmyGroups>(ZERO);
  const [loanId, setLoanId] = useState('');
  const [name, setName] = useState('');
  const [err, setErr] = useState('');

  const isCov = !!cov;
  const lordName = c ? c.name || 'Unnamed' : cov ? cov.name || 'The covenant' : otherName.trim() || 'The lord';
  const lord: ArmyLord = c ? { characterId: c.id, name: lordName } : cov ? { covenantId: cov.id, name: lordName } : { name: otherName.trim() };
  const named = !!lordKey(lord);

  // A muster begun this season holds the roll, and the rank, wealth and home ground it was made at (owner point 2).
  const muster = isCov ? undefined : musterOf(saga.armies, lord, when);
  const roll = muster?.affinity;
  const borrowed = isCov ? undefined : wealthAfterLoan(saga.armies, lord);
  const sheetWealth = c ? wealthOf(c) : undefined;
  const title = muster?.title ?? titlePick;
  const wealth: Wealth = muster?.wealth ?? borrowed?.wealth ?? sheetWealth ?? wealthPick ?? 'average';
  const homeGround = muster?.homeGround ?? homePick;
  const bonus = bonusPick ?? NOBLE_TITLE_BY_ID.get(title)!.affinity;
  const wealthWhy = borrowed ? `${WEALTH_LABEL[borrowed.wealth]} since borrowing for ${borrowed.army.name} (LoM line 4177)` : c ? 'from their sheet: the Wealthy Virtue or the Poor Flaw' : '';
  const pendingOthers = choice.kind === 'other' && !named ? (saga.armies ?? []).filter((a) => a.draft && !a.lord.characterId && !a.lord.covenantId && a.year === when.year && a.season === when.season) : [];

  // what the lord's own people bring
  const core = isCov ? ZERO : vassalForces(title, wealth, homeGround);
  const knights = core.knights ?? 0;
  const scut = Math.min(scutage, knights);
  const vassals = isCov ? ZERO : { ...core, knights: knights - scut };
  const soldiers = cov ? covenantSoldierGroups(cov) : undefined;

  // the Affinity roll: Presence + Leadership + Affinity + the modifiers (line 4118)
  const mods = isCov ? [] : affinityModifiers({ saga, lord, wealth, d, title: c ? undefined : title });
  const isOn = (id: string, auto: boolean) => ticks[id] ?? auto;
  const chosen = mods.filter((m) => isOn(m.id, m.on));
  const presence = d ? d.characteristics.Pre.value : pre;
  const leadership = d ? d.abilities.filter((a) => a.abilityId === 'leadership').reduce((m, a) => Math.max(m, a.total), 0) : lead;
  const input = { presence, leadership, bonus, divided, mods: chosen.map((m) => ({ label: m.label, value: m.mod })) };
  const before = affinityTotal(input);
  const allied = roll ? alliedForces(core, roll.mult) : ZERO;
  const noRoll = bonus === 0 ? 'A lord with no Affinity leads no region, and calls no allies (LoM line 4116).' : !named ? 'Name the lord first: the roll stands, and is kept under their name.' : '';

  // the mercenaries, and what pays for them
  const loans = isCov ? [] : loanOptions(title, wealth);
  const loan = loans.find((l) => l.id === loanId);
  const budget = isCov ? undefined : budgetFor(title, wealth, loan, scutagePounds(scut), yearPurse(saga.armies, lord, saga.currentYear));
  const cost = hireCost(hire);
  const funds = cov ? cov.finances.treasury : (budget?.pounds ?? 0);
  const over = cost > funds + 1e-9;

  const parts: ArmyPlan['parts'] = isCov
    ? [{ source: 'soldiers', groups: soldiers!.groups }]
    : [{ source: 'vassals', groups: vassals }, { source: 'affinity', groups: allied }];
  parts.push({ source: 'ally', groups: ally }, { source: 'mercenaries', groups: hire });
  const all = addGroups(...parts.map((p) => p.groups));
  const total = fightingGroups(all);
  const why = total === 0 ? 'Nothing to raise yet: hire some mercenaries, or add an ally’s forces.' : over ? `The mercenaries cost ${cost} £; ${cov ? `${lordName}’s treasury holds ${lsd(funds)}` : `the budget is ${funds} £`}.` : '';

  const rollNow = () => {
    const r = rollAffinity(input);
    const m = beginMuster(lord, { title, wealth, homeGround }, r, when, uid());
    updateSaga(saga.id, (s) => void (s.armies = [m, ...withoutMusters(s.armies, lord, when)]));
  };

  const raise = () => {
    setErr('');
    const plan: ArmyPlan = {
      name, lord, side, homeGround: isCov ? undefined : homeGround, parts,
      ...(isCov ? {} : { title, wealth }),
      ...(roll ? { affinity: roll } : {}),
      ...(cost || scut || loan ? { hired: { pounds: cost, from: isCov ? 'treasury' : 'budget', ...(scut ? { scutage: scutagePounds(scut) } : {}), ...(loan ? { loan: { becomes: loan.becomes, pounds: loan.pounds } } : {}) } } : {}),
    } as ArmyPlan;
    const army = raiseArmy(plan, when, uid());
    const next = structuredClone(saga);
    next.armies = [army, ...withoutMusters(next.armies, lord, when)];
    const covs: Covenant[] = [];
    if (cov && cost) {
      const x = structuredClone(cov);
      const fail = pay({ kind: 'covenant', cov: x }, cost, `Mercenaries hired for ${army.name}`, when);
      if (fail) return setErr(fail);
      covs.push(x);
    }
    putSagaState({ saga: next, characters: [], covenants: covs });
    const g = fightingGroups(army.groups);
    const paid = cov && cost ? ` ${lsd(cost)} paid from ${lordName}’s treasury.` : '';
    const loanText = loan && c ? ` ${lordName} borrowed ${loan.pounds} £ and is ${WEALTH_LABEL[loan.becomes].toLowerCase()} from now on: change Wealthy or Poor on their sheet, as the troupe decides.` : '';
    onRaised(`Raised ${army.name}: ${g} combat group${g === 1 ? '' : 's'}, with ${groupsText(army.groups)}.${paid}${loanText} It is kept under The saga’s armies.`);
  };

  const titleDef = NOBLE_TITLE_BY_ID.get(title)!;
  const row = vassalRow(title, wealth);
  const already = armyThisSeason(saga.armies, lord, when);
  const nameField = choice.kind === 'other' && (
    <Field label="The lord’s name">
      <input value={otherName} onChange={(e) => setOtherName(e.target.value)} placeholder="Count Otto" />
    </Field>
  );
  if (already)
    return (
      <div className="stack" style={{ gap: 8 }}>
        {nameField}
        <div className="small muted">
          {lordName} raised {already.name} this season{already.disbanded ? ', since disbanded' : ''}. A lord raises one army a season: its vassals and allies come once. Groups that come late, or mercenaries hired after, go on the army’s own numbers under The saga’s armies.
        </div>
      </div>
    );
  return (
    <div className="stack" style={{ gap: 8 }}>
      {nameField}
      {pendingOthers.length > 0 && (
        <div className="row small" style={{ flexWrap: 'wrap' }}>
          <span className="muted">Musters begun this season:</span>
          {pendingOthers.map((a) => (
            <button key={a.id} onClick={() => setOtherName(a.lord.name)}>
              {a.lord.name}
            </button>
          ))}
        </div>
      )}
      {!isCov &&
        (muster ? (
          <div className="small">
            <b>{titleDef.label}</b>, {WEALTH_LABEL[wealth].toLowerCase()}, {homeGround ? 'on home ground' : 'away from home ground'}: as the Affinity roll was made this season, and they stand with it.
          </div>
        ) : (
          <div className="row small" style={{ flexWrap: 'wrap' }}>
            <Field label="Rank" hint={c && title !== 'landed-noble' ? 'Their sheet has Landed Noble: a greater rank is the Great Noble Virtue (LoM line 1462).' : titleDef.gloss}>
              <select
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value as NobleTitle);
                  setBonus(undefined);
                  setLoanId('');
                }}
              >
                {NOBLE_TITLES.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
            </Field>
            {wealthWhy ? (
              <Field label="Wealth" hint={wealthWhy}>
                <span className="row" style={{ gap: 6 }}>
                  {WEALTH_LABEL[wealth]}
                  {borrowed && (
                    <Confirm
                      label="Paid back"
                      message={`${lordName} paid back the ${borrowed.army.hired!.loan!.pounds} £ borrowed for ${borrowed.army.name}, with the spoils of war or through stories (LoM line 4177)? Their wealth is ${c ? 'their sheet’s' : 'the troupe’s to choose'} again.`}
                      onYes={() => updateSaga(saga.id, (s) => void ((s.armies ?? []).find((x) => x.id === borrowed.army.id)!.hired!.loan!.repaid = true))}
                    />
                  )}
                </span>
              </Field>
            ) : (
              <Field label="Wealth" hint="The Wealthy Virtue or the Poor Flaw">
                <select
                  value={wealth}
                  onChange={(e) => {
                    setWealth(e.target.value as Wealth);
                    setLoanId('');
                  }}
                >
                  {(['poor', 'average', 'wealthy'] as Wealth[]).map((w) => (
                    <option key={w} value={w}>
                      {WEALTH_LABEL[w]}
                    </option>
                  ))}
                </select>
              </Field>
            )}
            <label className="inline">
              <input type="checkbox" checked={homeGround} onChange={(e) => setHomeGround(e.target.checked)} /> on home ground (levies come)
            </label>
          </div>
        ))}

      {isCov ? (
        <div className="small">
          <b>The covenant’s soldiers:</b> {fightingGroups(soldiers!.groups) ? groupsText(soldiers!.groups) : 'none in groups of five'}
          {soldiers!.spare ? `, and ${soldiers!.spare} soldier${soldiers!.spare === 1 ? '' : 's'} too few for a group` : ''}. They are kept on the covenant’s Soldiers card.
        </div>
      ) : (
        <div className="small">
          <b>Vassals</b> ({row.label}): {groupsText(vassals)}
          {!homeGround && row.levies ? `; ${row.levies} groups of levies come only on home ground` : ''}.
          {knights > 0 && (
            <div className="row" style={{ marginTop: 4 }}>
              <Field label="Groups of knights paying scutage instead" hint={`2 £ a knight, five to a group, to the mercenary budget (LoM line 943): ${scutagePounds(scut)} £.`}>
                <Stepper value={scut} min={0} max={knights} width={40} onChange={setScutage} />
              </Field>
            </div>
          )}
        </div>
      )}

      {!isCov && (
        <div className="small" data-tour="battle-affinity">
          <b>Allies.</b> A lord who leads a region calls lesser nobles to the banner: Presence + Leadership + Affinity + a simple die. 6 brings half their own vassal army again, 12 as many, 18 double, 24 treble.
          {roll ? (
            <div>
              Affinity roll: <Total value={roll.total} parts={roll.parts} label="Affinity roll" />. {alliedProportion(roll.total) ? `${alliedProportion(roll.total)!.label}: allies bring ${groupsText(allied)}.` : 'Under 6: no allies come.'} A roll made stands.
            </div>
          ) : (
            <>
              <div className="row" style={{ flexWrap: 'wrap', marginTop: 4 }}>
                {!d && (
                  <>
                    <Field label="Presence">
                      <Stepper value={pre} min={-5} max={5} width={34} onChange={setPre} />
                    </Field>
                    <Field label="Leadership">
                      <Stepper value={lead} min={0} max={20} width={34} onChange={setLead} />
                    </Field>
                  </>
                )}
                <Field label="Affinity" hint="The lord’s standing in the region (LoM line 1038)">
                  <select value={bonus} onChange={(e) => setBonus(Number(e.target.value))}>
                    {AFFINITY_BONUS.map((a) => (
                      <option key={a.value} value={a.value}>
                        {a.label}
                      </option>
                    ))}
                  </select>
                </Field>
                <label className="inline">
                  <input type="checkbox" checked={divided} onChange={(e) => setDivided(e.target.checked)} /> the region is divided between two warring affinities (halved)
                </label>
              </div>
              <HowItWorks label="The book’s modifiers" summary={chosen.length ? `Modifiers: ${chosen.map((m) => `${m.label.replace(/^The lord has (the |a )?/, '')} ${signed(m.mod)}`).join('; ')}.` : 'No modifiers ticked.'}>
                {mods.map((m) => (
                  <label key={m.id} className="inline" style={{ display: 'flex' }}>
                    <input type="checkbox" checked={isOn(m.id, m.on)} onChange={(e) => setTicks({ ...ticks, [m.id]: e.target.checked })} /> {m.label} ({signed(m.mod)}){m.why ? <span className="muted">: {m.why}</span> : null}
                  </label>
                ))}
              </HowItWorks>
              {noRoll ? (
                <div className="muted">{noRoll}</div>
              ) : (
                <div className="row" style={{ flexWrap: 'wrap' }}>
                  <span>
                    Before the die: <Total value={signed(before.total)} parts={before.parts} label="Affinity roll" />
                  </span>
                  <button onClick={rollNow}>Roll Affinity</button>
                </div>
              )}
            </>
          )}
        </div>
      )}

      <HowItWorks label="An ally’s forces" summary={fightingGroups(ally) ? `From an ally or agent: ${groupsText(ally)}.` : 'An ally or agent may lend forces, with the troupe’s approval (LoM line 4110).'}>
        <KindSteppers value={ally} onChange={setAlly} />
      </HowItWorks>

      <div className="small" data-tour="battle-mercenaries">
        <b>Mercenaries.</b>{' '}
        {cov ? (
          <>A covenant hires with what its treasury holds: {lsd(cov.finances.treasury)}.</>
        ) : (
          <>
            A noble hires from the money they usually spend on luxuries, a year’s at a time: <Total value={`${budget!.pounds} £`} parts={budget!.parts} label="Mercenary budget" /> ({BUDGET_ROW_LABEL[title]}, {WEALTH_LABEL[loan?.becomes ?? wealth].toLowerCase()}).
          </>
        )}
        {loans.length > 0 && (
          <div className="row" style={{ marginTop: 4 }}>
            <Field label="Borrow against their income" hint="A Poor lord may not. A banker must be found, and it takes weeks.">
              <select value={loanId} onChange={(e) => setLoanId(e.target.value)}>
                <option value="">No loan</option>
                {loans.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.text}
                  </option>
                ))}
              </select>
            </Field>
          </div>
        )}
        <KindSteppers value={hire} onChange={setHire} price />
        {cost > 0 && <div className={over ? 'bad-text' : 'muted'}>Hired: {cost} £ of {cov ? lsd(funds) : `${funds} £`}.</div>}
      </div>

      <div className="row small" style={{ flexWrap: 'wrap' }}>
        <Field label="Name">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder={`${lordName}’s army`} />
        </Field>
        <Field label="Whose side">
          <select value={side} onChange={(e) => setSide(e.target.value as 'troupe' | 'enemy')}>
            <option value="troupe">The troupe’s</option>
            <option value="enemy">The enemy’s</option>
          </select>
        </Field>
      </div>
      <div className="small">
        <b>The army:</b> {total} combat group{total === 1 ? '' : 's'}
        {total ? `, with ${baggageNeeded(all)} unit${baggageNeeded(all) === 1 ? '' : 's'} of baggage it needs (one for every ten)` : ''}.
      </div>
      <div className="row">
        <button className="primary" disabled={!!why} onClick={raise}>
          Raise the army
        </button>
        {why && <span className="small muted">{why}</span>}
      </div>
      {err && <div className="small bad-text">{err}</div>}
    </div>
  );
}

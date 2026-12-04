// The aftermath of a battle (Lords of Men, The Aftermath of Battle, line 4446): who won, Confidence
// for the victors and a Reputation for the army's leader, and the wounded after a chirurgeon's care.
// The rules are in engine/battlefield.ts. The troupe decides who won: the events suggest it.

import { useState } from 'react';
import { Link } from 'react-router-dom';
import { BATTLEFIELD_SOURCES } from '../../data/battlefield';
import type { Battle } from '../../engine/armyTypes';
import { OUTCOME_TEXT, afterTreatment, eventsTally, gainReputation, hasConfidence, likelyOutcome, victoryConfidence } from '../../engine/battlefield';
import { deriveCharacter } from '../../engine/character/derive';
import { and } from '../../engine/seasonTold';
import type { Character, Saga } from '../../engine/types';
import { useGameData, useSagaCharacters } from '../../store/hooks';
import { useStore } from '../../store/store';
import { Field } from '../kit';
import { canPlay } from '../play';
import { R } from '../routes';
import { RulesNote } from '../RulesNote';

const AFTER_TREATMENT: Record<ReturnType<typeof afterTreatment>, string> = {
  stays: 'cannot travel (a wound penalty of −6 or worse)',
  slow: 'can travel, but cannot keep pace with the army (−3 or worse)',
  marches: 'marches on with the army',
};

type Outcome = NonNullable<Battle['outcome']>;

/** End the battle: its outcome, and what the victors gain, given once. */
export function BattleAftermath({ saga, b, say }: { saga: Saga; b: Battle; say: (t: string[]) => void }) {
  const chars = useSagaCharacters(saga.id);
  const data = useGameData(saga);
  const putSagaState = useStore((s) => s.putSagaState);
  const likely = likelyOutcome(b) ?? 'truce';
  const [outcome, setOutcome] = useState<Outcome>(likely);
  const commander = b.troupe.commander.characterId ? chars.find((c) => c.id === b.troupe.commander.characterId) : undefined;
  const [repText, setRepText] = useState('');
  const tally = eventsTally(b);
  // the living: a hero who fell in the battle gains no Confidence
  const heroes = b.heroes.map((id) => chars.find((c) => c.id === id)).filter((c): c is Character => !!c && canPlay(c));
  const victors = [...heroes, ...(commander && canPlay(commander) && !heroes.includes(commander) ? [commander] : [])].filter(hasConfidence);
  const points = victoryConfidence({ events: b.events, outcome });
  const reputation = repText.trim() || (b.name ? `Victor at ${b.name.replace(/^The /, 'the ')}` : 'Victorious commander');
  const open = b.events.some((e) => e.won === undefined);

  const end = () => {
    // only those it changes: the victors and the commander
    const changes = outcome === 'won' ? [...victors, ...(commander && !victors.includes(commander) ? [commander] : [])] : [];
    const next = { saga: structuredClone(saga), characters: structuredClone(changes), covenants: [] };
    const nb = next.saga.battles?.find((x) => x.id === b.id);
    if (!nb || nb.outcome) return;
    nb.outcome = outcome;
    nb.ended = { year: saga.currentYear, season: saga.currentSeason };
    const lines = [`${b.name || 'The battle'} is over: ${OUTCOME_TEXT[outcome].toLowerCase()}.`];
    if (outcome === 'won') {
      const to: string[] = [];
      for (const v of victors) {
        const c = next.characters.find((x) => x.id === v.id);
        if (!c || !points) continue;
        c.confidence.points += points;
        to.push(c.id);
      }
      nb.rewards = { confidence: points, to };
      if (to.length) lines.push(`${and(to.map((id) => chars.find((c) => c.id === id)?.name || 'Unnamed'))} gain ${points} Confidence Point${points === 1 ? '' : 's'}, one for each event won.`);
      const lead = commander && next.characters.find((x) => x.id === commander.id);
      if (lead) {
        const r = gainReputation(lead, reputation, 'Local', 1);
        nb.rewards.reputation = { characterId: lead.id, text: r.text };
        lines.push(`${lead.name || 'The commander'} gains 1 experience point toward the Reputation “${r.text}” (now ${r.score}).`);
      } else lines.push('The army’s leader, a storyguide character, gains 1 experience point toward a Reputation.');
    }
    putSagaState(next);
    say(lines);
  };

  return (
    <details className="small" data-tour="battle-aftermath" style={{ marginTop: 4 }}>
      <summary>
        <b>End the battle</b> ({tally.won} event{tally.won === 1 ? '' : 's'} won, {tally.lost} lost)
      </summary>
      <div className="stack" style={{ gap: 6, marginTop: 6 }}>
        <div className="muted">The events suggest: {OUTCOME_TEXT[likely].toLowerCase()}. The troupe decides: a side that concedes or flees has lost.</div>
        <Field label="Outcome">
          <select value={outcome} onChange={(e) => setOutcome(e.target.value as Outcome)}>
            {(Object.keys(OUTCOME_TEXT) as Outcome[]).map((o) => (
              <option key={o} value={o}>
                {OUTCOME_TEXT[o]}
              </option>
            ))}
          </select>
        </Field>
        {outcome === 'won' && (
          <>
            <div>
              {victors.length
                ? `${and(victors.map((c) => c.name || 'Unnamed'))} gain ${points} Confidence Point${points === 1 ? '' : 's'}, one for each event won, whether they took part in it or not.`
                : 'No player character with Confidence fought in it.'}
            </div>
            {commander && (
              <Field label={`${commander.name || 'The commander'}’s Reputation`} hint="1 experience point toward an appropriate Reputation; a new one starts at 1">
                <input value={repText} placeholder={reputation} list="battle-reputations" onChange={(e) => setRepText(e.target.value)} />
                <datalist id="battle-reputations">
                  {commander.reputations.map((r) => (
                    <option key={r.uid} value={r.text} />
                  ))}
                </datalist>
              </Field>
            )}
          </>
        )}
        {heroes.length > 0 && (
          <div>
            <b>The wounded</b>, tended by a chirurgeon whose Chirurgy equals their weapon skill (Art &amp; Academe, page 43). After treatment:
            <ul style={{ margin: '2px 0 0 18px', padding: 0 }}>
              {heroes.map((c) => {
                const p = deriveCharacter(c, data, saga.houseRules).currentWoundPenalty;
                return (
                  <li key={c.id}>
                    {c.name || 'Unnamed'}: {p ? `${p}, ` : 'unhurt, '}
                    {AFTER_TREATMENT[afterTreatment(p)]}.
                  </li>
                );
              })}
            </ul>
            <Link to={R.table(saga.id, 'overview')}>Treat the wounds (Overview › Health &amp; recovery) →</Link>
          </div>
        )}
        <div className="muted">Prisoners: men of rank are ransomed; characters with some social standing may claim the ransoms they capture. A captured magus is likely ransomed to their covenant.</div>
        {open && <div className="muted">An event is still being fought: mark it won or lost first.</div>}
        <button className="primary" disabled={open} onClick={end}>
          End the battle: {outcome === 'won' ? 'won' : outcome === 'lost' ? 'lost' : 'a truce'}
        </button>
        <RulesNote book="LoM" line={BATTLEFIELD_SOURCES.aftermath.line} endLine={4452}>
          The Aftermath of Battle: Confidence for each event won, a Reputation for the leader, the wounded and prisoners.
        </RulesNote>
      </div>
    </details>
  );
}

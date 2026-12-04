// The Game Table's Overview: what needs attention, what is coming, the covenants' money and loyalty at
// a glance, quick changes, experience after a story, a quick die, and a list of what comes up in play
// with a link straight to where it is done. Seasons, Dice, the Market, City & Guild and Massed combat are its other pages.

import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { deriveCharacter, type DerivedCharacter } from '../../engine/character/derive';
import { validateCharacter } from '../../engine/character/validate';
import { deriveCovenant, type DerivedCovenant } from '../../engine/covenant';
import { DEFAULT_YEAR_END, loyaltyAttitude, planYearEnd } from '../../engine/covenantYear';
import { onStrike } from '../../engine/covenfolk';
import { laborForecast } from '../../engine/workshop';
import { describeStress, simpleDie, stressDie } from '../../engine/dice';
import { isDue } from '../../engine/hookEvents';
import { ComingUpCard, StoriesCard } from './CalendarCards';
import { lsd } from '../../engine/economy';
import { loggedThisSeason, resolveStanding } from '../../engine/time';
import { inPlay } from '../../engine/yearEnd';
import type { Character, Covenant } from '../../engine/types';
import { visText } from '../../engine/vis';
import { useGameData, usePlayerCharacters, usePlayerCovenants, useSaga, useSagaCharacters, useSagaCovenants } from '../../store/hooks';
import { tribunalBook } from '../../data/livingCovenants';
import { NewsCard } from './TribunalPage';
import { useStore } from '../../store/store';
import { R } from '../routes';
import { LoyaltyEvent } from '../covenant/FinancesTab';
import { AfterStoryCard } from './AfterStoryCard';
import { RecoveryCard } from './RecoveryCard';
import { ConfidenceCard } from './ConfidenceCard';
import { useLandOn } from '../play';
import { ARTS, ART_NAMES, type Art } from '../../data';
import { addVis } from '../../engine/vis';
import { uid } from '../../util/id';
import { Card, Empty, Field, Stepper } from '../kit';

interface Attention {
  level: 'bad' | 'warn' | 'info';
  text: string;
  to: string;
  go: string;
}

export default function DashboardPage() {
  const { sagaId } = useParams();
  // a sheet's link lands on the card it names: Health & recovery, Confidence & Faith
  useLandOn();
  const saga = useSaga(sagaId);
  const data = useGameData(saga);
  // the players' characters and covenants; the Tribunal's living covenants move with the clock but are shown on their own
  const allChars = useSagaCharacters(sagaId);
  const allCovs = useSagaCovenants(sagaId);
  const chars = usePlayerCharacters(sagaId);
  const covs = usePlayerCovenants(sagaId);
  const [roll, setRoll] = useState('');
  const derived = useMemo(() => (saga ? new Map(chars.map((c) => [c.id, deriveCharacter(c, data, saga.houseRules)])) : new Map<string, DerivedCharacter>()), [chars, data, saga]);
  const dcs = useMemo(() => new Map(covs.map((cov) => [cov.id, deriveCovenant(cov, data, chars)])), [covs, data, chars]);
  if (!saga) return <Empty>Saga not found.</Empty>;
  const S = `/saga/${saga.id}`;
  const { currentYear: year, currentSeason: season } = saga;
  const playing = chars.filter(inPlay);
  // the players' covenant: the one with the most magi, then the most characters in play
  const weight = (c: Covenant) => playing.filter((p) => c.memberIds.includes(p.id)).reduce((t, p) => t + (p.type === 'magus' ? 100 : 1), 0);
  const home = [...covs].sort((a, b) => weight(b) - weight(a))[0];
  const sheet = (c: Character, tab?: string) => `${S}/character/${c.id}${c.creation.finalized ? '' : '/create'}${tab ? `?tab=${tab}` : ''}`;
  const covLink = (cov: Covenant | undefined, tab?: string) => (cov ? `${S}/covenant/${cov.id}${tab ? `?tab=${tab}` : ''}` : S);

  // ---------------------------------------------------------------- what needs attention
  const attention: Attention[] = [];
  for (const cov of covs) {
    const dc = dcs.get(cov.id) as DerivedCovenant;
    const plan = planYearEnd(cov, dc, DEFAULT_YEAR_END);
    const name = cov.name || 'The covenant';
    if (cov.finances.treasury + plan.balance < 0) attention.push({ level: 'bad', text: `${name} runs short by the year's end: ${lsd(cov.finances.treasury)} in the treasury, ${lsd(plan.balance)} for the year.`, to: covLink(cov, 'folk&sub=money'), go: 'Finances' });
    if (dc.loyalty.score <= -3) attention.push({ level: 'bad', text: `${name}: Prevailing Loyalty ${dc.loyalty.score}, crises of faithfulness come like a Hook.`, to: covLink(cov, 'folk&sub=loyalty'), go: 'Loyalty' });
    for (const hb of cov.hooksBoons.filter((h) => isDue(h, year, season)))
      attention.push({ level: 'bad', text: `${name}: ${hb.name} has come due${/disaster/i.test(hb.name) ? '' : ': play its story and roll it'}.`, to: covLink(cov, 'hooks'), go: 'Hooks' });
    if (onStrike(cov)) attention.push({ level: 'warn', text: `${name}: the covenfolk's guild is on strike; laborers and craftsmen save nothing.`, to: covLink(cov, 'hooks'), go: 'Guild Hook' });
    for (const i of dc.issueList.slice(0, 3)) attention.push({ level: 'warn', text: `${name}: ${i.message}`, to: covLink(cov, 'overview'), go: 'Covenant' });
    if (dc.issueList.length > 3) attention.push({ level: 'info', text: `${name}: ${dc.issueList.length - 3} more to look at.`, to: covLink(cov, 'overview'), go: 'Covenant' });
  }
  for (const c of chars) {
    const d = derived.get(c.id);
    const who = c.name || 'Unnamed';
    if (!c.creation.finalized) {
      attention.push({ level: 'info', text: `${who} is still being made; time does not move them.`, to: sheet(c), go: 'Finish' });
      continue;
    }
    // what the seasons left to settle: a Warping Virtue or Flaw, a death to confirm, a Twilight to roll
    for (const o of c.owed ?? []) attention.push({ level: 'bad', text: `${who}: ${o.text}`, to: R.seasonsFor(saga.id, undefined, 'seasons-resolve'), go: 'Resolve' });
    if (c.wounds.dead) continue;
    const w = c.wounds;
    const hurt = [w.light && `${w.light} Light`, w.medium && `${w.medium} Medium`, w.heavy && `${w.heavy} Heavy`, w.incapacitating && `${w.incapacitating} Incapacitating`].filter(Boolean);
    if (hurt.length) attention.push({ level: w.heavy || w.incapacitating ? 'bad' : 'warn', text: `${who}: ${hurt.join(', ')} wound${hurt.length > 1 || (w.light ?? 0) > 1 ? 's' : ''} to recover from.`, to: '#table-recovery', go: 'Recovery' });
    if (c.longTermFatigueLost > 0) attention.push({ level: 'warn', text: `${who}: ${c.longTermFatigueLost} Long-Term Fatigue level${c.longTermFatigueLost > 1 ? 's' : ''} lost.`, to: '#table-recovery', go: 'Recovery' });
    if (c.hungerLost) attention.push({ level: 'warn', text: `${who}: ${c.hungerLost} Fatigue level${c.hungerLost > 1 ? 's' : ''} lost to Hunger for (Form) Magic, back only as vis is eaten.`, to: '#table-recovery', go: 'Recovery' });
    if (c.illnesses?.length) attention.push({ level: 'warn', text: `${who} is ill.`, to: '#table-recovery', go: 'Recovery' });
    if (c.workshop && c.workshop.laborPoints < 0) attention.push({ level: 'warn', text: `${who}'s workshop is short of Labor Points (${c.workshop.laborPoints}).`, to: R.seasonsFor(saga.id, c.id, 'workshop-season'), go: 'Workshop' });
    if (d) {
      // the business's year: short by the time the year closes, unless more seasons go to the work
      const fc = c.workshop && c.workshop.laborPoints >= 0 ? laborForecast(c, d, year, season) : undefined;
      if (fc?.short)
        attention.push({
          level: 'warn',
          text: `${who}'s workshop will be ${-fc.atYearEnd} Labor Points short when the year closes: ${fc.now} now, ${fc.workSeasons} work season${fc.workSeasons === 1 ? '' : 's'} left at ${fc.perSeason}, upkeep ${fc.upkeep}.`,
          to: R.seasonsFor(saga.id, c.id, 'workshop-season'),
          go: 'Plan the work',
        });
      const errs = validateCharacter(d, data, saga.houseRules).filter((i) => i.severity === 'error').length;
      if (errs) attention.push({ level: 'warn', text: `${who}: ${errs} rules problem${errs > 1 ? 's' : ''} on the sheet.`, to: sheet(c, 'rules'), go: 'Rules check' });
      if (!loggedThisSeason(c, year, season).length && resolveStanding(c, d, year).kind === 'none') attention.push({ level: 'info', text: `${who} does nothing this season.`, to: R.seasonsFor(saga.id, c.id, 'table-plan'), go: 'Plan' });
    }
  }

  // the Tribunal's approaches waiting for an answer
  const approaches = (saga.tribunalNews ?? []).filter((n) => n.kind === 'approach' && !n.done);
  for (const n of approaches.slice(0, 3)) attention.push({ level: 'warn', text: `${allCovs.find((c) => c.id === n.covenantId)?.name ?? 'The Tribunal'}: ${n.text}`, to: R.table(saga.id, 'society'), go: 'News' });
  if (approaches.length > 3) attention.push({ level: 'info', text: `${approaches.length - 3} more from the Tribunal.`, to: R.table(saga.id, 'society'), go: 'News' });

  const living = allCovs.some((c) => c.living);

  return (
    <div className="stack">
      <div className="grid grid-2">
        <Card title={`Needs attention${attention.length ? ` (${attention.length})` : ''}`} className="accent" tour="table-attention">
          {attention.length === 0 && <div className="small muted">Nothing: everyone is well, the treasury holds and the rules check is clean.</div>}
          {attention.map((a, i) => (
            <div key={i} className="list-row small">
              <span className={`badge ${a.level === 'bad' ? 'bad' : a.level === 'warn' ? 'warn' : ''}`}>{a.level === 'bad' ? '!' : a.level === 'warn' ? '•' : 'i'}</span>
              <span style={{ flex: '1 1 200px' }}>{a.text}</span>
              {a.to.startsWith('#') ? <GoDown tour={a.to.slice(1)} label={`${a.go} ↓`} /> : <Link to={a.to}>{a.go} →</Link>}
            </div>
          ))}
        </Card>

        <Card title="At the table" tour="table-quick">
          <div className="row tight">
            <button className="small" onClick={() => setRoll(`Stress die: ${describeStress(stressDie(1))}`)}>
              Stress die
            </button>
            <button className="small" onClick={() => setRoll(`Simple die: ${simpleDie().value}`)}>
              Simple die
            </button>
            <button className="small" onClick={() => setRoll(`Stress die (no botch): ${describeStress(stressDie(0))}`)}>
              No botch
            </button>
            {roll && <b className="small">{roll}</b>}
          </div>
          <div className="row tight small" style={{ marginTop: 6 }}>
            <Link to={R.dice(saga.id)}>Dice ›</Link>
            <Link to={R.dice(saga.id, 'combat')}>Combat &amp; perils ›</Link>
            <Link to={R.dice(saga.id, 'magic')}>Spellcasting ›</Link>
            <Link to={R.table(saga.id, 'society')}>Society &amp; the Tribunal ›</Link>
          </div>
          <details style={{ marginTop: 6 }}>
            <summary className="small">When something comes up in play: where to go</summary>
            <PlayIndex S={S} sagaId={saga.id} home={home} covLink={covLink} />
          </details>
        </Card>
      </div>

      <RecoveryCard saga={saga} data={data} chars={chars} covs={covs} />
      <ConfidenceCard saga={saga} data={data} chars={chars} />

      <div className="grid grid-2">
        <ComingUpCard saga={saga} characters={allChars} covenants={allCovs} />
        <StoriesCard saga={saga} characters={allChars} covenants={allCovs} data={data} />
      </div>

      {[...covs].sort((a, b) => weight(b) - weight(a)).map((cov) => (
        <CovenantGlance key={cov.id} cov={cov} dc={dcs.get(cov.id) as DerivedCovenant} covLink={covLink} />
      ))}

      {(living || tribunalBook(saga.tribunal)) && <NewsCard saga={saga} covs={allCovs} chars={allChars} compact />}

      {covs.length > 0 && <QuickChanges covs={covs} home={home} year={year} season={season} />}

      {playing.length > 0 && <AfterStoryCard people={playing} derived={derived} year={year} season={season} />}

    </div>
  );
}

/** A covenant at a glance: money, the year ahead, loyalty, vis, people; the detail a click away. */
function CovenantGlance({ cov, dc, covLink }: { cov: Covenant; dc: DerivedCovenant; covLink: (c: Covenant, tab?: string) => string }) {
  const plan = planYearEnd(cov, dc, DEFAULT_YEAR_END);
  const f = dc.finances;
  return (
    <Card title={cov.name || 'Covenant'} tour="table-covenant">
      <div className="row">
        <div className="stat">
          <span className="v">{lsd(cov.finances.treasury)}</span>
          <span className="l">Treasury</span>
        </div>
        <div className="stat">
          <span className={`v ${plan.balance < 0 ? 'warn-text' : ''}`}>{lsd(plan.balance)}</span>
          <span className="l">This year</span>
        </div>
        <div className="stat">
          <span className="v">{dc.loyalty.score}</span>
          <span className="l">Loyalty</span>
        </div>
        <div className="stat">
          <span className="v">{cov.visStocks.reduce((t, v) => t + v.pawns, 0)}</span>
          <span className="l">Pawns of vis</span>
        </div>
        <div className="stat">
          <span className="v">{f.inhabitantPoints}</span>
          <span className="l">Inhabitant points</span>
        </div>
      </div>
      <div className="row tight small" style={{ marginTop: 6 }}>
        <Link to={covLink(cov, 'overview')}>Overview</Link>
        <Link to={covLink(cov, 'folk')}>Covenfolk & finances</Link>
        <Link to={covLink(cov, 'library')}>Library & vis</Link>
        <Link to={covLink(cov, 'labs')}>Labs</Link>
        <Link to={covLink(cov, 'items')}>Items</Link>
        <Link to={R.market(cov.sagaId)}>Buy something</Link>
      </div>
      <details style={{ marginTop: 6 }}>
        <summary className="small">The year's accounts, loyalty and stocks</summary>
        <div className="small">
          {plan.lines.map((l, i) => (
            <div key={i}>{l}</div>
          ))}
          <div style={{ marginTop: 4 }}>
            <b>Loyalty {dc.loyalty.score}:</b> {loyaltyAttitude(dc.loyalty.score)}
          </div>
          <div style={{ marginTop: 4 }}>
            <b>Vis:</b> {cov.visStocks.length ? visText(cov.visStocks) : 'none'}; sources {cov.visSources.map((s) => `${s.name} (${s.pawnsPerYear})`).join(', ') || 'none'}
          </div>
          <div style={{ marginTop: 4 }}>
            <b>Library:</b> {cov.library.length} books{cov.scriptorium?.length ? `; ${cov.scriptorium.length} being copied` : ''}
            {cov.library.some((b) => b.clarifying) ? `; ${cov.library.filter((b) => b.clarifying).length} being clarified` : ''}
          </div>
        </div>
      </details>
    </Card>
  );
}

/** What comes up during a session, and where in the toolkit it is done. */
function PlayIndex({ S, sagaId, home, covLink }: { S: string; sagaId: string; home?: Covenant; covLink: (c: Covenant | undefined, tab?: string) => string }) {
  const rows: { label: string; hint: string; to: string }[] = [
    { label: 'Any roll: a Characteristic and an Ability', hint: 'Dice: for anyone at the table, the players’ people or the Tribunal’s, their wounds, Fatigue and disease counted.', to: R.dice(sagaId) },
    { label: 'A fight, a wound, a peril', hint: 'Dice › Combat & perils: a character’s Initiative, Attack and Defense, a group, a blow from Attack to wound, falling, fire, drowning and the other perils.', to: R.dice(sagaId, 'combat') },
    { label: 'A spell is cast, a certamen fought', hint: 'Dice › Spellcasting: the caster, the spell, the aura and what applies; botch dice, Fatigue, Warping and vis put on the sheet; certamen against anyone; Twilight.', to: R.dice(sagaId, 'magic') },
    { label: 'A debate, a petition, an agent, a forest’s spirit', hint: 'Society & the Tribunal: the news, the motions, agents and their reports; debates, petitions to the Church, a court, etiquette, and the Tribunal’s customs.', to: R.table(sagaId, 'society', 'society') },
    { label: 'Someone is hurt, tired or ill', hint: 'Health & recovery, on this page: damage taken, Fatigue lost and regained, a disease caught; who tends them, and time passed with every Recovery roll made.', to: '#table-recovery' },
    { label: 'Confidence or Faith is spent, or given', hint: 'Confidence & Faith, on this page: everyone’s points, +3 a point, one given for a story, Faith back at dawn.', to: '#table-confidence' },
    { label: 'Something is found, bought, given or lost', hint: 'Possessions: a character’s things, armor and weapons, enchanted items and talisman, a familiar.', to: R.table(sagaId, 'items') },
    { label: 'A spell is looked up or designed on the spot', hint: 'Spells & design: every spell, and the guidelines to build one.', to: `${S}/spells` },
    { label: 'Someone buys, sells or hires', hint: 'Market & Treasury: price lists, vis for silver, books, covenfolk, teachers, gifts between purses.', to: R.market(sagaId) },
    { label: 'Someone haggles, or bribes a local', hint: 'City & Guild: sending someone to market, appraising and bargaining, and bribes for a word or a bed.', to: R.guild(sagaId) },
    { label: 'Vis or a vis source is found', hint: 'The covenant’s Library & Vis tab: stocks, sources found in play (no Build Points).', to: covLink(home, 'library') },
    { label: 'The covenfolk are pleased or wronged', hint: 'Loyalty events on Covenfolk & finances: celebrations, punishments, wounds by magic, hardship.', to: covLink(home, 'folk') },
    { label: 'A grog is rewarded or punished, a watch is set', hint: 'The turb’s day, on Covenfolk & finances: watches, sentries, drill, rewards and punishments, retirement.', to: covLink(home, 'folk') },
    { label: 'A spell is cast on the whole covenant', hint: 'The covenant’s Overview: cast a spell, ritual or power on everyone at once.', to: covLink(home, 'overview') },
    { label: 'A book is read, written or copied', hint: 'Seasons: plan a character’s season of study, writing or copying.', to: R.seasons(sagaId) },
    { label: 'A spell invented, an item enchanted, a familiar bound', hint: 'Seasons, a season in full: lab projects (spells, devices, the talisman, the familiar, a Longevity Ritual), original research, an Initiation, teaching.', to: R.seasons(sagaId) },
    { label: 'A craftsman works, earns from a story, or invests', hint: 'City & Guild: a character’s workshop and Labor Points, stories and investments, the guild; the covenant’s craftsmen.', to: R.guild(sagaId) },
    { label: 'A journey, a bribe, a crime, a rumor about a noble', hint: 'City & Guild: travel, trade and intrigue: days and cost of a journey, Area Lore, ships in a fight, bribes, hired criminals, sabotage, intrigue, largesse, a dowry.', to: R.guild(sagaId) },
    { label: 'An item may break', hint: 'City & Guild: damaged goods: damage levels, the check against 15, repair.', to: R.guild(sagaId) },
    { label: 'War: a lord or the covenant raises an army', hint: 'Massed combat: vassals by rank, allies from an Affinity roll, mercenaries from a budget or the treasury, and the baggage an army needs.', to: R.battle(sagaId) },
    { label: 'Experience after a story', hint: 'After a story, below on this page: Adventure experience for everyone, and Labor Points for craftsmen and merchants. A Reputation gained is kept on the sheet.', to: '#after-story' },
    { label: 'Another covenant, a Redcap, the next Tribunal', hint: 'The Tribunal: its living covenants and their magi, what they have brought to your covenant, the coming gatherings, and the Great Library.', to: `${S}/tribunal` },
    { label: 'A rule is in question', hint: 'Game mechanics: every rule in the reviewed books, with the book’s text a click away.', to: '/mechanics' },
  ];
  return (
    <div className="small">
      {rows.map((r) => (
        <div key={r.label} className="list-row" title={r.hint}>
          <span style={{ flex: '1 1 180px' }}>
            {r.label}
            <div className="muted">{r.hint}</div>
          </span>
          {r.to.startsWith('#') ? (
            <GoDown tour={r.to.slice(1)} label="Go ↓" />
          ) : (
            <Link to={r.to}>Go →</Link>
          )}
        </div>
      ))}
    </div>
  );
}

/** Changes that come up at the table, made here: a Loyalty event, money in or out of the treasury, vis found. */
function QuickChanges({ covs, home, year, season }: { covs: Covenant[]; home?: Covenant; year: number; season: Covenant['log'][number]['season'] }) {
  const updateCovenant = useStore((s) => s.updateCovenant);
  const [covId, setCovId] = useState(home?.id ?? covs[0].id);
  const [pounds, setPounds] = useState(0);
  const [why, setWhy] = useState('');
  const [art, setArt] = useState<Art>('Vi');
  const [pawns, setPawns] = useState(1);
  const cov = covs.find((c) => c.id === covId) ?? covs[0];
  const update = (fn: (c: Covenant) => void) => updateCovenant(cov.id, fn);
  const money = (sign: 1 | -1) =>
    update((x) => {
      const d = sign * Math.abs(pounds);
      x.finances.treasury = Math.round((x.finances.treasury + d) * 1000) / 1000;
      x.log.push({ uid: uid(), year, season, text: `${d > 0 ? 'Received' : 'Spent'} ${lsd(Math.abs(d))}${why ? `: ${why}` : ''}.`, treasuryDelta: d });
    });
  const vis = () =>
    update((x) => {
      addVis(x.visStocks, art, pawns);
      x.log.push({ uid: uid(), year, season, text: `Vis found: ${pawns} pawn${pawns > 1 ? 's' : ''} of ${ART_NAMES[art]}${why ? ` (${why})` : ''}.`, visDelta: [{ art, pawns }] });
    });
  return (
    <Card title="Quick changes" tour="table-changes">
      {covs.length > 1 && (
        <div className="row small">
          <Field label="Covenant">
            <select value={cov.id} onChange={(e) => setCovId(e.target.value)}>
              {covs.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name || 'Covenant'}
                </option>
              ))}
            </select>
          </Field>
        </div>
      )}
      <LoyaltyEvent cov={cov} update={update} />
      <div className="row small" style={{ marginTop: 6, alignItems: 'flex-end' }}>
        <Field label="Pounds">
          <Stepper value={pounds} min={0} step={1} width={50} onChange={setPounds} />
        </Field>
        <Field label="What for (optional)">
          <input value={why} onChange={(e) => setWhy(e.target.value)} style={{ width: 160 }} />
        </Field>
        <button className="small" disabled={!pounds} onClick={() => money(1)}>
          Into the treasury
        </button>
        <button className="small" disabled={!pounds} onClick={() => money(-1)}>
          Out of the treasury
        </button>
        <span className="muted">now {lsd(cov.finances.treasury)}</span>
      </div>
      <div className="row small" style={{ marginTop: 6, alignItems: 'flex-end' }}>
        <Field label="Vis found">
          <select value={art} onChange={(e) => setArt(e.target.value as Art)}>
            {ARTS.map((a) => (
              <option key={a} value={a}>
                {ART_NAMES[a]}
              </option>
            ))}
          </select>
        </Field>
        <Stepper value={pawns} min={1} max={99} width={34} onChange={setPawns} />
        <button className="small" onClick={vis}>
          Add to the stocks
        </button>
        <span className="muted">Found, won or given in play: no Build Points. A vis source is added on the Library &amp; Vis tab.</span>
      </div>
    </Card>
  );
}

/** A link to a card further down this page, opened if folded. */
function GoDown({ tour, label }: { tour: string; label: string }) {
  return (
    <button
      className="small ghost"
      onClick={() => {
        const el = document.getElementById(tour) ?? document.querySelector<HTMLElement>(`[data-tour="${tour}"]`);
        if (el?.classList.contains('folded')) el.querySelector<HTMLButtonElement>(':scope > .card-head > .fold-toggle')?.click();
        el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }}
    >
      {label}
    </button>
  );
}

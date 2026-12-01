import { vfSizesFor } from '../../../engine/hermeticMysteries';
import { useMemo, useState } from 'react';
import { STATUS_CULTURES, type VFCategory, type VFSize, type VirtueFlawDef } from '../../../data';
import { addVirtue, removeVirtue } from '../../../engine/character/factory';
import { deriveCharacter, vfDisplayName } from '../../../engine/character/derive';
import { vfAvailability, vfProblems, vfSizeProblems, type VFProblem } from '../../../engine/character/restrictions';
import { paramSpecFor } from '../../../engine/character/effects';
import { HOUSE_BY_ID } from '../../../data/houses';
import { BookBadge, Card, Meter, SearchInput } from '../../kit';
import ParamInput from '../ParamInput';
import { CharIssueList } from '../CharIssues';
import PowersCard from '../PowersCard';
import { CreatureCard } from '../sheet/Creature';
import type { CharEditor } from '../useChar';
import { LaterNote } from '../../LaterNote';
import { VFText } from '../../VFText';
import { Hint } from '../../Hint';
import { HOLY_TRADITIONS } from '../../../data/divine';
import { favoredHeld, isHolyCharacter, suitedTradition, traditionsFor } from '../../../engine/holy';

const CATS: VFCategory[] = ['General', 'Hermetic', 'Supernatural', 'Social Status', 'Personality', 'Story', 'Mythic Companion', 'Heroic', 'Mystery', 'Special'];

export default function VirtuesStep({ ed }: { ed: CharEditor }) {
  const { c, d, data } = ed;
  if (!c || !d) return null;
  const t = d.tally;
  const maxFlaws = c.type === 'grog' ? ed.saga!.houseRules.grogMaxFlawPoints : ed.saga!.houseRules.maxFlawPoints;
  return (
    <>
      <Hint id="wizard-virtues">Flaws pay for Virtues point for point (Minor 1, Major 3). The list shows only what this character may take; click a tag to filter it.</Hint>
      <Card title="Point balance" className="accent" tour="virtue-balance">
        <LaterNote topic="virtues" />
        <div className="grid grid-4">
          <Meter label="Flaw points" value={t.flawPoints} max={maxFlaws} />
          <Meter label={c.type === 'mythic' ? 'Virtue points (2 per Flaw point)' : 'Virtue points'} value={t.virtuePoints} max={t.allowedVirtuePoints} />
          {c.type !== 'grog' && <Meter label="Minor Flaws" value={t.minorFlaws} max={ed.saga!.houseRules.maxMinorFlaws} />}
        </div>
        <div className="small" style={{ marginTop: 6 }}>
            Story Flaws: <b>{t.storyFlaws}</b> · Personality Flaws: <b>{t.personalityFlaws}</b>
            {c.type === 'magus' && (
              <>
                {' '}
                · Major Hermetic Virtues: <b>{t.majorHermeticVirtues}</b> · Hermetic Flaws: <b>{t.hermeticFlaws}</b>
              </>
            )}
        </div>
        <p className="small muted" style={{ marginBottom: 0 }}>
          {c.type === 'grog'
            ? 'Grogs: up to 3 Minor Flaws and the same number of Minor Virtues; no Major, Hermetic, or Story choices.'
            : c.type === 'mythic'
              ? 'Mythic Companions: up to 10 points of Flaws, each worth 2 points of Virtues; plus a free Minor Virtue and the free type Virtue.'
              : 'Up to 10 points of Flaws (no more than 5 Minor), balanced by the same number of points of Virtues. Major = 3, Minor = 1.'}{' '}
          Every character needs one Social Status.
        </p>
      </Card>
      <TakenList ed={ed} />
      {/* a magic character's Qualities give its power levels: design both here */}
      {c?.creature && <CreatureCard ed={ed} />}
      <PowersCard ed={ed} />
      <HolyTraditionCard ed={ed} />
      <VirtueBrowser ed={ed} />
      {data && null}
    </>
  );
}

function TakenList({ ed }: { ed: CharEditor }) {
  const { c, d, data, update } = ed;
  const [open, setOpen] = useState<string | null>(null);
  if (!c || !d) return null;
  const requiredBy = (uid?: string) => (uid ? d.virtues.find((x) => x.cv.uid === uid)?.name : undefined);
  // the sizes it may be taken at, and the one it is at when that is not among them (an old save's), to change from
  const sizesHere = (def: VirtueFlawDef, cv: { uid: string; size: VFSize }) => {
    const ok = vfSizesFor(c, def, cv.uid);
    return ok.includes(cv.size) ? ok : [cv.size, ...ok];
  };
  const virtues = d.virtues.filter((v) => v.def?.kind !== 'flaw');
  const flaws = d.virtues.filter((v) => v.def?.kind === 'flaw');
  const row = (v: (typeof d.virtues)[number]) => {
    const def = v.def;
    return (
      <div key={v.cv.uid} className={`vf-item taken ${def?.kind === 'flaw' ? 'flaw' : ''}`} style={{ marginBottom: 6 }}>
        <div className="row">
          <span className="name clickable" onClick={() => setOpen(open === v.cv.uid ? null : v.cv.uid)}>
            {v.name}
          </span>
          {def && sizesHere(def, v.cv).length > 1 && !v.cv.free ? (
            <select value={v.cv.size} onChange={(e) => update((x) => void (x.virtues.find((y) => y.uid === v.cv.uid)!.size = e.target.value as VFSize))}>
              {sizesHere(def, v.cv).map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          ) : (
            <span className="badge">{v.cv.size}</span>
          )}
          {def?.categories.map((cat) => (
            <span key={cat} className="badge">
              {cat}
            </span>
          ))}
          {v.cv.free && <span className="badge good" title={v.cv.freeReason}>free · {v.cv.freeReason}</span>}
          {v.cv.noPoints && <span className="badge warn">no points</span>}
          {requiredBy(v.cv.requiredBy) && <span className="badge info">required by {requiredBy(v.cv.requiredBy)}</span>}
          {def && <BookBadge book={def.source.book} anchor={def.source.anchor} line={def.source.line} />}
          <span className="spacer" />
          <span className="small muted">{v.points > 0 ? `costs ${v.points}` : v.points < 0 ? `gives ${-v.points}` : ''}</span>
          <button className="small ghost" onClick={() => update((x) => removeVirtue(x, data, v.cv.uid))} title="Remove">
            ✕
          </button>
        </div>
        {v.cv.why && <div className="why">{v.cv.why}</div>}
        <CharIssueList ed={ed} compact issues={ed.issues.filter((i) => i.vf === v.cv.uid && i.severity !== 'info' && i.code !== 'param')} />
        {def?.param && (
          <div className="row small" style={{ marginTop: 4 }}>
            <span>{paramSpecFor(c, def.id, def.param)!.label}:</span>
            <ParamInput spec={paramSpecFor(c, def.id, def.param)!} value={v.cv.param} data={data} onChange={(val) => update((x) => void (x.virtues.find((y) => y.uid === v.cv.uid)!.param = val || undefined))} />
          </div>
        )}
        {open === v.cv.uid && def && (
          <div style={{ marginTop: 6 }}>
            <VFText def={def} data={data} />
            <div className="row small">
              <label className="inline">
                <input type="checkbox" checked={!!v.cv.free} onChange={(e) => update((x) => { const y = x.virtues.find((z) => z.uid === v.cv.uid)!; y.free = e.target.checked; y.freeReason = e.target.checked ? y.freeReason ?? 'Troupe ruling' : undefined; })} /> Free (does not cost/give points)
              </label>
              {def.kind === 'flaw' && (
                <label className="inline">
                  <input type="checkbox" checked={!!v.cv.noPoints} onChange={(e) => update((x) => void (x.virtues.find((z) => z.uid === v.cv.uid)!.noPoints = e.target.checked))} /> Gives no Virtue points
                </label>
              )}
              <input placeholder="note" value={v.cv.note ?? ''} onChange={(e) => update((x) => void (x.virtues.find((z) => z.uid === v.cv.uid)!.note = e.target.value))} />
            </div>
          </div>
        )}
      </div>
    );
  };
  return (
    <div className="grid grid-2">
      <Card title={`Virtues (${virtues.length})`}>{virtues.length ? virtues.map(row) : <div className="muted small">None yet — browse below.</div>}</Card>
      <Card title={`Flaws (${flaws.length})`}>{flaws.length ? flaws.map(row) : <div className="muted small">None yet — Flaws pay for Virtues.</div>}</Card>
    </div>
  );
}

/** Why this Virtue/Flaw can't (error) or shouldn't (warning) be taken now; null if it can. */
export function availability(ed: CharEditor, v: VirtueFlawDef): VFProblem | null {
  const { d, data, saga } = ed;
  if (!d) return null;
  return vfAvailability(d, data, v, { rules: saga?.houseRules });
}

const TAG_CLASS: Record<string, string> = { type: 'warn', gift: 'info', house: 'house', adds: 'good', needs: 'info', 'not-with': '', gender: '', being: 'bad', tradition: '', region: '', limit: 'info', xp: 'good' };

/** Quick filters built on the tags. */
function quickFilters(ed: CharEditor): { id: string; label: string; test: (v: VirtueFlawDef) => boolean }[] {
  const { c } = ed;
  const out: { id: string; label: string; test: (v: VirtueFlawDef) => boolean }[] = [];
  if (c?.house) out.push({ id: 'my-house', label: `Suits House ${HOUSE_BY_ID[c.house]?.name ?? c.house}`, test: (v) => !!v.houseIds?.includes(c.house!) });
  out.push({ id: 'gift', label: 'Needs The Gift', test: (v) => !!v.ruleTags?.some((t) => t.id.startsWith('gift:needs')) });
  out.push({ id: 'no-gift', label: 'Without The Gift', test: (v) => !v.ruleTags?.some((t) => t.id.startsWith('gift:needs')) });
  out.push({ id: 'adds', label: 'Adds other Virtues/Flaws', test: (v) => !!v.ruleTags?.some((t) => t.kind === 'adds') });
  out.push({ id: 'xp', label: 'Changes experience', test: (v) => !!v.ruleTags?.some((t) => t.kind === 'xp') });
  return out;
}

function VirtueBrowser({ ed }: { ed: CharEditor }) {
  const { c, d, data, saga, change } = ed;
  const [q, setQ] = useState('');
  const [kind, setKind] = useState<'all' | 'virtue' | 'flaw'>('all');
  const [cats, setCats] = useState<VFCategory[]>([]);
  const [size, setSize] = useState<'all' | VFSize>('all');
  const [source, setSource] = useState<'enabled' | 'DE' | 'all'>('enabled');
  const [hideUnavailable, setHideUnavailable] = useState(true);
  const [showCreature, setShowCreature] = useState(false);
  const [tagFilter, setTagFilter] = useState<{ id: string; label: string }[]>([]);
  const [quick, setQuick] = useState<string[]>([]);
  const [limit, setLimit] = useState(60);
  const [open, setOpen] = useState<string | null>(null);
  const rules = saga?.houseRules;
  const quicks = quickFilters(ed);

  // problems per size for every entry, once per change to the character
  const problems = useMemo(() => {
    const m = new Map<string, Partial<Record<VFSize, VFProblem[]>>>();
    if (!d) return m;
    for (const v of data.virtuesFlaws) m.set(v.id, vfSizeProblems(d, data, v, rules));
    return m;
  }, [d, data, rules]);
  const worst = (ps: VFProblem[] = []) => ps.find((p) => p.severity === 'error') ?? ps.find((p) => p.severity === 'warning') ?? ps.find((p) => p.severity === 'info');
  // a later False Power is Minor (vfSizesFor): the sizes this character may take it at
  const sizesOf = (v: VirtueFlawDef) => (c ? vfSizesFor(c, v) : v.sizes);
  const blockedAll = (v: VirtueFlawDef) => sizesOf(v).every((s) => problems.get(v.id)?.[s]?.some((p) => p.severity === 'error'));

  const list = useMemo(() => {
    if (!c) return [];
    const qq = q.trim().toLowerCase();
    const hay = (v: VirtueFlawDef) => `${v.name} ${v.text} ${(v.ruleTags ?? []).map((t) => t.label).join(' ')} ${(v.houseIds ?? []).map((h) => HOUSE_BY_ID[h]?.name ?? h).join(' ')}`.toLowerCase();
    return data.virtuesFlaws
      .filter((v) => (kind === 'all' ? true : v.kind === kind))
      .filter((v) => (cats.length ? v.categories.some((x) => cats.includes(x)) : true))
      .filter((v) => (size === 'all' ? true : v.sizes.includes(size)))
      .filter((v) => (source === 'DE' ? v.source.book === 'DE' : source === 'enabled' ? data.inBooks(v) : true))
      .filter((v) => showCreature || !v.creatureOnly)
      .filter((v) => tagFilter.every((t) => v.ruleTags?.some((x) => x.id === t.id)))
      .filter((v) => quick.every((id) => quicks.find((f) => f.id === id)?.test(v) ?? true))
      .filter((v) => !qq || hay(v).includes(qq))
      .filter((v) => !hideUnavailable || !blockedAll(v))
      .filter((v) => {
        if (!v.categories.includes('Social Status')) return true;
        const cult = STATUS_CULTURES[v.name];
        return !cult || cult.includes('All Cultures') || cult.includes(c.society) || !hideUnavailable;
      })
      .sort((a, b) => {
        const an = a.name.toLowerCase().startsWith(qq) ? 0 : 1;
        const bn = b.name.toLowerCase().startsWith(qq) ? 0 : 1;
        if (an !== bn) return an - bn;
        if ((a.source.book === 'DE') !== (b.source.book === 'DE')) return a.source.book === 'DE' ? -1 : 1;
        // "(Form) Monstrosity" under M, not ahead of the alphabet
        const key = (n: string) => n.replace(/^\([^)]*\)\s*/, '');
        return key(a.name).localeCompare(key(b.name));
      });
  }, [data, q, kind, cats, size, source, hideUnavailable, showCreature, c, problems, tagFilter, quick]);

  if (!c) return null;
  const take = (v: VirtueFlawDef, s: VFSize, allow = false) =>
    change((x) => {
      // a new Social Status replaces the one it cannot be combined with
      const replaced = (problems.get(v.id)?.[s] ?? []).flatMap((p) => p.replaces ?? []);
      const names = replaced.map((uid) => data.vfById.get(x.virtues.find((y) => y.uid === uid)?.defId ?? '')?.name).filter(Boolean);
      for (const uid of replaced) removeVirtue(x, data, uid);
      const cv = addVirtue(x, data, v.id, s);
      const addedBy = x.virtues.filter((y) => y.requiredBy === cv.uid || y.grantedBy === cv.uid).map((y) => data.vfById.get(y.defId)?.name);
      if (allow && saga) {
        // record the troupe ruling for whatever the rules check now flags on this Virtue
        const dd = deriveCharacter(x, data, saga.houseRules);
        for (const p of vfProblems(dd, data, v, cv)) if (p.severity === 'error' && !x.acknowledgedIssues.includes(p.id)) x.acknowledgedIssues.push(p.id);
      }
      const parts = [names.length ? `${v.name} replaces ${names.join(', ')}.` : '', addedBy.length ? `${v.name} also added ${addedBy.join(', ')}.` : ''].filter(Boolean);
      return parts.length ? parts.join(' ') : undefined;
    });
  const toggleTag = (t: { id: string; label: string }) => setTagFilter((ts) => (ts.some((x) => x.id === t.id) ? ts.filter((x) => x.id !== t.id) : [...ts, t]));
  return (
    <Card title="Browse Virtues & Flaws" tour="virtue-browser">
      <div className="row" style={{ marginBottom: 8 }}>
        <SearchInput value={q} onChange={(v) => { setQ(v); setLimit(60); }} placeholder="Search names, text and tags (e.g. 'Puissant', 'Merinita', 'Needs The Gift')" />
        <select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
          <option value="all">Virtues & Flaws</option>
          <option value="virtue">Virtues</option>
          <option value="flaw">Flaws</option>
        </select>
        <select value={size} onChange={(e) => setSize(e.target.value as typeof size)}>
          <option value="all">Any size</option>
          <option>Major</option>
          <option>Minor</option>
          <option>Free</option>
        </select>
        <select value={source} onChange={(e) => setSource(e.target.value as typeof source)}>
          <option value="enabled">Saga's books</option>
          <option value="DE">Definitive Edition only</option>
          <option value="all">All 5e books</option>
        </select>
      </div>
      <div className="chip-row" style={{ marginBottom: 6 }}>
        {CATS.map((cat) => (
          <span key={cat} className={`chip ${cats.includes(cat) ? 'on' : ''}`} onClick={() => setCats((cs) => (cs.includes(cat) ? cs.filter((x) => x !== cat) : [...cs, cat]))}>
            {cat}
          </span>
        ))}
      </div>
      <div className="chip-row" style={{ marginBottom: 8 }}>
        {quicks.map((f) => (
          <span key={f.id} className={`chip ${quick.includes(f.id) ? 'on' : ''}`} onClick={() => setQuick((qs) => (qs.includes(f.id) ? qs.filter((x) => x !== f.id) : [...qs.filter((x) => (f.id === 'gift' ? x !== 'no-gift' : f.id === 'no-gift' ? x !== 'gift' : true)), f.id]))}>
            {f.label}
          </span>
        ))}
        {tagFilter.map((t) => (
          <span key={t.id} className="chip on" onClick={() => toggleTag(t)} title="Remove this tag filter">
            {t.label} ✕
          </span>
        ))}
        <label className="inline small" title="Hide what this character cannot take: wrong type, House or Gift, missing prerequisites, incompatible choices, and anything over a creation limit">
          <input type="checkbox" checked={hideUnavailable} onChange={(e) => setHideUnavailable(e.target.checked)} /> Only what this character can take
        </label>
        <label className="inline small">
          <input type="checkbox" checked={showCreature} onChange={(e) => setShowCreature(e.target.checked)} /> Include creature-only
        </label>
      </div>
      <div className="small muted" style={{ marginBottom: 6 }}>
        {list.length} results{tagFilter.length || quick.length ? ' (filtered by tag)' : ''} · click a tag to filter by it
      </div>
      <div className="stack">
        {list.slice(0, limit).map((v) => {
          const byS = problems.get(v.id) ?? {};
          const sizes = sizesOf(v);
          const first = sizes.map((s) => worst(byS[s])).find((p) => p && p.severity !== 'info') ?? sizes.map((s) => worst(byS[s])).find(Boolean);
          const blocked = blockedAll(v);
          return (
            <div key={v.id} className={`vf-item ${v.kind}`}>
              <div className="row">
                <span className="name clickable" onClick={() => setOpen(open === v.id ? null : v.id)}>
                  {v.name}
                </span>
                <span className={`badge ${v.kind === 'flaw' ? 'bad' : 'good'}`}>{v.kind}</span>
                <span className="badge">{v.sizes.join('/')}</span>
                {v.categories.map((cat) => (
                  <span key={cat} className="badge">
                    {cat}
                  </span>
                ))}
                {v.tainted && <span className="badge bad">Tainted</span>}
                {v.effects?.some((e) => e.type !== 'note') && <span className="badge info" title="Mechanical effects are applied automatically">auto</span>}
                <BookBadge book={v.source.book} anchor={v.source.anchor} line={v.source.line} />
                <span className="spacer" />
                {first && (
                  <span className={`small ${first.severity === 'error' ? 'bad-text' : first.severity === 'warning' ? 'warn-text' : 'muted'}`} title={first.message}>
                    {first.short}
                  </span>
                )}
                {sizes.map((s) => {
                  const p = worst(byS[s]);
                  const no = p?.severity === 'error';
                  return (
                    <button key={s} className="small" disabled={no} onClick={() => take(v, s)} title={p ? p.message : `Take as ${s}`}>
                      + {s}
                    </button>
                  );
                })}
                {blocked && first && first.code !== 'taken' && (
                  <button className="small ghost" onClick={() => take(v, sizes[0], true)} title={`${first.message} Take it anyway as a troupe ruling.`}>
                    allow anyway
                  </button>
                )}
              </div>
              {(v.ruleTags?.length ?? 0) > 0 && (
                <div className="tag-row">
                  {v.ruleTags!.map((t) => (
                    <span key={t.id + t.label} className={`badge tag ${TAG_CLASS[t.kind] ?? ''}`} title={t.title ?? 'Filter by this tag'} onClick={() => toggleTag(t)}>
                      {t.label}
                    </span>
                  ))}
                </div>
              )}
              <div className={`vf-text ${open === v.id ? 'open' : ''}`} onClick={() => setOpen(open === v.id ? null : v.id)}>
                {open === v.id ? <VFText def={v} data={data} /> : v.text.slice(0, 260)}
              </div>
            </div>
          );
        })}
      </div>
      {list.length > limit && (
        <button style={{ marginTop: 8 }} onClick={() => setLimit((l) => l + 100)}>
          Show more ({list.length - limit} remaining)
        </button>
      )}
    </Card>
  );
}

export { vfDisplayName };

/**
 * A holy character's tradition, chosen at creation (RoP: The Divine, Holy Traditions): its favored
 * Abilities are learned without the Supernatural study penalty by one with True Faith. Offered to a
 * character with a Holy Method or Power, True Faith or Holy Magic; the list keeps to their faith.
 */
function HolyTraditionCard({ ed }: { ed: CharEditor }) {
  const { c, d, update } = ed;
  if (!c || !d) return null;
  const holy = d.trueFaith > 0 || isHolyCharacter(d) || c.virtues.some((v) => v.defId === 'holy-magic');
  if (!holy && !c.holy?.tradition) return null;
  const options = traditionsFor(c);
  const chosen = HOLY_TRADITIONS.find((t) => t.id === c.holy?.tradition);
  const suited = suitedTradition(c);
  return (
    <Card title="Holy tradition" tour="holy-tradition">
      <div className="row">
        <select
          value={c.holy?.tradition ?? ''}
          aria-label="Holy tradition"
          onChange={(e) => update((x) => void (x.holy = { ...(x.holy ?? {}), tradition: e.target.value || undefined }))}
        >
          <option value="">none (an unaffiliated holy character)</option>
          {options.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
              {t.societas ? ' (Holy Societas)' : t.faith ? ` (${t.faith})` : ''} — has {favoredHeld(c, t).length} of {t.favored.length}
            </option>
          ))}
        </select>
        {suited && suited.id !== chosen?.id && (
          <button className="small" onClick={() => update((x) => void (x.holy = { ...(x.holy ?? {}), tradition: suited.id }))}>
            Take {suited.name}, which suits the Virtues taken
          </button>
        )}
      </div>
      {chosen ? (
        <p className="small" style={{ marginBottom: 0 }}>
          {chosen.text} <b>Favored:</b>{' '}
          {chosen.favored.map((f, i) => (
            <span key={f}>
              {i ? ', ' : ''}
              <span className={favoredHeld(c, chosen).includes(f) ? 'good-text' : 'muted'}>{f.replace(/-/g, ' ')}</span>
            </span>
          ))}
          . With True Faith they are learned without the Supernatural study penalty; the rest of the tradition&apos;s favored Abilities can be taken here as Virtues.
        </p>
      ) : (
        <p className="small muted" style={{ marginBottom: 0 }}>
          A holy tradition teaches its favored Abilities; with True Faith they are learned without the Supernatural study penalty. A holy character outside every tradition learns
          them from others with a penalty.
        </p>
      )}
    </Card>
  );
}


import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { BOOKS, BOOK_BY_ID, BOOK_SHELVES, type VirtueFlawDef } from '../../data';
import { EX_MISC_TRADITIONS, HOUSES } from '../../data/houses';
import { useGameData } from '../../store/hooks';
import { useStore } from '../../store/store';
import { BookBadge, Card, Markdown, SearchInput, Tabs } from '../kit';
import { VFText } from '../VFText';
import { LOM_DIFFERS, OUTFIT_NAMES } from '../../data/arms';
import type { ArmorOutfit } from '../../data';
import { offeredArmor, offeredWeapons } from '../../engine/arms';
import { periodNote } from '../character/ArmsFields';

type TabId = 'vf' | 'abilities' | 'houses' | 'labvf' | 'hooks' | 'weapons' | 'books';

export default function ReferencePage() {
  const [params, setParams] = useSearchParams();
  const tab = (params.get('tab') as TabId) || 'vf';
  const activeSagaId = useStore((s) => s.activeSagaId);
  const saga = useStore((s) => (activeSagaId ? s.sagas[activeSagaId] : undefined));
  const [allBooks, setAllBooks] = useState(true);
  const data = useGameData(allBooks ? undefined : saga);
  return (
    <div>
      <div className="topbar">
        <h1>Rules reference</h1>
        {saga && (
          <label className="inline small">
            <input type="checkbox" checked={!allBooks} onChange={(e) => setAllBooks(!e.target.checked)} /> only books enabled in {saga.name}
          </label>
        )}
      </div>
      <Tabs
        tabs={[
          { id: 'vf', label: `Virtues & Flaws (${data.virtuesFlaws.filter((v) => data.inBooks(v)).length})` },
          { id: 'abilities', label: `Abilities (${data.abilities.length})` },
          { id: 'houses', label: 'Houses of Hermes' },
          { id: 'labvf', label: `Laboratory V&F (${data.labVirtuesFlaws.length})` },
          { id: 'hooks', label: `Covenant Hooks & Boons (${data.hooksBoons.length})` },
          { id: 'weapons', label: 'Weapons & armor' },
          { id: 'books', label: 'Books' },
        ]}
        value={tab}
        onChange={(t) => setParams({ tab: t })}
      />
      {tab === 'vf' && <VFRef data={data} />}
      {tab === 'abilities' && <AbilityRef data={data} />}
      {tab === 'houses' && <HouseRef />}
      {tab === 'labvf' && <SimpleList items={data.labVirtuesFlaws.filter((v) => data.inBooks(v)).map((v) => ({ id: v.id, name: v.name, tags: [`${v.size} ${v.kind}`, v.group], sub: v.modText, text: v.text, source: v.source }))} />}
      {tab === 'hooks' && <SimpleList items={data.hooksBoons.filter((v) => data.inBooks(v)).map((v) => ({ id: v.id, name: v.name, tags: [`${v.size} ${v.kind}`, v.category ?? ''], sub: v.requires ? `Requires ${v.requires}` : '', text: v.deText ?? v.text, source: v.source }))} />}
      {tab === 'weapons' && <WeaponRef data={data} />}
      {tab === 'books' && <BookList />}
      <p className="small muted" style={{ marginTop: 12 }}>
        Spells and guidelines are under Spells & design; Shape & Material bonuses under Enchantments. Every entry links to its source in the built-in book reader.
      </p>
    </div>
  );
}

type Data = ReturnType<typeof useGameData>;

function VFRef({ data }: { data: Data }) {
  const [q, setQ] = useState('');
  const [kind, setKind] = useState('');
  const [size, setSize] = useState('');
  const [cat, setCat] = useState('');
  const [book, setBook] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [limit, setLimit] = useState(150);
  const cats = useMemo(() => [...new Set(data.virtuesFlaws.flatMap((v) => v.categories))].sort(), [data]);
  const books = useMemo(() => [...new Set(data.virtuesFlaws.map((v) => v.source.book))].sort(), [data]);
  const list = useMemo(() => {
    const qq = q.toLowerCase();
    return data.virtuesFlaws
      .filter((v) => data.inBooks(v))
      .filter((v) => (!kind || v.kind === kind) && (!size || v.sizes.includes(size as VirtueFlawDef['sizes'][number])) && (!cat || v.categories.includes(cat as VirtueFlawDef['categories'][number])) && (!book || v.source.book === book))
      .filter((v) => !qq || v.name.toLowerCase().includes(qq) || v.text.toLowerCase().includes(qq))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [data, q, kind, size, cat, book]);
  return (
    <Card>
      <div className="row" style={{ marginBottom: 8 }}>
        <SearchInput value={q} onChange={setQ} placeholder="Search names and rules text" />
        <select value={kind} onChange={(e) => setKind(e.target.value)}>
          <option value="">Virtues & Flaws</option>
          <option value="virtue">Virtues</option>
          <option value="flaw">Flaws</option>
        </select>
        <select value={size} onChange={(e) => setSize(e.target.value)}>
          <option value="">Any size</option>
          <option>Major</option>
          <option>Minor</option>
          <option>Free</option>
        </select>
        <select value={cat} onChange={(e) => setCat(e.target.value)}>
          <option value="">Any category</option>
          {cats.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <select value={book} onChange={(e) => setBook(e.target.value)}>
          <option value="">All books</option>
          {books.map((b) => (
            <option key={b} value={b}>
              {BOOK_BY_ID[b]?.abbr ?? b}
            </option>
          ))}
        </select>
      </div>
      <div className="small muted">{list.length} entries</div>
      {list.slice(0, limit).map((v) => (
        <div key={v.id} className="list-row" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
          <div className="row">
            <span className="clickable" onClick={() => setOpen(open === v.id ? null : v.id)}>
              <b>{v.name}</b>
            </span>
            <span className={`badge ${v.kind === 'flaw' ? 'bad' : 'good'}`}>
              {v.sizes.join('/')} {v.kind}
            </span>
            {v.categories.map((c) => (
              <span key={c} className="badge">
                {c}
              </span>
            ))}
            {v.tainted && <span className="badge warn">tainted</span>}
            {v.effects?.some((e) => e.type !== 'note') && (
              <span className="badge info" title="The toolkit applies this Virtue/Flaw's mechanics automatically">
                automated
              </span>
            )}
            <BookBadge book={v.source.book} line={v.source.line} />
            {v.alsoIn?.map((s, i) => <BookBadge key={i} book={s.book} line={s.line} />)}
          </div>
          {open === v.id && (
            <>
              <VFText def={v} data={data} />
            </>
          )}
        </div>
      ))}
      {list.length > limit && <button onClick={() => setLimit(limit + 300)}>Show more</button>}
    </Card>
  );
}

function AbilityRef({ data }: { data: Data }) {
  const [q, setQ] = useState('');
  const [type, setType] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const types = [...new Set(data.abilities.map((a) => a.type))].sort();
  const list = data.abilities
    .filter((a) => (!type || a.type === type) && (!q || a.name.toLowerCase().includes(q.toLowerCase()) || a.text.toLowerCase().includes(q.toLowerCase())))
    .sort((a, b) => a.name.localeCompare(b.name));
  return (
    <Card>
      <div className="row" style={{ marginBottom: 8 }}>
        <SearchInput value={q} onChange={setQ} />
        <select value={type} onChange={(e) => setType(e.target.value)}>
          <option value="">Any type</option>
          {types.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      </div>
      {list.map((a) => (
        <div key={a.id} className="list-row" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
          <div className="row">
            <span className="clickable" onClick={() => setOpen(open === a.id ? null : a.id)}>
              <b>{a.name}</b>
              {a.restricted ? '*' : ''}
            </span>
            <span className="badge">{a.type}</span>
            <BookBadge book={a.source.book} line={a.source.line} />
            {a.specialties.length > 0 && <span className="small muted">Specialties: {a.specialties.join(', ')}</span>}
          </div>
          {open === a.id && <Markdown text={a.text} />}
        </div>
      ))}
      <p className="small muted">* cannot be used without at least a score of 1.</p>
    </Card>
  );
}

function HouseRef() {
  return (
    <div className="grid grid-2">
      {HOUSES.map((h) => (
        <Card key={h.id} title={`House ${h.name}`}>
          <div className="row small">
            <span className="badge">{h.type}</span>
            <span className="muted">Domus Magna: {h.domusMagna}</span>
          </div>
          <p className="small">{h.description}</p>
          <p className="small">
            <b>House benefit:</b> {h.benefitText}
          </p>
          {h.notes?.map((n, i) => (
            <div key={i} className="small soft">
              • {n}
            </div>
          ))}
        </Card>
      ))}
      <Card title="Ex Miscellanea traditions (DE)">
        {EX_MISC_TRADITIONS.map((t) => (
          <div key={t.id} className="list-row small">
            <b>{t.name}</b>
          </div>
        ))}
      </Card>
    </div>
  );
}

function SimpleList({ items }: { items: { id: string; name: string; tags: string[]; sub: string; text: string; source: { book: string; line?: number } }[] }) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const list = items.filter((i) => !q || i.name.toLowerCase().includes(q.toLowerCase()) || i.text.toLowerCase().includes(q.toLowerCase())).sort((a, b) => a.name.localeCompare(b.name));
  return (
    <Card>
      <SearchInput value={q} onChange={setQ} />
      <div className="small muted" style={{ margin: '6px 0' }}>
        {list.length} entries
      </div>
      {list.map((i) => (
        <div key={i.id} className="list-row" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
          <div className="row">
            <span className="clickable" onClick={() => setOpen(open === i.id ? null : i.id)}>
              <b>{i.name}</b>
            </span>
            {i.tags.filter(Boolean).map((t) => (
              <span key={t} className="badge">
                {t}
              </span>
            ))}
            <BookBadge book={i.source.book} line={i.source.line} />
            <span className="small soft">{i.sub}</span>
          </div>
          {open === i.id && <Markdown text={i.text} />}
        </div>
      ))}
    </Card>
  );
}

function WeaponRef({ data }: { data: Data }) {
  const lom = data.isBookEnabled('LoM');
  const weapons = offeredWeapons(data);
  const armor = offeredArmor(data);
  const core = armor.filter((a) => !a.outfits);
  const expanded = armor.filter((a) => a.outfits);
  const outfits = Object.keys(OUTFIT_NAMES) as ArmorOutfit[];
  const pl = (x?: { prot: number; load: number } | null) => (x ? `${x.prot} / ${x.load}` : 'n/a');
  return (
    <div className="grid grid-2">
      <Card title="Weapons">
        <div className="table-wrap">
          <table className="compact">
            <thead>
              <tr>
                <th>Weapon</th>
                <th>Ability</th>
                <th className="num">Init</th>
                <th className="num">Atk</th>
                <th className="num">Dfn</th>
                <th className="num">Dam</th>
                <th className="num">Str</th>
                <th className="num">Load</th>
                <th>Cost</th>
                {lom && <th title="Damage types: crushing, piercing, slashing">Type</th>}
                {lom && <th className="num" title="Damage levels, for the Clash of Weapons">Lvls</th>}
              </tr>
            </thead>
            <tbody>
              {weapons.map((w) => (
                <tr key={w.id}>
                  <td>
                    {w.name}
                    {w.book === 'LoM' && <> <BookBadge book="LoM" line={w.lom?.line} /></>}
                    {lom && periodNote(w.lom?.avail) && <span className="small muted">{periodNote(w.lom?.avail)}</span>}
                  </td>
                  <td className="small">{w.ability}</td>
                  <td className="num">{w.init ?? '—'}</td>
                  <td className="num">{w.atk ?? '—'}</td>
                  <td className="num">{w.dfn ?? '—'}</td>
                  <td className="num">{w.dam ?? '—'}{w.crossbow ? '*' : ''}</td>
                  <td className="num">{w.str ?? '—'}</td>
                  <td className="num">{w.load ?? '—'}</td>
                  <td className="small">{w.cost}</td>
                  {lom && <td className="small">{w.lom?.types.join('/') ?? ''}</td>}
                  {lom && <td className="num">{w.lom?.damageLevels ?? '—'}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {lom && (
          <p className="small muted">
            * A crossbow’s user adds no Strength to its Damage. Types: C crushing, P piercing, S slashing. Lords of Men prints {Object.keys(LOM_DIFFERS).length} core weapons otherwise ({Object.keys(LOM_DIFFERS).map((id) => data.weaponById.get(id)?.name ?? id).join('; ')}): the core book’s numbers are kept. <BookBadge book="LoM" line={5858} />
          </p>
        )}
      </Card>
      <Card title="Armor">
        <table className="compact">
          <thead>
            <tr>
              <th>Armor</th>
              <th className="num">Partial prot/load</th>
              <th className="num">Full prot/load</th>
              <th>Cost</th>
            </tr>
          </thead>
          <tbody>
            {core.map((a) => (
              <tr key={a.id}>
                <td>{a.name}</td>
                <td className="num">
                  {a.partialProt ?? '—'} / {a.partialLoad ?? '—'}
                </td>
                <td className="num">
                  {a.fullProt ?? '—'} / {a.fullLoad ?? '—'}
                </td>
                <td className="small">{a.cost}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {expanded.length > 0 && (
          <>
            <h3 className="small" style={{ marginTop: 12 }}>
              Lords of Men: by material and outfitting <BookBadge book="LoM" line={6077} />
            </h3>
            <div className="table-wrap">
              <table className="compact">
                <thead>
                  <tr>
                    <th>Material</th>
                    {outfits.map((o) => (
                      <th key={o} className="num">
                        {OUTFIT_NAMES[o]}
                      </th>
                    ))}
                    <th>Cost</th>
                  </tr>
                </thead>
                <tbody>
                  {expanded.map((a) => (
                    <tr key={a.id}>
                      <td>{a.name}</td>
                      {outfits.map((o) => (
                        <td key={o} className="num">
                          {pl(a.outfits![o])}
                          {a.outfitPeriod?.[o] === 'Late' ? '†' : a.outfitPeriod?.[o] === 'Ancient' ? '‡' : ''}
                        </td>
                      ))}
                      <td className="small">{a.cost}</td>
                    </tr>
                  ))}
                  {data.armorExtras.map((x) => (
                    <tr key={x.id}>
                      <td>{x.name}</td>
                      <td className="num" colSpan={outfits.length}>
                        + {pl(x)}
                        {x.avail === 'Late' ? '†' : ''}
                        {x.greaves ? ' (not with full armor)' : ''}
                      </td>
                      <td className="small">{x.cost}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="small muted">
              Protection / Load. Add the body armor and any surcoat or greaves, keep the fractions, then round up. A closed helm adds +0.5 / 0.5, our reading: the book’s Helmets table is missing. † late medieval, not in wide use by 1220. ‡ ancient, out of use by 1220.
            </p>
          </>
        )}
      </Card>
    </div>
  );
}

function BookList() {
  const cats = [...new Set(BOOKS.map((b) => b.category))];
  return (
    <div className="grid grid-3">
      {cats.map((c) => (
        <Card key={c} title={c[0].toUpperCase() + c.slice(1)}>
          {BOOKS.filter((b) => b.category === c).map((b) => (
            <div key={b.id} className="list-row">
              <Link to={`/reference/book/${b.id}`}>{b.title}</Link>
              <span className="badge book">{b.abbr}</span>
              {b.status === 'wip' && <span className="badge warn">WIP</span>}
            </div>
          ))}
        </Card>
      ))}
      {BOOK_SHELVES.filter((s) => s.note).map((s) => (
        <Card key={s.label} title={s.label}>
          <p className="small muted">{s.note}</p>
          {s.books.map((b) => (
            <div key={b.id} className="list-row">
              <Link to={`/reference/book/${b.id}`}>{b.title}</Link>
              <span className="badge book">{b.abbr}</span>
              {b.status === 'wip' && <span className="badge warn">WIP</span>}
            </div>
          ))}
        </Card>
      ))}
    </div>
  );
}

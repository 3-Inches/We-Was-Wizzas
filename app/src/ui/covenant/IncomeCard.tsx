// The covenant's sources of income (Covenants ch.5), a manor among them (Lords of Men ch.6). Moved from
// FinancesTab.tsx when that file reached its size limit.

import { INCOME_LEVELS, INCOME_LEVEL_POUNDS, INCOME_MODIFICATIONS, INCOME_TYPES, mechanicOf, miracleMultiplierOf } from '../../engine/covenantRules';
import { rollIncomeModification } from '../../engine/covenantYear';
import { knightServiceOption, newManor, poundsPerKnight } from '../../engine/manor';
import type { IncomeModification, IncomeSource, KnightServiceWay } from '../../engine/types';
import { KNIGHT_SERVICE, MANOR_POINTERS, MANOR_SOURCE } from '../../data/manor';
import { uid } from '../../util/id';
import { BookBadge, Card, Field, HowItWorks, Stepper, Total } from '../kit';
import { RulesNote } from '../RulesNote';
import type { CovTabProps } from './shared';

export function IncomeCard({ cov, update, dc, hasMiracles }: Omit<CovTabProps, 'data'> & { hasMiracles: boolean }) {
  const f = dc.finances;
  const incomeHBs = cov.hooksBoons.filter((h) => ['wealth', 'secondary-income', 'poverty', 'natural-disaster', 'right', 'contested-resource'].includes(mechanicOf(h) ?? ''));
  return (
    <Card title={`Income (${f.income} £ received)`} fold="cov-income" summary={`${f.income} £ a year from ${f.incomeLines.length} source${f.incomeLines.length === 1 ? '' : 's'}.`}>
      {f.incomeLines.map((l) => {
        const i = l.source;
        const set = (fn: (x: IncomeSource) => void) => update((c) => { const y = c.income.find((z) => z.uid === i.uid); if (y) fn(y); });
        const type = INCOME_TYPES.find((t) => t.id === i.type);
        return (
          <div key={i.uid} className="list-row" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
            <div className="row">
              <input value={i.name} style={{ flex: 1, minWidth: 100 }} onChange={(e) => set((x) => void (x.name = e.target.value))} />
              <select value={i.type} title={type?.blurb} onChange={(e) => set((x) => void (x.type = e.target.value))}>
                {!type && <option value={i.type}>{i.type || '— type —'} (own)</option>}
                {INCOME_TYPES.map((t) => (
                  <option key={t.id} value={t.id} title={t.blurb}>
                    {t.id}
                  </option>
                ))}
              </select>
              {i.inPlay ? (
                <select value={i.level} onChange={(e) => set((x) => void (x.level = e.target.value as IncomeSource['level']))}>
                  {INCOME_LEVELS.map((lv) => (
                    <option key={lv}>{lv}</option>
                  ))}
                </select>
              ) : (
                <span className="badge" title="Set by the covenant's Boons and Hooks">
                  {l.level}
                </span>
              )}
              <button className="small ghost" onClick={() => update((c) => void (c.income = c.income.filter((y) => y.uid !== i.uid)))}>
                ✕
              </button>
            </div>
            {type && <div className="small muted">{type.blurb}</div>}
            <div className="row small">
              <span>
                {l.origin === 'base' ? 'Base covenant source' : l.origin === 'secondary' ? 'From Secondary Income' : 'Gained in play'}
                {l.applied.filter((a) => a.mechanic !== 'secondary-income').map((a) => (
                  <span key={a.hb.uid} className="badge info" title={a.auto ? 'Chosen for you: set it on the Boon or Hook' : undefined}>
                    {a.hb.name} ({a.hb.size}){a.auto ? '*' : ''}
                  </span>
                ))}
              </span>
              {incomeHBs.length > 0 && (
                <select value="" onChange={(e) => e.target.value && update((c) => void (c.hooksBoons.find((h) => h.uid === e.target.value)!.target = i.uid))}>
                  <option value="">+ apply a Boon or Hook…</option>
                  {incomeHBs.map((h) => (
                    <option key={h.uid} value={h.uid}>
                      {h.name} ({h.size} {h.kind}){h.note ? ` — ${h.note}` : ''}
                    </option>
                  ))}
                </select>
              )}
              <label className="inline" title="Its level is no longer set by Boons and Hooks">
                <input type="checkbox" checked={!!i.inPlay} onChange={(e) => set((x) => void (x.inPlay = e.target.checked))} /> gained or changed in play
              </label>
            </div>
            <div className="row small">
              <Field label="This year" hint="The storyguide's choice; usually lasting">
                <div className="row tight">
                  <select value={i.modification ?? 'Status Quo'} onChange={(e) => set((x) => void (x.modification = e.target.value as IncomeModification))}>
                    {INCOME_MODIFICATIONS.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.id} (×{m.mult})
                      </option>
                    ))}
                  </select>
                  <button className="small ghost" title="Roll the Income Modification table: a stress die, botch Slump … 20+ Boom (Covenants ch.5)" onClick={() => set((x) => void (x.modification = rollIncomeModification().id))}>
                    🎲
                  </button>
                </div>
              </Field>
              <label className="inline" title={`Enter the pounds by hand instead of the book's ${INCOME_LEVEL_POUNDS[l.level]} £`}>
                <input type="checkbox" checked={!!i.customPounds} onChange={(e) => set((x) => void ((x.customPounds = e.target.checked), e.target.checked && (x.pounds = l.base)))} /> own figure
              </label>
              {i.customPounds && <Stepper value={i.pounds} min={0} step={5} width={50} onChange={(v) => set((x) => void (x.pounds = v))} />}
              <label className="inline" title="A tenth goes to the Church">
                <input type="checkbox" checked={!!i.tithed} onChange={(e) => set((x) => void ((x.tithed = e.target.checked), !e.target.checked && (x.miracle = false)))} /> tithed
              </label>
              {hasMiracles && (
                <label className="inline" title={`Tithing Miracles: ×${miracleMultiplierOf(cov)}`}>
                  <input type="checkbox" checked={!!i.miracle} onChange={(e) => set((x) => void ((x.miracle = e.target.checked), e.target.checked && (x.tithed = true)))} /> Tithing Miracle
                </label>
              )}
              <span style={{ flex: 1 }} />
              <Total
                value={`${l.received} £`}
                label="Income received"
                parts={[
                  { label: i.customPounds ? 'Own figure' : `${l.level} source`, value: l.base },
                  ...(l.gross !== l.base ? [{ label: 'This year / Natural Disaster', value: Math.round((l.gross - l.base) * 10) / 10 }] : []),
                  ...(l.tithe ? [{ label: 'Tithe (a tenth)', value: -Math.round(l.tithe * 10) / 10 }] : []),
                  ...(l.miracle ? [{ label: 'Tithing Miracle', value: Math.round(l.miracle * 10) / 10 }] : []),
                  ...(l.received !== Math.round((l.gross - l.tithe + l.miracle) * 10) / 10 ? [{ label: 'Rounded up', value: Math.round((l.received - (l.gross - l.tithe + l.miracle)) * 10) / 10 }] : []),
                ]}
                notes={l.notes}
              />
            </div>
            {(i.manor || i.type === 'Agriculture') && <ManorRow source={i} level={l.level} set={set} />}
            {l.notes.length > 0 && <div className="small muted">{l.notes.join('; ')}</div>}
          </div>
        );
      })}
      <div className="row" style={{ marginTop: 6 }}>
        <button className="small" onClick={() => update((x) => void x.income.push({ uid: uid(), name: 'Income source', type: 'Agriculture', level: 'Typical', pounds: 100, customPounds: false, inPlay: true }))}>
          + Income source gained in play
        </button>
        <label className="inline small" title="Covenants ch.5: the 100 £ guideline assumes about six magi">
          <input type="checkbox" checked={!!cov.finances.magiIncomeAdjust} onChange={(e) => update((x) => void (x.finances.magiIncomeAdjust = e.target.checked))} /> adjust the principal source by
          15 £ per magus above or below six
        </label>
      </div>
      {hasMiracles && (
        <Field label="Tithing Miracles multiplier" hint="1.8 by default (the tithed tenth made good and the rest doubled); up to 3">
          <Stepper value={miracleMultiplierOf(cov)} min={1} max={3} step={0.1} width={46} onChange={(v) => update((x) => void (x.finances.miracleMultiplier = Math.round(v * 10) / 10))} />
        </Field>
      )}
      {f.incomeIssues.map((iss, k) => (
        <div key={k} className="issue warning">
          <span className="badge warn">check</span>
          <div className="msg">{iss.message}</div>
          {iss.fix && (
            <button className="small" onClick={() => update((x) => iss.fix!(x))}>
              {iss.fixLabel ?? 'Fix'}
            </button>
          )}
        </div>
      ))}
      <HowItWorks label="How the sources follow the Boons and Hooks">
        Sources and their levels follow the Boons and Hooks (Covenants ch.5): one Typical source (100 £) to start; Secondary Income adds a Typical source; Wealth raises a Typical source to Greater
        (250 £, Minor) or Legendary (1000 £, Major); Poverty leaves one Lesser source (40 £, Minor) or none (Major). Right protects a source but adds nothing. A * marks a Boon or Hook placed on a
        source for you. What the covenant receives is rounded up.
      </HowItWorks>
    </Card>
  );
}

/** Whether an Agriculture source is a manor, and the knight service it owes (Lords of Men ch.6). */
function ManorRow({ source: i, level, set }: { source: IncomeSource; level: IncomeSource['level']; set: (fn: (x: IncomeSource) => void) => void }) {
  const m = i.manor;
  const opt = m ? knightServiceOption(m.way) : undefined;
  return (
    <div className="small">
      <div className="row small">
        <label className="inline" title="A manor: land, its village and the service owed for it (Lords of Men ch.6)">
          <input
            type="checkbox"
            checked={!!m}
            onChange={(e) =>
              set((x) => {
                if (!e.target.checked) return void delete x.manor;
                x.manor = newManor();
                // one manor is a Lesser source (LoM line 3030); a source the Boons set, or the troupe's own figure, keeps its level
                if (x.inPlay && !x.customPounds) x.level = 'Lesser';
              })
            }
          />{' '}
          a manor
        </label>
        {m && (
          <Field label="Knights owed" hint="a year; 0 if none">
            <Stepper value={m.knights} min={0} max={20} width={40} onChange={(v) => set((x) => void (x.manor!.knights = v))} />
          </Field>
        )}
        {m && m.knights > 0 && opt && (
          <>
            <Field label="Met by">
              <select value={m.way} title={opt.text} onChange={(e) => set((x) => void ((x.manor!.way = e.target.value as KnightServiceWay), delete x.manor!.pounds))}>
                {KNIGHT_SERVICE.map((o) => (
                  <option key={o.id} value={o.id} title={o.text}>
                    {o.label} ({o.most !== undefined ? `up to ${o.most}` : o.pounds} £)
                  </option>
                ))}
              </select>
            </Field>
            <Field label="£ a knight" hint={opt.most !== undefined ? `up to ${opt.most}; 0 if not levied` : `the book: ${opt.id === 'mesnie' ? 'about ' : ''}${opt.pounds}`}>
              <Stepper value={poundsPerKnight(m)} min={0} max={opt.most ?? 100} width={40} onChange={(v) => set((x) => void (x.manor!.pounds = v))} />
            </Field>
          </>
        )}
      </div>
      {m && (
        <RulesNote
          book={MANOR_SOURCE.book}
          line={MANOR_SOURCE.line!}
          endLine={3034}
          detail={
            <>
              {MANOR_POINTERS.map((p) => (
                <div key={p.label}>
                  {p.label} <BookBadge book={p.source.book} line={p.source.line} />
                </div>
              ))}
            </>
          }
        >
          One manor that owes no knight service is a Lesser source{level !== 'Lesser' ? `; this one is ${level}, as an estate of several manors may be` : ''}. Where service is owed, what meeting it costs is spent each year with
          the covenant’s tithes and taxes.{opt && m.knights > 0 ? ` ${opt.text}` : ''}
          {i.type !== 'Agriculture' ? ' A manor is reckoned as an Agriculture source (line 3436).' : ''}
        </RulesNote>
      )}
    </div>
  );
}

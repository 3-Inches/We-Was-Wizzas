import { uid } from '../../util/id';
import { allCombatLines } from '../../engine/combat';
import { Card, Field, signed } from '../kit';
import { RollAtTable, useEditable } from '../play';
import { bookOn } from '../../engine/optional';
import { useSaga } from '../../store/hooks';
import { horseById, horsesFor } from '../../data/horses';
import type { CharEditor } from './useChar';
import { ArmorFields, WeaponMake, WeaponOptions, periodNote } from './ArmsFields';
import { armorOf, offeredWeapons, qualityName } from '../../engine/arms';

export default function EquipmentEditor({ ed }: { ed: CharEditor }) {
  const { c, d, data, update } = ed;
  const edit = useEditable(c);
  const saga = useSaga(c?.sagaId);
  if (!c || !d) return null;
  const lom = bookOn(saga, 'LoM');
  const horses = horsesFor(lom);
  const mount = c.equipment.mount;
  const horse = horseById(mount?.horseId);
  const offered = offeredWeapons(data);
  const weapons = offered.filter((w) => !['dodge', 'fist', 'kick'].includes(w.id));
  const shields = offered.filter((w) => /shield/i.test(w.name));
  const worn = armorOf(c.equipment, data);
  const q = (n?: number) => (n ? `${qualityName(n)} ` : '');
  const lines = allCombatLines(d, data);
  return (
    <Card title="Weapons, armor & combat" tour="equipment">
      <div className="grid grid-2">
        {edit ? <div>
          <ArmorFields c={c} data={data} update={update} lom={lom} />
          <div className="small" style={{ marginTop: 8 }}>
            <b>Weapons & loadouts</b>
          </div>
          {c.equipment.weapons.map((w) => {
            const def = data.weaponById.get(w.weaponId);
            const set = (fn: (lo: typeof w) => void) => update((x) => void fn(x.equipment.weapons.find((y) => y.uid === w.uid)!));
            return (
              <div key={w.uid}>
                <div className="row" style={{ marginBottom: 4 }}>
                  <select value={w.weaponId} aria-label="Weapon" onChange={(e) => set((lo) => void (lo.weaponId = e.target.value))}>
                    {def && !weapons.includes(def) && <option value={def.id}>{def.name}</option>}
                    <WeaponOptions list={weapons} />
                  </select>
                  <select value={w.shieldId ?? ''} aria-label="Shield" onChange={(e) => set((lo) => void (lo.shieldId = e.target.value || undefined))}>
                    <option value="">no shield</option>
                    {shields.map((s) => (
                      <option key={s.id} value={s.id}>
                        + {s.name}
                      </option>
                    ))}
                  </select>
                  <button className="small ghost" onClick={() => update((x) => void (x.equipment.weapons = x.equipment.weapons.filter((y) => y.uid !== w.uid)))}>
                    ✕
                  </button>
                </div>
                {lom && <WeaponMake w={w} def={def} shield={w.shieldId ? data.weaponById.get(w.shieldId) : undefined} set={set} />}
              </div>
            );
          })}
          <button className="small" onClick={() => update((x) => void x.equipment.weapons.push({ uid: uid(), weaponId: weapons[0]?.id ?? 'dagger' }))}>
            + Weapon
          </button>
          <Field label="Horse">
            <div className="row">
              <select
                value={mount?.horseId ?? ''}
                onChange={(e) => update((x) => void (x.equipment.mount = e.target.value ? { ...x.equipment.mount, horseId: e.target.value, wounds: undefined } : undefined))}
                aria-label="Horse"
              >
                <option value="">No horse</option>
                {horse && !horses.includes(horse) && <option value={horse.id}>{horse.name}</option>}
                {horses.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name}
                    {h.trained === true ? ', trained for battle' : h.trained === 'ride3' ? ', for battle with Ride 3' : ''}
                    {h.price ? ` (${h.price})` : ''}
                  </option>
                ))}
              </select>
              {mount && <input value={mount.name ?? ''} placeholder="its name" style={{ width: 110 }} aria-label="The horse’s name" onChange={(e) => update((x) => void (x.equipment.mount && (x.equipment.mount.name = e.target.value || undefined)))} />}
            </div>
          </Field>
          <Field label="Other possessions">
            <textarea value={c.equipment.other} onChange={(e) => update((x) => void (x.equipment.other = e.target.value))} rows={3} />
          </Field>
        </div> : (
          <div className="small stack" style={{ gap: 4 }}>
            <div>
              Armor: <b>{worn ? `${q(c.equipment.armorQuality)}${worn.name}${(c.equipment.armorExtras ?? []).map((id) => `, ${data.armorExtras.find((x) => x.id === id)?.name.toLowerCase() ?? id}`).join('')} (Protection +${worn.prot})` : 'none'}</b>
            </div>
            <div>
              Weapons:{' '}
              <b>
                {c.equipment.weapons.length
                  ? c.equipment.weapons.map((w) => `${q(w.quality)}${w.make ? `${w.make} ` : ''}${data.weaponById.get(w.weaponId)?.name ?? w.weaponId}${periodNote(data.weaponById.get(w.weaponId)?.lom?.avail)}${w.shieldId ? ` and ${q(w.shieldQuality)}${data.weaponById.get(w.shieldId)?.name ?? 'a shield'}` : ''}`).join('; ')
                  : 'none'}
              </b>
            </div>
            {horse && (
              <div>
                Horse: <b>{mount?.name ? `${mount.name}, a ${horse.name.replace(/ \(.*/, '').toLowerCase()}` : horse.name}</b>
              </div>
            )}
            {c.equipment.other && <div style={{ whiteSpace: 'pre-wrap' }}>{c.equipment.other}</div>}
            <RollAtTable sagaId={c.sagaId} who={c.id} where="items" what="Armor and weapons are changed" />
          </div>
        )}
        <div>
          <div className="row" style={{ marginBottom: 8 }}>
            <div className="stat">
              <span className="v">{signed(d.soak)}</span>
              <span className="l">Soak</span>
            </div>
            <div className="stat">
              <span className="v">{d.load}</span>
              <span className="l">Load</span>
            </div>
            <div className="stat">
              <span className="v">{d.burden}</span>
              <span className="l">Burden</span>
            </div>
            <div className="stat">
              <span className="v">{d.encumbrance}</span>
              <span className="l">Encumbrance</span>
            </div>
            <div className="stat">
              <span className="v">{signed(d.size)}</span>
              <span className="l">Size</span>
            </div>
          </div>
          <table className="compact">
            <thead>
              <tr>
                <th>Weapon</th>
                <th className="num">Init</th>
                <th className="num">Atk</th>
                <th className="num">Dfn</th>
                <th className="num">Dam</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((l, i) => (
                <tr key={i}>
                  <td>
                    {l.name}
                    <span className="small muted">
                      {' '}
                      {l.ability} {l.abilityScore}
                      {l.specialty ? '*' : ''}
                    </span>
                    {l.notes.map((n, j) => (
                      <div key={j} className="small warn-text">
                        {n}
                      </div>
                    ))}
                  </td>
                  <td className="num">{signed(l.init)}</td>
                  <td className="num">{l.atk === null ? '—' : signed(l.atk)}</td>
                  <td className="num">{signed(l.dfn)}</td>
                  <td className="num">{l.dam === null ? '—' : signed(l.dam)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="small muted">Totals exclude the stress die. Wound and Fatigue penalties are included when present.</p>
        </div>
      </div>
    </Card>
  );
}

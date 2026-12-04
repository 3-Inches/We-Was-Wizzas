// A blow in combat at the Game Table: Attack against Defense, the wound it gives, and the rider's and
// the battlefield's modifiers (Lords of Men, Mounted Combat and Battlefield Situations).
import { useState } from 'react';
import { characterBotchDice } from '../../engine/botchDice';
import { allCombatLines, woundFromDamage } from '../../engine/combat';
import { describeStress, stressDie } from '../../engine/dice';
import { GAITS, NO_SITUATION, addHorseWound, combatBotchDice, horseWound, horseWoundEffect, horseWoundPenalty, isLargeWeapon, mountedRoll, shockOfCharge, situationMods, type Gait, type Situation } from '../../engine/mounted';
import { bookOn, optionOn } from '../../engine/optional';
import { noHelmetDice } from '../../engine/arms';
import { actionPenalties, exchange, exchangeOutcome, type Exchange, type ExchangeOptions, type SideRoll, type WoundLevel } from '../../engine/rolls';
import { useStore } from '../../store/store';
import { AfterRoll } from '../AfterRoll';
import { SituationFields, mountOf, mountState, partsLine, rideOf } from '../character/sheet/MountedCombat';
import { BookBadge, Card, Field, Stepper, signed } from '../kit';
import { CharSelect, derive, useApplyWound, woundText, type Ctx } from './TableRolls';

interface Side {
  mounted: boolean;
  gait: Gait;
  charge: boolean;
  sit: Situation;
}
const NO_SIDE: Side = { mounted: false, gait: 'still', charge: false, sit: NO_SITUATION };

export function BlowCard({ x }: { x: Ctx }) {
  const apply = useApplyWound();
  const updateCharacter = useStore((s) => s.updateCharacter);
  const [atkId, setAtkId] = useState<string>();
  const [dfnId, setDfnId] = useState<string>();
  const [atkLine, setAtkLine] = useState(0);
  const [dfnLine, setDfnLine] = useState(0);
  const [m, setM] = useState({ atk: 6, dam: 5, dfn: 6, soak: 3, size: 0 });
  const [as, setAs] = useState<Side>(NO_SIDE);
  const [ds, setDs] = useState<Side>(NO_SIDE);
  const [atHorse, setAtHorse] = useState(false);
  const [saddle, setSaddle] = useState(0);
  const [res, setRes] = useState<{ id: number; text: string; wound: WoundLevel; to?: string; horse?: boolean; ex: Exchange; o: ExchangeOptions; who: string; charging?: boolean; braced?: boolean }>();
  const A = derive(x, atkId);
  const D = derive(x, dfnId);
  const lom = bookOn(x.saga, 'LoM');
  const aMount = mountOf(A?.c);
  const dMount = mountOf(D?.c);
  // a horse that has fallen, Incapacitated or dead, leaves its rider on foot (LoM line 5500)
  const aRiding = as.mounted && !aMount?.wounds.down;
  const dRiding = ds.mounted && !dMount?.wounds.down;
  const al = A ? allCombatLines(A.d, x.data, { onFoot: !aRiding, mounted: aRiding }).filter((l) => l.atk !== null) : [];
  const dl = D ? allCombatLines(D.d, x.data, { onFoot: !dRiding, mounted: dRiding }) : [];
  const aLine = al[atkLine];
  const dLine = dl[dfnLine];
  const missile = aLine?.kind === 'missile';
  const thrown = aLine?.ability === 'Thrown Weapon';
  // a charge: in melee or with a hand-hurled weapon (LoM line 5235), not on a horse with a Heavy Wound (line 5499)
  const canCharge = lom && (!missile || thrown) && !aMount?.wounds.heavy && !aMount?.wounds.down;
  const moving = optionOn(x.saga, 'movingHorseDefense');
  const amr = A && aLine && as.mounted ? mountedRoll({ ride: rideOf(A.d), ...mountState(aMount), lom, missile, thrown, abilityScore: aLine.abilityScore, gait: as.gait, charge: as.charge && canCharge, movingDefense: moving }) : undefined;
  // the defender's horse panicking takes nothing from their Defense; an untrained one is only engaged in melee
  const dmr = D && dLine && ds.mounted ? mountedRoll({ ride: rideOf(D.d), ...mountState(dMount), lom, missile, abilityScore: dLine.abilityScore, gait: ds.gait, charge: false, movingDefense: moving }) : undefined;
  const asm = situationMods(as.sit, { melee: !missile, mounted: aRiding, charging: !!amr?.charging, large: !!aLine && isLargeWeapon(aLine) });
  const dsm = situationMods(ds.sit, { melee: !missile, mounted: dRiding, charging: false, large: !!dLine && isLargeWeapon(dLine) });
  // the blow at the defender's horse: its own Defense (its hooves', else Quickness and Brawl), Soak and Size (LoM line 5484)
  const horse = atHorse && dMount ? dMount.horse : undefined;
  const horseDfn = horse ? (horse.hooves?.dfn ?? horse.characteristics.Qik + horse.abilities.brawl) + horseWoundPenalty(dMount!.wounds) : 0;
  const atk = (A ? (aLine?.atk ?? 0) : m.atk) + (amr?.atk ?? 0) + asm.atk;
  const dam = A ? (aLine?.dam ?? 0) : m.dam;
  const missileDfn = missile ? (dmr?.dfnMissile ?? 0) : 0;
  const dfn = horse ? horseDfn + missileDfn : (D ? (dLine?.dfn ?? 0) : m.dfn) + (dmr?.dfn ?? 0) + missileDfn + dsm.dfn;
  const soak = horse ? horse.soak : D ? D.d.soak : m.soak;
  const size = horse ? horse.size : D ? D.d.size : m.size;
  // botch dice: the battlefield's, three for a weapon used untrained (DE line 7212), and one on Defense against a melee
  // attack for a defender without a helmet, under the option (LoM line 6132)
  const aUntrained = A ? (aLine?.untrainedDice ?? 0) : 0;
  const dUntrained = D && !horse ? (dLine?.untrainedDice ?? 0) : 0;
  const bareHead = D && !horse && !missile ? noHelmetDice(D.c.equipment, optionOn(x.saga, 'noHelmet')) : 0;
  const aDice = combatBotchDice(asm.botch + aUntrained);
  const dDice = combatBotchDice(dsm.botch + dUntrained + bareHead);
  // the Clash of Weapons: a melee Attack Total that equals the Defense Total (LoM line 5969), with a weapon that can break
  const clashOn = optionOn(x.saga, 'clashOfWeapons') && !missile && x.data.weaponById.get(aLine?.weaponId ?? '')?.lom?.damageLevels != null;
  const aMods = partsLine([...(amr?.parts ?? []), ...asm.parts]);
  const dMods = horse ? `${dMount!.label}’s own Defense` : partsLine([...(dmr?.parts ?? []), ...(missileDfn ? [{ label: 'A moving horse, against a missile', dfn: missileDfn }] : []), ...dsm.parts]);
  const sideFields = (who: 'atk' | 'dfn') => {
    const g = who === 'atk' ? A : D;
    const s = who === 'atk' ? as : ds;
    const set = who === 'atk' ? setAs : setDs;
    const mt = who === 'atk' ? aMount : dMount;
    return (
      <div className="stack small" style={{ gap: 4 }}>
        <b>{who === 'atk' ? `The attacker${A ? `, ${A.c.name}` : ''}` : `The defender${D ? `, ${D.c.name}` : ''}`}</b>
        {g && (
          <div className="row">
            <label className="inline">
              <input type="checkbox" checked={s.mounted} onChange={(e) => set({ ...s, mounted: e.target.checked, charge: false })} /> Mounted{mt ? ` on ${mt.label}` : ''}
            </label>
            {s.mounted && lom && (
              <label className="inline">
                Gait:
                <select value={s.gait} onChange={(e) => set({ ...s, gait: e.target.value as Gait })}>
                  {GAITS.map((gt) => (
                    <option key={gt.id} value={gt.id}>
                      {gt.label}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {who === 'atk' && s.mounted && canCharge && (
              <label className="inline">
                <input type="checkbox" checked={s.charge} onChange={(e) => set({ ...s, charge: e.target.checked })} /> Charge
              </label>
            )}
            {who === 'dfn' && dMount && (
              <label className="inline" title="Knights think it ignoble; common soldiers do not hesitate">
                <input type="checkbox" checked={atHorse} onChange={(e) => setAtHorse(e.target.checked)} /> Strike {dMount.label} instead
              </label>
            )}
          </div>
        )}
        <SituationFields s={s.sit} onChange={(sit) => set({ ...s, sit })} />
      </div>
    );
  };
  // Option: Shock of the Charge (LoM line 5452): a mounted charge that hits a target smaller than the horse,
  // worked out from the blow as it stands, after Confidence or a reroll changes it
  const shockOn = optionOn(x.saga, 'shockOfCharge');
  const sh = res && shockOn && res.charging && !res.braced && aMount && res.ex.damage > 0 ? shockOfCharge({ damageTotal: res.ex.damage, horseSize: aMount.horse.size, targetSize: res.o.size ?? 0, targetIsHorse: res.horse }) : undefined;
  const shock = sh?.applies ? sh.ease : undefined;
  return (
    <Card title="A blow in combat">
      <p className="small muted" style={{ marginTop: 0 }}>
        Attack against Defense, each with a stress die. If it lands, the Attack Advantage plus the weapon’s Damage, less Soak, gives the wound.
      </p>
      <div className="grid grid-2">
        <div className="row small">
          <CharSelect x={x} value={atkId} onChange={(id) => (setAtkId(id), setAtkLine(0), setAs(NO_SIDE))} label="Attacker" />
          {A ? (
            <Field label="With">
              <select value={atkLine} onChange={(e) => setAtkLine(Number(e.target.value))}>
                {al.map((l, i) => (
                  <option key={i} value={i}>
                    {l.name} (Atk {signed(l.atk ?? 0)}, Dam {signed(l.dam ?? 0)})
                  </option>
                ))}
              </select>
            </Field>
          ) : (
            <>
              <Field label="Attack">
                <Stepper value={m.atk} width={40} onChange={(v) => setM({ ...m, atk: v })} />
              </Field>
              <Field label="Damage">
                <Stepper value={m.dam} width={40} onChange={(v) => setM({ ...m, dam: v })} />
              </Field>
            </>
          )}
        </div>
        <div className="row small">
          <CharSelect x={x} value={dfnId} onChange={(id) => (setDfnId(id), setDfnLine(0), setDs(NO_SIDE), setAtHorse(false))} label="Defender" />
          {D ? (
            <Field label="Defending with">
              <select value={dfnLine} onChange={(e) => setDfnLine(Number(e.target.value))}>
                {dl.map((l, i) => (
                  <option key={i} value={i}>
                    {l.name} (Dfn {signed(l.dfn)})
                  </option>
                ))}
              </select>
            </Field>
          ) : (
            <>
              <Field label="Defense">
                <Stepper value={m.dfn} width={40} onChange={(v) => setM({ ...m, dfn: v })} />
              </Field>
              <Field label="Soak">
                <Stepper value={m.soak} width={40} onChange={(v) => setM({ ...m, soak: v })} />
              </Field>
              <Field label="Size">
                <Stepper value={m.size} min={-4} max={10} width={34} onChange={(v) => setM({ ...m, size: v })} />
              </Field>
            </>
          )}
        </div>
      </div>
      <details className="small" style={{ marginTop: 6 }}>
        <summary>Mounted, and the battlefield</summary>
        <div className="grid grid-2" style={{ marginTop: 4 }}>
          {sideFields('atk')}
          {sideFields('dfn')}
        </div>
      </details>
      <p className="small" style={{ margin: '6px 0 0' }}>
        Attack {signed(atk)}
        {aMods ? ` (${aMods})` : ''} against Defense {signed(dfn)}
        {dMods ? ` (${dMods})` : ''}; Damage {signed(dam)} against Soak {signed(soak)}.
        {aUntrained ? ` The attacker uses ${aLine?.ability} untrained: three more botch dice.` : ''}
        {dUntrained ? ` The defender uses ${dLine?.ability} untrained: three more botch dice.` : ''}
        {bareHead ? ' The defender has no helmet: one more botch die on Defense.' : ''}
      </p>
      {[...(amr?.notes.slice(aMount?.wounds.down ? 0 : 1) ?? [])].map((n, i) => (
        <p key={i} className="small muted" style={{ margin: '2px 0 0' }}>
          {n}
        </p>
      ))}
      <button
        className="primary"
        style={{ marginTop: 6 }}
        disabled={!!amr?.noAttack}
        title={amr?.noAttack ? 'The rider of a panicked horse can’t attack, except to finish a charge' : undefined}
        onClick={() => {
          const o: ExchangeOptions = { atk, dam, dfn, soak, size, wound: horse ? (e) => horseWound(e, horse.size) : D ? (e) => woundFromDamage(D.d, e) : undefined };
          const r = exchange(o, undefined, characterBotchDice(A?.c, aDice), characterBotchDice(D?.c, dDice));
          const target = horse ? dMount!.label : (D?.c.name ?? 'the defender');
          const who = `${A?.c.name ?? 'The attacker'} strikes at ${target}.`;
          setRes({ id: Date.now(), text: `${who} ${r.text}`, wound: r.wound, to: D?.c.id, horse: !!horse, ex: r, o, who, charging: !!amr?.charging });
        }}
      >
        Strike
      </button>
      {res && (
        <div className="stack" style={{ gap: 4, marginTop: 6 }}>
          {(['attack', 'defense'] as const).map((k) => {
            const g = k === 'attack' ? A : D;
            if (!g || (k === 'defense' && res.horse)) return null;
            const r = res.ex[k];
            const other = res.ex[k === 'attack' ? 'defense' : 'attack'];
            const fell = r.botched ? r.base : r.total - (r.bonus ?? 0);
            return (
              <AfterRoll
                key={`${res.id}${k}`}
                c={g.c}
                d={g.d}
                total={fell}
                ease={other.botched ? null : k === 'attack' ? other.total + 1 : other.total}
                botchFaces={r.faces}
                what={k === 'attack' ? 'Attack' : 'Defense'}
                onChange={(ch) => {
                  const next: SideRoll = { ...r, botched: ch.botch, faces: ch.faces ?? r.faces, total: ch.botch ? 0 : fell + ch.bonus, bonus: ch.bonus };
                  const ex = exchangeOutcome(k === 'attack' ? next : res.ex.attack, k === 'defense' ? next : res.ex.defense, res.o);
                  setRes({ ...res, ex, wound: ex.wound, text: `${res.who} ${ex.text}` });
                }}
              />
            );
          })}
        </div>
      )}
      {res && clashOn && !res.horse && !res.ex.attack.botched && !res.ex.defense.botched && res.ex.attack.total === res.ex.defense.total && (
        <p className="small" style={{ margin: '6px 0 0' }}>
          The totals are equal: the weapons clash. Each rolls Strength + Weapon Ability + a simple die; the lower rolls a stress die + Weapon Ability against 9, or loses a damage level of the weapon. <BookBadge book="LoM" line={5969} />
        </p>
      )}
      {res && (
        <div className="row small" style={{ marginTop: 6 }}>
          <span style={{ flex: 1 }}>{res.text}</span>
          {res.to && res.wound !== 'none' && !res.horse && (
            <button className="small danger" onClick={() => (apply(res.to!, res.wound), setRes({ ...res, to: undefined }))}>
              Give {D?.c.name} {woundText(res.wound)}
            </button>
          )}
          {res.to && res.wound !== 'none' && res.horse && dMount && (
            <button
              className="small danger"
              onClick={() => {
                const after = addHorseWound(dMount.wounds, res.wound);
                // what the wound does to the rider is Lords of Men's (line 5494): a Medium or Heavy Wound panics the horse
                const e = lom ? horseWoundEffect(res.wound, after) : undefined;
                updateCharacter(res.to!, (c) => {
                  if (!c.equipment.mount) return;
                  c.equipment.mount.wounds = after;
                  if (e?.panics) c.equipment.mount.panic = 'wound';
                  else if (after.down) delete c.equipment.mount.panic;
                });
                setRes({ ...res, to: undefined, text: `${res.text}${e ? ` ${e.text} The rider’s rolls are on ${D?.c.name}’s horse card, above, when ${D?.c.name} is the one who fights.` : ''}` });
              }}
            >
              Give {dMount.label} {woundText(res.wound)}
            </button>
          )}
        </div>
      )}
      {res && shock !== undefined && D && (
        <div className="row small" style={{ marginTop: 6 }}>
          <span style={{ flex: 1 }}>
            Shock of the charge: {D.c.name} rolls to stay up against {shock}, or falls prone{dRiding ? ' from the saddle' : ''}. <BookBadge book="LoM" line={5452} />
          </span>
          {dRiding && (
            <select value={saddle} onChange={(e) => setSaddle(Number(e.target.value))} aria-label="Saddle">
              <option value={0}>a saddle with stirrups</option>
              <option value={3}>a cantled saddle (+3)</option>
              <option value={-3}>no stirrups (−3)</option>
            </select>
          )}
          <button
            className="small"
            onClick={() => {
              const ch = D.d.characteristics;
              // the roll takes the defender's penalties for wounds, Fatigue and disease, as every roll of theirs (DE)
              const bonus = (dRiding ? ch.Dex.value + rideOf(D.d) + saddle : ch.Str.value + D.d.size + (dLine?.abilityScore ?? 0)) + actionPenalties(D.d).total;
              const r = stressDie(characterBotchDice(D.c, 1));
              const total = bonus + r.value;
              setRes({ ...res, braced: true, text: `${res.text} ${D.c.name} braces: ${signed(bonus)} + ${describeStress(r)} = ${r.botches ? 'a botch' : total} against ${shock}: ${!r.botches && total >= shock ? 'they stay up' : 'they are knocked down, prone'}.` });
            }}
          >
            Roll {dRiding ? 'Dexterity + Ride' : 'Strength + Size + Combat Ability'}
          </button>
        </div>
      )}
      {shock !== undefined && !D && <p className="small">Shock of the charge: the target rolls to stay up against {shock}, or falls prone.</p>}
    </Card>
  );
}

// Fighting from horseback and the battlefield's situation, as controls the combat rolls and a blow share,
// and the horse's own card on Game Table › Dice › Combat & perils (Lords of Men, Chapter Nine).
import { useState } from 'react';
import { horseById, type HorseDef } from '../../../data/horses';
import { abilityTotal, type DerivedCharacter } from '../../../engine/character/derive';
import { rollBotchDice } from '../../../engine/botchDice';
import { woundFromDamage } from '../../../engine/combat';
import { describeStress, stressDie } from '../../../engine/dice';
import { CONCEALMENT, COVER, GAITS, NO_WOUNDS, addHorseWound, fallFromHorse, horseStressRoll, horseTrained, horseWoundEffect, horseWoundPenalty, pinned, riderRolls, type Gait, type HorseWounds, type Situation } from '../../../engine/mounted';
import { bookOn } from '../../../engine/optional';
import { actionPenalties, perilDamage, type WoundLevel } from '../../../engine/rolls';
import type { Character, Saga } from '../../../engine/types';
import { BookBadge, Card, signed } from '../../kit';
import type { CharEditor } from '../useChar';

export const horseShort = (h: HorseDef) => h.name.replace(/ \(.*/, '');
/** The character's horse, by its name if it has one. */
export function mountOf(c: Character | undefined): { horse: HorseDef; label: string; wounds: HorseWounds; panic?: 'wound' | 'yes' } | undefined {
  const m = c?.equipment.mount;
  const horse = horseById(m?.horseId);
  if (!m || !horse) return undefined;
  return { horse, label: m.name ? `${m.name} (${horseShort(horse).toLowerCase()})` : horseShort(horse), wounds: { ...NO_WOUNDS, ...m.wounds }, panic: m.panic };
}
/** What the horse's state brings to the rider's rolls (`mountedRoll`): its training, a Heavy Wound, a fall, a panic. */
export const mountState = (m: ReturnType<typeof mountOf>) => ({ horse: m?.horse, heavyWound: !!m?.wounds.heavy, down: m?.wounds.down, panicked: !!m?.panic });
export const rideOf = (d: DerivedCharacter) => abilityTotal(d, 'ride');

/** A list of modifiers in a line: "Mounted +3 Attack, +3 Defense; Cover +6 Defense". */
export function partsLine(parts: { label: string; atk?: number; dfn?: number }[]): string {
  return parts
    .filter((p) => p.atk || p.dfn)
    .map((p) => `${p.label} ${[p.atk ? `${signed(p.atk)} Attack` : '', p.dfn ? `${signed(p.dfn)} Defense` : ''].filter(Boolean).join(', ')}`)
    .join('; ');
}

const SG = [-6, -3, -1, 0, 1, 3, 6];

/** The battlefield's situation (LoM line 5555): each control a row of the book's tables. */
export function SituationFields({ s, onChange, who }: { s: Situation; onChange: (s: Situation) => void; who?: string }) {
  const set = (p: Partial<Situation>) => onChange({ ...s, ...p });
  return (
    <div className="stack small" style={{ gap: 4 }}>
      {who && <b>{who}</b>}
      <div className="row">
        <label className="inline">
          <input type="checkbox" checked={s.higher} onChange={(e) => set({ higher: e.target.checked })} /> On higher ground (+1 Attack and Defense; not mounted, unless charging down a slope)
        </label>
      </div>
      <div className="row">
        <label className="inline">
          Cover, against missiles and melee:
          <select value={s.cover} onChange={(e) => set({ cover: Number(e.target.value) })}>
            {COVER.map((c) => (
              <option key={c.v} value={c.v}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="row">
        <label className="inline">
          Hard to see:
          <select value={s.conceal} onChange={(e) => set({ conceal: Number(e.target.value) })}>
            {CONCEALMENT.map((c) => (
              <option key={c.v} value={c.v}>
                {c.label}
                {c.v ? ` (+${c.dfn} Defense, +${c.atk} melee Attack unseen)` : ''}
              </option>
            ))}
          </select>
        </label>
        {s.conceal > 0 && (
          <label className="inline">
            <input type="checkbox" checked={s.unseen} onChange={(e) => set({ unseen: e.target.checked })} /> attacks without being seen
          </label>
        )}
      </div>
      <div className="row">
        <label className="inline">
          <input type="checkbox" checked={s.foeProne} onChange={(e) => set({ foeProne: e.target.checked })} /> The foe is prone (+6 melee Attack)
        </label>
      </div>
      <div className="row">
        <label className="inline">
          A low ceiling or a tight space, for a spear or large weapon:
          <select value={s.cramped} onChange={(e) => set({ cramped: Number(e.target.value) })}>
            {[0, 1, 2, 3].map((v) => (
              <option key={v} value={v}>
                {v ? `−${v}` : 'no'}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="row">
        <label className="inline">
          Cannot see allies or the ground (fog, a night melee): extra botch dice
          <select value={s.blind} onChange={(e) => set({ blind: Number(e.target.value) })}>
            {[0, 1, 2, 3, 4, 5].map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="row">
        <span>The storyguide’s modifier (+1 slight, +3 like a horse’s height, +6 like a prone foe):</span>
        <label className="inline">
          Attack
          <select value={s.otherAtk} onChange={(e) => set({ otherAtk: Number(e.target.value) })}>
            {SG.map((v) => (
              <option key={v} value={v}>
                {v ? signed(v) : '0'}
              </option>
            ))}
          </select>
        </label>
        <label className="inline">
          Defense
          <select value={s.otherDfn} onChange={(e) => set({ otherDfn: Number(e.target.value) })}>
            {SG.map((v) => (
              <option key={v} value={v}>
                {v ? signed(v) : '0'}
              </option>
            ))}
          </select>
        </label>
      </div>
      <span className="muted">
        Battlefield Situations <BookBadge book="LoM" line={5555} />
      </span>
    </div>
  );
}

/** Lords of Men's optional combat rules that change the round itself: a troupe chooses them once, and plays them at the table. */
const ROUND_RULES: { label: string; line: number; text: string }[] = [
  { label: 'The Combat Round', line: 4891, text: 'when to roll Initiative, actions and reactions, fast and delayed actions' },
  { label: 'Tactical Movement', line: 5053, text: 'how far each one moves in a round, and obstacles' },
  { label: 'Engaging and Disengaging', line: 5130, text: 'who is engaged in melee, and how to break away' },
  { label: 'Attacking and Defending', line: 5225, text: 'charging on foot, evasion, helpless characters, lasting wounds' },
  { label: 'Non-Lethal Combat', line: 5640, text: 'bruises in place of Fatigue, and maneuvers such as disarming and tripping' },
  { label: 'Advanced Group Combat', line: 5731, text: 'faster group training and the leader’s actions' },
];
export function RoundRules() {
  return (
    <details className="small">
      <summary>Lords of Men’s optional rules for the round</summary>
      <p className="muted" style={{ margin: '4px 0' }}>
        These change how a round is played more than any total, so the toolkit does not apply them. The troupe chooses them once and plays them at the table.
      </p>
      <ul style={{ margin: 0 }}>
        {ROUND_RULES.map((r) => (
          <li key={r.line}>
            <b>{r.label}</b>: {r.text}. <BookBadge book="LoM" line={r.line} />
          </li>
        ))}
      </ul>
    </details>
  );
}

const SURFACES = [
  { v: 'normal', label: 'ordinary ground' },
  { v: 'hard', label: 'hard ground (bonus doubled)' },
  { v: 'soft', label: 'soft ground, plowed earth (bonus halved)' },
] as const;

/**
 * The character's horse at the table: its hooves, its wounds and what they do to the rider, and the
 * rider's rolls with it (Lords of Men, line 5476 to 5553). Shown only for a character with a horse.
 */
export function MountCard({ ed, saga }: { ed: CharEditor; saga?: Saga }) {
  const { c, d, update } = ed;
  const [msg, setMsg] = useState<string[]>([]);
  const [gait, setGait] = useState<Gait>('trot');
  const [surface, setSurface] = useState<'normal' | 'hard' | 'soft'>('normal');
  const [effect, setEffect] = useState<{ text: string; rolls: string[] }>();
  const m = mountOf(c);
  if (!c || !d || !m) return null;
  const lom = bookOn(saga, 'LoM');
  const { horse, wounds } = m;
  const ride = rideOf(d);
  const pen = horseWoundPenalty(wounds);
  const ch = (k: string) => d.characteristics[k as 'Pre'].value;
  const riderPen = actionPenalties(d).total;
  const rolls = riderRolls({ pre: ch('Pre'), dex: ch('Dex'), qik: ch('Qik'), str: ch('Str'), ride, athletics: abilityTotal(d, 'athletics'), enc: d.encumbrance, pen: riderPen, wounds, gait });
  const push = (s: string) => setMsg((x) => [s, ...x].slice(0, 12));
  // the rider's roll: their own botch dice, a stress die, against the book's Ease Factor
  const riderRoll = (k: keyof typeof rolls) => {
    const { label, bonus, ease } = rolls[k];
    const r = stressDie(rollBotchDice(c, 1, 0));
    const total = bonus + r.value;
    const ok = !r.botches && total >= ease;
    // a panic: the reaction roll at once; if it fails, again as an action until it succeeds (LoM line 5508)
    let after = '';
    if (k === 'panicWound' || k === 'panic') {
      setPanic(ok ? undefined : 'yes');
      after = ok ? ' The horse is under control.' : ' The horse is still panicked.';
    }
    push(`${label}: ${signed(bonus)} + ${describeStress(r)} = ${r.botches ? 'BOTCH' : total} against ${ease}: ${r.botches ? 'a botch' : ok ? 'success' : 'failure'}.${after}`);
  };
  // the horse's own roll: one botch die, as any stress roll (DE)
  const horseRoll = (label: string, bonus: number) => {
    const r = horseStressRoll();
    push(`${m.label}’s ${label}: ${signed(bonus)} + ${describeStress(r)} = ${r.botches ? 'BOTCH' : bonus + r.value}.`);
  };
  const setWounds = (w: HorseWounds | undefined) => update((x) => void (x.equipment.mount && (x.equipment.mount.wounds = w)));
  const setPanic = (p: 'wound' | 'yes' | undefined) => update((x) => void (x.equipment.mount && (p ? (x.equipment.mount.panic = p) : delete x.equipment.mount.panic)));
  const wound = (level: WoundLevel) => {
    const after = addHorseWound(wounds, level);
    setWounds(after);
    const a = `${m.label} takes ${level === 'incapacitating' ? 'an Incapacitating' : `a ${level[0].toUpperCase()}${level.slice(1)}`} Wound.`;
    // what a wound does to the rider is Lords of Men's (line 5494); the core rules give a horse wounds as any creature's
    if (!lom) return push(a);
    const e = horseWoundEffect(level, after);
    if (e.panics) setPanic('wound');
    else if (after.down) setPanic(undefined);
    setEffect(e);
    push(`${a} ${e.text}`);
  };
  const giveRider = (w: WoundLevel, text: string) => {
    if (w !== 'none') update((x) => (w === 'dead' ? void (x.wounds.dead = true) : void (x.wounds[w] += 1)));
    push(`${c.name}: ${text}${w !== 'none' ? ` Recorded on ${c.name}’s sheet.` : ''}`);
  };
  const fall = fallFromHorse(horse.size, gait, surface);
  const pin = pinned(horse.size);
  const trained = horseTrained(horse, ride);
  const woundsText = wounds.down ? (wounds.down === 'dead' ? 'dead' : 'Incapacitated') : [wounds.light && `${wounds.light} Light`, wounds.medium && `${wounds.medium} Medium`, wounds.heavy && `${wounds.heavy} Heavy`].filter(Boolean).join(', ') || 'unhurt';
  const rollBtn = (k: keyof typeof rolls) => (
    <button key={k} className="small" onClick={() => riderRoll(k)}>
      {rolls[k].label}: {signed(rolls[k].bonus)} vs {rolls[k].ease}
    </button>
  );
  return (
    <Card title={`${m.label}, ${c.name ? `${c.name}’s` : 'their'} horse`} tour="mount" fold="mount" summary={`${horseShort(horse)}, Size ${signed(horse.size)}, Soak ${signed(horse.soak)}; ${woundsText}${pen ? ` (${pen})` : ''}`}>
      <p className="small" style={{ marginTop: 0 }}>
        Size {signed(horse.size)}, Soak {signed(horse.soak)}
        {horse.soakWorkedOut ? ' (its Stamina: the book prints none)' : ''}, Str {signed(horse.characteristics.Str)}, Dex {signed(horse.characteristics.Dex)}, Qik {signed(horse.characteristics.Qik)}, Pre {signed(horse.characteristics.Pre)}.{' '}
        {horse.confidence ? `Confidence ${horse.confidence[0]} (${horse.confidence[1]}). ` : ''}
        {horse.virtues}. <BookBadge book={horse.book} line={horse.line} />
      </p>
      <p className="small">
        {lom
          ? trained
            ? 'Trained for battle: it acts on its rider’s turn, either moving or attacking, and a charge is its action.'
            : horse.trained === 'ride3'
              ? `A palfrey answers in battle only to a rider with Ride 3 or more; ${c.name} has Ride ${ride}. It panics when engaged in melee.`
              : 'Not trained for battle: its rider gets no mounted bonus, and it panics when engaged in melee.'
          : 'The core rules give its rider Ride, at most +3, to Attack and Defense.'}{' '}
        {lom ? <BookBadge book="LoM" line={5406} /> : <BookBadge book="DE" line={16929} />}
      </p>
      {horse.hooves && (
        <div className="row">
          <span className="small">Hooves{pen ? ` (wounds ${pen})` : ''}:</span>
          <button className="small" onClick={() => horseRoll('Initiative', horse.hooves!.init + pen)}>Initiative {signed(horse.hooves.init + pen)}</button>
          <button className="small" onClick={() => horseRoll('Attack', horse.hooves!.atk + pen)}>Attack {signed(horse.hooves.atk + pen)}</button>
          <button className="small" onClick={() => horseRoll('Defense', horse.hooves!.dfn + pen)}>Defense {signed(horse.hooves.dfn + pen)}</button>
          <span className="small">Damage {signed(horse.hooves.dam)}</span>
        </div>
      )}
      <div className="row small" style={{ marginTop: 6 }}>
        <span>
          Wounds: <b>{woundsText}</b>
          {pen ? `, ${pen}` : ''}.
        </span>
        <label className="inline">
          Wound it:
          <select value="" onChange={(e) => e.target.value && wound(e.target.value as WoundLevel)} aria-label="Wound the horse">
            <option value="">choose…</option>
            <option value="light">Light</option>
            <option value="medium">Medium</option>
            <option value="heavy">Heavy</option>
            <option value="incapacitating">Incapacitating</option>
            <option value="dead">Fatal</option>
          </select>
        </label>
        {(pen !== 0 || wounds.down) && (
          <button className="small ghost" onClick={() => (setWounds(undefined), setPanic(undefined), setEffect(undefined), push(`${m.label}’s wounds are healed.`))}>
            Healed
          </button>
        )}
      </div>
      {effect && (
        <div className="row small" style={{ marginTop: 4 }}>
          <span style={{ flex: 1 }}>{effect.text}</span>
          {effect.rolls.filter((k) => k !== 'panicWound').map((k) => rollBtn(k as keyof typeof rolls))}
        </div>
      )}
      {lom && !wounds.down && (
        <div className="row small" style={{ marginTop: 4 }}>
          {m.panic ? (
            <>
              <p className="small" style={{ margin: 0, flexBasis: '100%' }}>
                <b>Panicked.</b> {c.name || 'The rider'} can’t attack, except to finish a charge; they may try to control it, leap from the saddle or fall off. <BookBadge book="LoM" line={5502} />
              </p>
              {rollBtn(m.panic === 'wound' ? 'panicWound' : 'panic')}
              <button className="small ghost" onClick={() => (setPanic(undefined), push(`${m.label} is under control.`))}>
                Under control
              </button>
            </>
          ) : (
            <button className="small ghost" title="Magic on the battlefield or a fell being of supernatural power, at the storyguide’s discretion" onClick={() => (setPanic('yes'), push(`${m.label} panics.`))}>
              It panics
            </button>
          )}
        </div>
      )}
      {d.hasGift && !d.virtues.some((v) => v.cv.defId === 'gentle-gift') && (
        <p className="small warn-text">
          {c.name || 'They'} {c.name ? 'has' : 'have'} The Gift: without magical aid, a horse tries to throw them off as quickly as possible. <BookBadge book="DE" line={8852} />
        </p>
      )}
      {lom && <details className="small" style={{ marginTop: 6 }}>
        <summary>The rider’s rolls with the horse, and falls</summary>
        <div className="stack" style={{ gap: 6, marginTop: 4 }}>
          <div className="row">
            <label className="inline">
              Gait:
              <select value={gait} onChange={(e) => setGait(e.target.value as Gait)}>
                {GAITS.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="inline">
              Landing on:
              <select value={surface} onChange={(e) => setSurface(e.target.value as typeof surface)}>
                {SURFACES.map((s) => (
                  <option key={s.v} value={s.v}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
            <BookBadge book="LoM" line={5437} />
          </div>
          <div className="row">
            {rollBtn('keepSaddle')}
            {rollBtn('leap')}
            {gait !== 'still' && rollBtn('extended')}
          </div>
          <div className="row">
            <button
              className="small"
              onClick={() => {
                const r = perilDamage(fall, d.soak, (x) => woundFromDamage(d, x));
                giveRider(r.wound, `falls from the saddle and lands prone. ${r.text}`);
              }}
            >
              Fall from the saddle: {signed(fall)} + stress die
            </button>
          </div>
          <span className="muted">The horse falls (Incapacitated, killed or knocked down): leap clear, or else fall, then roll clear; failing that, it lands on the rider. <BookBadge book="LoM" line={5549} /></span>
          <div className="row">
            {rollBtn('clear')}
            <button
              className="small"
              onClick={() => {
                const r = perilDamage(pin.damage, d.soak, (x) => woundFromDamage(d, x));
                giveRider(r.wound, `is pinned under the horse. ${r.text} Pulling them out takes a Strength roll against ${pin.pullEase}.`);
              }}
            >
              Pinned under it: {signed(pin.damage)} + stress die
            </button>
          </div>
        </div>
      </details>}
      {msg.length > 0 && (
        <div className="stack small" style={{ gap: 2, marginTop: 6 }} aria-live="polite">
          {msg.map((x, i) => (
            <div key={i} className={`list-row ${i ? 'muted' : ''}`}>
              {x}
            </div>
          ))}
        </div>
      )}
      <p className="small muted">A horse heals as a character does; the troupe tracks its Fatigue (a charge or a gallop spends it). Horses age from 14, each season. <BookBadge book="LoM" line={2481} /></p>
    </Card>
  );
}

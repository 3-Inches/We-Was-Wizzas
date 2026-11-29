import { useMemo, useState, type ReactNode } from 'react';
import { gainWarping, nowOf } from '../../../engine/warping';
import { auraAtTime, type AuraTime } from '../../../engine/aura';
import { ARTS, ART_NAMES, FORMS, TECHNIQUES, type Art, type Form, type GameData, type Technique } from '../../../data';
import { BOTCH_SUGGESTIONS, SYMPATHIES, bestHolyRite, castingFatigue, castingOutcome, castingRules, castingScore, certamenFatigue, certamenTotals, conditionalBonuses, labTotal, lifeLinkedFatigue, castingBotchDice, magicResistance, ritualVis, visWithWaste, penetrationBonus, penetrationTotal, spontaneousTotal, type AuraState, type PenetrationOptions, type Realm, wordsGesturesModifier, type Gestures, type Voice } from '../../../engine/magic';
import { describeStress, stressDie, simpleDie } from '../../../engine/dice';
import { MASTERY_ABILITIES } from '../../../engine/spellDesign';
import { holyMethodsOf, holyPowersOf } from '../../../engine/holy';
import { castingToolText } from '../../../engine/projects';
import type { ActiveEffect, CharSpell } from '../../../engine/types';
import { applyEffect, powerfulEffectWarping } from '../../../engine/effects';
import type { CertamenArt } from '../../../engine/magic';
import { Card, Field, Stepper, Total, HowItWorks, signed } from '../../kit';
import type { CharEditor } from '../useChar';
import { masteryScore } from '../steps/SpellsStep';
import { labContextOf } from '../../../engine/lab';
import { Hint } from '../../Hint';
import { useStore } from '../../../store/store';
import { RollAtTable, fightsCertamen, groupPeople, useAtTable, PeopleOptions } from '../../play';
import { useSagaCharacters, useSagaCovenants } from '../../../store/hooks';
import { AfterRoll } from '../../AfterRoll';
import { MythicToggle, mythicBonus } from '../../MythicToggle';
import { deriveCharacter } from '../../../engine/character/derive';
import { learnsArts } from '../../../engine/firstChoice';

const REALMS: Realm[] = ['Magic', 'Faerie', 'Divine', 'Infernal', 'None'];

/** A casting just rolled, for what may be done after it. */
interface LastCast {
  id: number;
  name: string;
  /** the Casting Total as it fell (for a botch, what a plain zero would have made) */
  total: number;
  faces?: number[];
  /** the Fatigue the casting cost, and what another total would cost (a Formulaic spell or a Ritual) */
  fatigue?: { levels: number; longTerm: boolean };
  fatigueFor?: (total: number) => number;
  judge: (total: number) => string;
  /** a Formulaic spell or Ritual that was cast: what it can leave on whoever it works on */
  spell?: { name: string; level: number; duration: string; ritual: boolean; penetration: number; form: Form };
}

/**
 * A magus's magic. On the sheet it keeps the score: the Arts, Casting Scores and Lab Totals under the
 * circumstances chosen, the spells known. At the Game Table (Dice › Spellcasting) the spells are
 * cast, spontaneous magic worked and certamen fought, Fatigue, Warping and vis put on the sheet.
 */
export default function MagicTab({ ed }: { ed: CharEditor }) {
  const { c, d, data, update, ctx } = ed;
  const atTable = useAtTable();
  const [auraSet, setAura] = useState<AuraState>(ctx.aura);
  // the Dominion and Infernal auras change with the hour and the day (DE; RoP: The Divine, The Infernal)
  const [when, setWhen] = useState<AuraTime>('day');
  const aura = auraAtTime(auraSet, when);
  const [useLab, setUseLab] = useState(true);
  const [pen, setPen] = useState<PenetrationOptions>({ arcaneConnection: 'none', sympathetic: 0 });
  // words and gestures, each with its modifier (DE); a Bjornaer in heartbeast form has neither
  const [voice, setVoice] = useState<Voice>('firm');
  const [gestures, setGestures] = useState<Gestures>('bold');
  // holy magic calls its spells by prayer, not Hermetic words and gestures: a prayer (Presence + Theology
  // 15+) or a Method's activation serves as both; without either, it is cast with neither (RoP: The Divine)
  const holyMagus = !!d && d.theoryAbility === 'holy-magic';
  const [holyCall, setHolyCall] = useState<'prayer' | 'method' | 'none'>('prayer');
  const [prayed, setPrayed] = useState<boolean | null>(null);
  const [holyMethod, setHolyMethod] = useState('');
  const [holyPower, setHolyPower] = useState('');
  // a holy magus's Ritual: long-term Fatigue levels in place of vis, three pawns each (+1 hour of prayer)
  const [fatigueVis, setFatigueVis] = useState(0);
  const wg = d ? (holyMagus ? wordsGesturesModifier(d, 'none', 'none') : wordsGesturesModifier(d, voice, gestures)) : { value: 0, notes: [] };
  const holyCalled = holyMagus && (holyCall === 'method' || (holyCall === 'prayer' && prayed === true));
  const words = holyCalled ? 0 : wg.value;
  // the talisman attunement that matches what is being cast (DE: only when touching it, and only the highest that applies)
  const [attunement, setAttunement] = useState(-1);
  const talisman = attunement >= 0;
  const [tech, setTech] = useState<Technique>('Cr');
  const [form, setForm] = useState<Form>('Co');
  const [log, setLog] = useState<string[]>([]);
  // what the last press made, shown beside its buttons (a phone would not see a log at the bottom)
  const [recent, setRecent] = useState<{ from: string; lines: string[] }>();
  // what applies right now: one click instead of doing the arithmetic by hand
  const [focusNow, setFocusNow] = useState(false);
  const [conds, setConds] = useState<string[]>([]);
  const [lifeBoost, setLifeBoost] = useState(0);
  const [other, setOther] = useState(0);
  const [daysAway, setDaysAway] = useState(0);
  // raw vis spent to raise a Casting Score: +2 a pawn, a botch die each (DE, Vis Boost to Casting Score)
  const [visBoost, setVisBoost] = useState(0);
  // the vis cast with is Infernal-tainted: twice the botch dice it brings (DE, Tainted Vis)
  const [infernalVis, setInfernalVis] = useState(false);
  const [similar, setSimilar] = useState('');
  // spontaneous casting: ceremonial casting, and the level declared for Life-Linked or Chaotic Magic
  const [ceremonial, setCeremonial] = useState(false);
  const [declared, setDeclared] = useState(10);
  const [lifeLinkedOn, setLifeLinkedOn] = useState(false);
  // Mythic Stamina: its specialty applies to this casting (+1, one botch die fewer)
  const [mythic, setMythic] = useState<string[]>([]);
  // fast-casting (ArM5): spontaneous magic, or a spell mastered with Fast Casting, at −10, cast when the Speed roll beats the threat's Initiative
  const [fast, setFast] = useState(false);
  // a Verditius's casting tools are to hand
  const [tools, setTools] = useState(true);
  // Flexible Formulaic Magic: one of Range, Duration, Target or size moved a step, the spell a magnitude higher or lower
  const [flex, setFlex] = useState(0);
  // the last casting's roll: Confidence, Faith and All According to Plan after it (a botch's Warping taken back)
  const [lastCast, setLastCast] = useState<LastCast | null>(null);

  const talismanItem = c?.items.find((i) => i.uid === c.talismanUid);
  const talismanBonus = talismanItem?.attunements[attunement]?.bonus ?? 0;

  const grid = useMemo(() => {
    if (!d) return null;
    const lab = useLab && ctx.lab ? labContextOf(ctx.lab) : undefined;
    const cs: Record<string, number> = {};
    const lt: Record<string, number> = {};
    for (const t of TECHNIQUES)
      for (const f of FORMS) {
        cs[t + f] = castingScore(d, { technique: t, form: f }, { kind: 'formulaic', aura, wordsGestures: words, inFocus: focusNow, circumstance: conds, other }).total;
        lt[t + f] = labTotal(d, { technique: t, form: f }, { activity: 'spells', aura, lab, inFocus: focusNow, circumstance: conds, other, daysAway }).total;
      }
    return { cs, lt };
  }, [d, aura, useLab, ctx.lab, words, focusNow, conds, other, daysAway]);

  if (!c || !d || !grid) return null;
  const labCtx = useLab && ctx.lab ? labContextOf(ctx.lab) : undefined;
  const pb = penetrationBonus(d, pen);
  const similarSp = c.spells.find((x) => x.uid === similar);
  const rules = castingRules(d);
  // ceremonial casting needs experience in Artes Liberales or Philosophiae (DE, Ceremonial Casting); a holy magus a Method and a Power instead
  const holyRite = holyMagus ? bestHolyRite(d, holyMethod || undefined, holyPower || undefined) : undefined;
  const canCeremonial = holyMagus ? !!holyRite : d.abilities.some((a) => (a.abilityId === 'artes-liberales' || a.abilityId === 'philosophiae') && a.effectiveXp > 0);
  const cer = rules.ceremonialSpontaneous || (ceremonial && canCeremonial);
  const mythSta = mythicBonus(d, mythic, 'Sta');
  const mythPart = [...(mythSta ? [{ label: 'Mythic Stamina', value: 1 }] : []), ...(fast ? [{ label: 'Fast-cast', value: -10 }] : [])];
  const fastCaster = d.effects.filter((e) => e.type === 'spellInitiative').reduce((t, e) => t + ('amount' in e ? Number(e.amount) || 0 : 0), 0);
  const speed = d.characteristics.Qik.value + (d.abilities.filter((a) => a.abilityId === 'finesse').sort((a, b) => b.total - a.total)[0]?.total ?? 0) + fastCaster;
  const rollSpeed = () => {
    const r = stressDie(1);
    push(`Fast-casting Speed: Quickness + Finesse${fastCaster ? ` + Fast Caster ${fastCaster}` : ''} = ${speed} + die ${describeStress(r)} = ${r.botches ? 'BOTCH' : speed + r.value} (it must beat the Initiative of what it answers).`);
  };
  const spontOpts = {
    kind: 'spontaneous' as const, aura, wordsGestures: words, talismanBonus: talisman ? talismanBonus : 0, inFocus: focusNow, circumstance: conds, other, ceremonial: cer, extra: mythPart, holyRite,
    similarSpell: similarSp ? { name: similarSp.spell.name, magnitude: Math.ceil((similarSp.spell.level ?? 0) / 5) } : undefined,
  };
  const spont = castingScore(d, { technique: tech, form }, spontOpts);
  const spontExerted = rules.diedne ? castingScore(d, { technique: tech, form }, { ...spontOpts, diedneExerted: true }) : spont;
  const hasLifeBoost = d.virtues.some((v) => v.cv.defId === 'life-boost');
  const hasImprovisation = d.virtues.some((v) => v.cv.defId === 'spell-improvisation');
  const conditional = conditionalBonuses(d);
  const spellFocus = (sp: CharSpell) => sp.inFocus ?? !!sp.notes?.includes('[focus]');
  // a Potent spell: its Casting Items' Potency on the Casting Score, held as it is cast (DE, Potent Magic)
  const potencyPart = (sp: CharSpell) => [
    ...(sp.potency?.score ? [{ label: `Potency (holding ${sp.potency.items || 'its Casting Items'})`, value: sp.potency.score }] : []),
    // an enchanted casting tool's bonus to the casting roll (DE, Enchant Casting Tools)
    ...(sp.castingTool?.bonus ? [{ label: 'Enchanted casting tool', value: sp.castingTool.bonus }] : []),
  ];
  // a Verditius casts Formulaic and Ritual spells only with the casting tools to hand (DE, Verditius)
  const needsTools = d.virtues.some((v) => v.cv.defId === 'verditius-magic');
  const potentMagic = d.virtues.some((v) => v.cv.defId === 'potent-magic');
  const mtScore = d.abilities.find((a) => a.abilityId === 'magic-theory')?.total ?? 0;
  const golden = d.char.familiar?.golden ?? 0;
  const push = (s: string) => {
    setLog((l) => [s, ...l].slice(0, 30));
    setRecent((r) => (r ? { ...r, lines: [...r.lines, s] } : r));
  };
  const begin = (from: string) => setRecent({ from, lines: [] });
  const Recent = ({ from }: { from: string }) =>
    atTable && recent?.from === from && recent.lines.length ? (
      <div className="dice-result-lines small" aria-live="polite">
        {recent.lines.map((l, i) => (
          <div key={i}>{l}</div>
        ))}
      </div>
    ) : null;

  /** Confidence, Faith and All According to Plan after a casting roll; Fatigue a better total saves is given back */
  const castAfter = () => {
    if (!lastCast) return null;
    const cast = lastCast;
    return (
      <AfterRoll
        key={cast.id}
        c={c}
        d={d}
        total={cast.total}
        botchFaces={cast.faces}
        what="Casting total"
        magical
        judge={cast.judge}
        onChange={(x) => {
          push(`${cast.name}: ${x.text}`);
          if (!cast.fatigue || !cast.fatigueFor) return;
          const was = cast.fatigue.levels;
          const now = cast.fatigueFor(x.botch ? 0 : cast.total + x.bonus);
          if (now === was) return;
          const k = cast.fatigue.longTerm ? 'longTermFatigueLost' : 'fatigueLost';
          update((y) => void (y[k] = Math.max(0, Math.min(5, y[k] + now - was))));
          setLastCast({ ...cast, fatigue: { ...cast.fatigue, levels: now } });
          push(`${cast.name}: ${now < was ? `${was - now} Fatigue level${was - now > 1 ? 's' : ''} given back` : `${now - was} more Fatigue level${now - was > 1 ? 's' : ''} lost`}.`);
        }}
      />
    );
  };
  /** a magical botch: one Warping Point per zero; Twilight is checked on 2+ (1 with Twilight Prone) */
  const onBotch = (wp: number) => {
    if (!wp) return;
    // what follows (Twilight for a magus) goes on the Seasons page's Resolve list, so it is not forgotten once the casting log is gone
    let follows: string | undefined;
    update((x) => void (follows = gainWarping(x, d, { points: wp, why: 'from a botched casting', botch: true, ...nowOf(ed.saga) })));
    push(`Botch: ${wp} Warping Point${wp > 1 ? 's' : ''} added.${follows ? ` ${follows}${d.isMagus ? ` Or roll it now: Warping & Twilight, below (points already added)${d.twilightProne && wp < 2 ? '; Twilight Prone' : ''}.` : ''}` : ''}`);
    // the spell still goes off, beyond the caster's control: one of the book's suggestions to start from
    const s = BOTCH_SUGGESTIONS[Math.floor(Math.random() * BOTCH_SUGGESTIONS.length)];
    push(`What the botch might do (a suggestion from the core book; the storyguide decides${wp > 1 ? ', and more zeros make it worse' : ''}): ${s.name}. ${s.text}`);
  };
  /** Fatigue spent on a casting, after Vulnerable and Withstand Casting; Life Boost and Life-Linked levels are added as they are */
  const spendFatigue = (levels: number, longTerm: boolean) => {
    if (!levels) return '';
    const left = 5 - (c.fatigueLost + c.longTermFatigueLost + (c.hungerLost ?? 0));
    const over = Math.max(0, levels - left);
    update((x) => {
      if (longTerm) x.longTermFatigueLost = Math.min(5, x.longTermFatigueLost + levels);
      else x.fatigueLost = Math.min(5, x.fatigueLost + levels);
    });
    return over ? ` ${over} level${over > 1 ? 's' : ''} beyond your Fatigue: ${longTerm ? 'they become wounds' : 'unconscious an hour for each'}.` : '';
  };
  const fatigueNote = rules.vulnerable || rules.withstand ? ` (${[rules.vulnerable && `Vulnerable Casting +${rules.vulnerable}`, rules.withstand && `Withstand Casting −${rules.withstand}`].filter(Boolean).join(', ')})` : '';

  /** raw vis to boost a casting: no more than the Technique and Form scores together, less any Ritual vis; Rigid Magic forbids it; Waster of Vis loses a quarter */
  const visBoostFor = (te: Technique, fo: Form, ritualPawns: number) => {
    if (!visBoost) return { pawns: 0, used: 0, text: '' };
    if (rules.rigid) return { pawns: 0, used: 0, text: ' Rigid Magic: no vis when casting.' };
    const limit = Math.max(0, d.arts[te].score + d.arts[fo].score - ritualPawns);
    const pawns = Math.min(visBoost, limit);
    const w = visWithWaste(pawns, rules.wasterOfVis);
    return {
      pawns, used: w.pawns,
      text: ` Raw vis: ${w.pawns} pawn${w.pawns === 1 ? '' : 's'} (+${2 * pawns})${pawns < visBoost ? `, held to ${limit} by your ${te} and ${fo} scores` : ''}${w.wasted ? `, ${w.wasted} wasted (Waster of Vis)` : ''}; no more than your score in each Art may be of its kind.`,
    };
  };

  const castSpell = (sp: CharSpell, stress: boolean) => {
    begin('spells');
    const ms = masteryScore(sp, d);
    // Unstructured Caster: every Formulaic spell is cast as a Ritual, vis and all
    const ritual = !!sp.spell.ritual || rules.unstructured;
    if (ritual && rules.rigid) {
      push(`${sp.spell.name}: Rigid Magic: you cannot use vis when casting, so you cannot cast Ritual spells.`);
      return;
    }
    if (needsTools && !tools) {
      push(`${sp.spell.name}: a Verditius needs the casting tools to cast a Formulaic or Ritual spell.`);
      return;
    }
    if (fast && (ritual || !(sp.masteryAbilities.includes('Fast Casting') || sp.castingTool?.fast))) {
      push(`${sp.spell.name}: ${ritual ? 'a Ritual cannot be fast-cast' : 'only a spell mastered with Fast Casting can be fast-cast (spontaneous magic always can)'}.`);
      return;
    }
    const flexible = d.virtues.some((v) => v.cv.defId === 'flexible-formulaic-magic') ? flex : 0;
    const level = Math.max(1, (sp.spell.level ?? 0) + 5 * flexible);
    // a Ritual's vis: a botch die per pawn, including the pawns that make the Ritual possible (DE, Vis Botch Dice)
    const vis0 = ritual ? ritualVis(level, rules) : { pawns: 0, wasted: 0 };
    // holy magic: long-term Fatigue stands for up to three pawns a level, not recovered while the spell lasts
    const fatigueLevels = ritual && holyMagus ? Math.min(fatigueVis, Math.ceil(vis0.pawns / 3)) : 0;
    const vis = { pawns: Math.max(0, vis0.pawns - 3 * fatigueLevels), wasted: vis0.wasted };
    const visB = visBoostFor(sp.spell.technique, sp.spell.form, vis.pawns);
    const res = castingScore(d, { technique: sp.spell.technique, form: sp.spell.form, requisites: sp.spell.requisites }, {
      kind: ritual ? 'ritual' : 'formulaic', aura, inFocus: spellFocus(sp), wordsGestures: words, circumstance: conds, other, lifeBoost, holyRite,
      talismanBonus: talisman ? talismanBonus : 0, extra: [...(ms ? [{ label: 'Mastery', value: ms }] : []), ...mythPart, ...potencyPart(sp)], visPawns: visB.pawns,
    });
    // the vis's dice (twice for Infernal vis), the cord, Mastery, Mythic Stamina and Unpredictable Magic: castingBotchDice
    const botchDice = castingBotchDice({ extra: res.botchDice ?? 0, visPawns: vis.pawns + visB.used, infernalVis, golden, mastery: ms, mythic: mythSta, unpredictable: rules.unpredictable });
    // a stress die for stress, for Rituals and mastered spells, and always with Unpredictable Magic; calm and
    // mastered means no botch dice, and a calm Ritual still risks a botch unless it is mastered
    const canBotch = stress || (ritual && ms === 0) || rules.unpredictable;
    let dieText: string;
    let die: number;
    let botched = false;
    let botchCount = 0;
    let lastBotchFaces: number[] = [];
    if (stress || ritual || ms > 0 || rules.unpredictable) {
      const r = stressDie(canBotch ? botchDice : 0, undefined, !canBotch);
      die = r.value;
      botched = r.botches > 0;
      botchCount = r.botches;
      lastBotchFaces = r.botchFaces;
      dieText = describeStress(r);
    } else {
      const r = simpleDie();
      die = r.value;
      dieText = String(die);
    }
    const raw = res.parts.reduce((s, p) => s + p.value, 0);
    let total = res.halved ? Math.ceil((raw + die) / 2) : res.total + die;
    if (botched) total = 0;
    const out = castingOutcome(ritual ? 'ritual' : 'formulaic', total, level);
    const penT = out.cast ? penetrationTotal(d, total, level, { ...pen, masteryScore: sp.masteryAbilities.includes('Penetration') ? ms : 0 }) : 0;
    const fatigueVisText = fatigueLevels ? ` ${fatigueLevels} long-term Fatigue level${fatigueLevels > 1 ? 's' : ''} in place of ${Math.min(vis0.pawns, 3 * fatigueLevels)} pawns of vis (holy magic: ${fatigueLevels} more hour${fatigueLevels > 1 ? 's' : ''} of prayer; not recovered while the spell lasts).` : '';
    const visText = ritual
      ? `${fatigueVisText} Vis: ${vis.pawns} pawn${vis.pawns === 1 ? '' : 's'}${rules.ritualVisMultiplier !== 1 ? ' (Mercurian Magic: half, rounded up)' : ''}${vis.wasted ? `, ${vis.wasted} of them wasted (Waster of Vis)` : ''}.${sp.spell.ritual ? '' : ' Unstructured Caster: cast as a Ritual.'}`
      : '';
    const fatigue = castingFatigue(out.fatigue, rules);
    // Life Boost: the Fatigue levels are spent whatever the result; past Unconscious they become damage
    const boost = hasLifeBoost ? lifeBoost : 0;
    const left = 5 - c.fatigueLost;
    const overBy = Math.max(0, boost - left);
    const boostText = boost ? ` Life Boost spends ${boost} Fatigue level${boost > 1 ? 's' : ''}${overBy ? `; ${overBy} beyond your Fatigue: Soak ${5 * overBy} + stress die without armor` : ''}.` : '';
    const fatigueText = fatigue !== out.fatigue ? ` Fatigue lost: ${fatigue}${fatigueNote}.` : '';
    push(`${sp.spell.name}${fast ? ' (fast-cast, −10)' : ''}${flexible ? ` (Flexible Formulaic Magic: a parameter a step ${flexible > 0 ? 'up' : 'down'}, level ${sp.spell.level} → ${level})` : ''}: ${res.total} + die ${dieText} = ${total} vs level ${level}. ${botched ? `BOTCH (${botchDice} botch dice). ` : ''}${out.text}${fatigueText}${out.cast ? ` Penetration ${penT}.` : ''}${visText}${visB.text}${boostText}`);
    onBotch(botched ? botchCount : 0);
    const kind = ritual ? ('ritual' as const) : ('formulaic' as const);
    const fell = res.halved ? Math.ceil(raw / 2) : res.total;
    const mPen = sp.masteryAbilities.includes('Penetration') ? ms : 0;
    setLastCast({
      id: Date.now(),
      name: sp.spell.name,
      total: botched ? fell : total,
      faces: botched ? lastBotchFaces : undefined,
      fatigue: { levels: fatigue, longTerm: out.longTerm },
      judge: (n) => {
        const o = castingOutcome(kind, n, level);
        return `${o.text}${o.cast ? ` Penetration ${penetrationTotal(d, n, level, { ...pen, masteryScore: mPen })}.` : ''}`;
      },
      fatigueFor: (n) => castingFatigue(castingOutcome(kind, n, level).fatigue, rules),
      spell: out.cast && !botched ? { name: sp.spell.name, level, duration: sp.spell.duration, ritual, penetration: penT, form: sp.spell.form } : undefined,
    });
    const over = spendFatigue(fatigue + (fatigueLevels && out.longTerm ? fatigueLevels : 0), out.longTerm);
    if (fatigueLevels && !out.longTerm) spendFatigue(fatigueLevels, true);
    if (boost) update((x) => void (x.fatigueLost = Math.min(5, x.fatigueLost + boost)));
    if (over) push(`${sp.spell.name}:${over}`);
  };

  /**
   * Spontaneous magic: calm (÷5, no roll), Diedne's calm option (÷2 on a stress die, no Fatigue), or
   * exerted (÷2 on a stress die, a Fatigue level). Weak Spontaneous Magic still checks for a botch under
   * stress, and Unpredictable Magic always does.
   */
  const castSpont = (mode: 'calm' | 'calm-stress' | 'diedne' | 'exerted') => {
    begin('spont');
    const name = `Spontaneous ${tech}${form}${cer ? ' (ceremonial)' : ''}${fast ? ' (fast-cast, −10)' : ''}`;
    const boost = visBoostFor(tech, form, 0);
    const score = (mode === 'exerted' ? spontExerted.total : spont.total) + 2 * boost.pawns;
    const dice = castingBotchDice({ extra: spont.botchDice ?? 0, visPawns: boost.used, infernalVis, golden, mythic: mythSta, unpredictable: rules.unpredictable });
    let total: number;
    let text: string;
    let botch = { n: 0, faces: [] as number[] };
    if (mode === 'calm' || mode === 'calm-stress') {
      total = Math.floor(spontaneousTotal(score, false));
      text = `${name} (non-fatiguing): ${score}/5 = ${total} (rounded down)`;
      if (mode === 'calm-stress' || rules.unpredictable) {
        const r = stressDie(dice);
        if (r.botches) {
          total = 0;
          botch = { n: r.botches, faces: r.botchFaces };
        }
        text += `; botch check ${describeStress(r)}${r.botches ? `: BOTCH (${dice} botch dice)` : ''}${rules.unpredictable ? ' (Unpredictable Magic)' : ''}`;
      }
      text += '.';
    } else {
      const r = stressDie(dice);
      total = r.botches ? 0 : Math.floor(spontaneousTotal(score, true, r.value));
      if (r.botches) botch = { n: r.botches, faces: r.botchFaces };
      text = `${name} (${mode === 'diedne' ? 'Diedne Magic, no Fatigue' : 'fatiguing'}): (${score} + ${describeStress(r)}) / 2 = ${total} (rounded down)${r.botches ? `: BOTCH (${dice} botch dice)` : ''}.`;
    }
    const target = rules.chaotic || (rules.lifeLinked && lifeLinkedOn) ? declared : null;
    if (target !== null && !botch.n) {
      text += ` Declared level ${target}.`;
      if (rules.chaotic && Math.abs(total - target) > 1) text += ' Chaotic Magic: more than one level off, so the storyguide decides what the spell does.';
    }
    let levels = mode === 'exerted' ? castingFatigue(1, rules) : 0;
    if (mode === 'exerted' && rules.lifeLinked && lifeLinkedOn && !botch.n) {
      const extra = lifeLinkedFatigue(total, declared);
      if (extra) {
        text += ` Life-Linked: ${extra} more Fatigue level${extra > 1 ? 's' : ''} to reach it.`;
        levels += extra;
      } else text += ' Life-Linked: the spell reaches it.';
    }
    if (levels) text += ` Lose ${levels} Fatigue level${levels > 1 ? 's' : ''}${fatigueNote}.`;
    text += boost.text;
    push(text);
    onBotch(botch.n);
    if (mode !== 'calm') {
      const fell = Math.floor(spontaneousTotal(score, mode !== 'calm-stress', 0));
      setLastCast({ id: Date.now(), name, total: botch.n ? fell : total, faces: botch.n ? botch.faces : undefined, judge: (n) => `reaches level ${n}${target !== null ? ` (declared ${target})` : ''}.` });
    } else setLastCast(null);
    const over = spendFatigue(levels, false);
    if (over) push(`${name}:${over}${rules.lifeLinked && lifeLinkedOn ? ' Life-Linked: the levels still needed count as Damage beyond your Soak (DE).' : ''}`);
  };

  return (
    <div className="stack">
      <Hint id="magic-circumstances">Set the aura and what applies right now first: every total on this tab follows them.</Hint>
      <RollAtTable sagaId={c.sagaId} who={c.id} where="magic" what="Spells are cast, spontaneous magic worked and certamen fought, with the Fatigue, Warping and vis they cost," />
      <Card title="Circumstances" className="accent" tour="magic-circumstances">
        <div className="row">
          <Field label="Aura">
            <div className="row tight">
              <select value={auraSet.realm} onChange={(e) => setAura({ ...auraSet, realm: e.target.value as Realm })}>
                {REALMS.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
              <Stepper value={auraSet.strength} min={0} max={10} width={40} onChange={(v) => setAura({ ...auraSet, strength: v })} />
              <label className="inline small">
                <input type="checkbox" checked={!!auraSet.regio} onChange={(e) => setAura({ ...auraSet, regio: e.target.checked })} /> regio
              </label>
              {(auraSet.realm === 'Divine' || auraSet.realm === 'Infernal') && (
                <select value={when} onChange={(e) => setWhen(e.target.value as AuraTime)} aria-label="When" title={aura.timeNote ?? 'The Dominion is one weaker at night and one stronger on Sundays and holy days; an Infernal aura is one stronger at night'}>
                  <option value="day">by day</option>
                  <option value="night">at night</option>
                  {auraSet.realm === 'Divine' && <option value="holy">a Sunday or holy day</option>}
                </select>
              )}
              {aura.timeNote && <span className="small muted">now {aura.strength}</span>}
              {(ctx.aura.aligned || auraSet.aligned) && auraSet.realm === 'Magic' && (
                <label className="inline small" title="An aura aligned with an Art counts double for magic that uses it (Realms of Power: Magic)">
                  <input type="checkbox" checked={!!auraSet.aligned} onChange={(e) => setAura({ ...auraSet, aligned: e.target.checked ? ctx.aura.aligned : undefined })} /> aligned with {ART_NAMES[(auraSet.aligned ?? ctx.aura.aligned)!]}
                </label>
              )}
            </div>
          </Field>
          {holyMagus ? (
            <Field label="Calling the spell (holy magic)" hint={`${words >= 0 ? '+' : ''}${words}${!holyCalled && wg.notes.length ? ` (${wg.notes.join(', ')})` : ''}: no Hermetic words or gestures`}>
              <div className="row tight" data-tour="holy-call">
                <select value={holyCall} onChange={(e) => { setHolyCall(e.target.value as typeof holyCall); setPrayed(null); }} aria-label="How the holy magus calls the spell">
                  <option value="prayer">a prayer in place of words and gestures</option>
                  <option value="method">a Method’s activation</option>
                  <option value="none">neither (no words, no gestures)</option>
                </select>
                {holyCall === 'prayer' && (
                  <button className="small" onClick={() => {
                    const th = Math.max(0, ...d!.abilities.filter((a) => /^theology/.test(a.abilityId)).map((a) => a.total));
                    const r = simpleDie();
                    const t = r.value + d!.characteristics.Pre.value + th;
                    setPrayed(t >= 15);
                    push(`Prayer for the spell: Presence ${d!.characteristics.Pre.value} + Theology ${th} + die ${r.value} = ${t} vs 15: ${t >= 15 ? 'it serves as words and gestures.' : `it does not; the spell is cast with neither (${wg.value}).`}`);
                  }}>
                    Pray (Presence + Theology 15+)
                  </button>
                )}
                {holyCall === 'prayer' && prayed !== null && <span className={`small ${prayed ? 'ok' : 'warn'}`}>{prayed ? 'prayed' : 'the prayer failed'}</span>}
                {holyCall === 'method' && <span className="small muted">perform the Method’s activity (Invocation: a written prayer and a Confidence Point)</span>}
              </div>
            </Field>
          ) : (
            <Field label="Words & gestures" hint={`${words >= 0 ? '+' : ''}${words}${wg.notes.length ? ` (${wg.notes.join(', ')})` : ''}`}>
              <div className="row" style={{ gap: 4 }}>
                <select value={voice} onChange={(e) => setVoice(e.target.value as Voice)} aria-label="Voice">
                  <option value="loud">loud voice (+1)</option>
                  <option value="firm">firm voice (0)</option>
                  <option value="quiet">quiet voice (−5)</option>
                  <option value="none">no words (−10)</option>
                </select>
                <select value={gestures} onChange={(e) => setGestures(e.target.value as Gestures)} aria-label="Gestures">
                  <option value="exaggerated">exaggerated gestures (+1)</option>
                  <option value="bold">bold gestures (0)</option>
                  <option value="subtle">subtle gestures (−2)</option>
                  <option value="none">no gestures (−5)</option>
                </select>
                {c?.house === 'bjornaer' && (
                  <button className="small ghost" title="A Bjornaer in heartbeast form cannot speak or gesture (DE, The Heartbeast)" onClick={() => { setVoice('none'); setGestures('none'); }}>
                    heartbeast form
                  </button>
                )}
              </div>
            </Field>
          )}
          {holyMagus && (
            <Field label="Rituals and ceremonial casting" hint={holyRite ? `+${holyRite.method + holyRite.power} (${holyRite.methodName} ${holyRite.method} + ${holyRite.powerName} ${holyRite.power}) in place of Artes Liberales and Philosophiae` : 'a Method and a Power are added: this magus has none'}>
              <div className="row tight" data-tour="holy-rite">
                <select value={holyMethod} onChange={(e) => setHolyMethod(e.target.value)} aria-label="Method">
                  <option value="">best Method</option>
                  {holyMethodsOf(d).map((m) => (
                    <option key={m.id} value={m.id}>{m.name} {m.score}</option>
                  ))}
                </select>
                <select value={holyPower} onChange={(e) => setHolyPower(e.target.value)} aria-label="Power">
                  <option value="">best Power</option>
                  {holyPowersOf(d).map((p) => (
                    <option key={p.id} value={p.id}>{p.name} {p.score}</option>
                  ))}
                </select>
                <label className="inline small" title="Each long-term Fatigue level stands for up to three pawns of a Ritual's vis, and adds an hour of prayer; it is not recovered while the spell lasts (RoP: The Divine, Holy Magic)">
                  Fatigue for Ritual vis <Stepper value={fatigueVis} min={0} max={5} width={34} onChange={setFatigueVis} />
                </label>
              </div>
            </Field>
          )}
          {talismanItem && talismanItem.attunements.length > 0 && (
            <Field label="Talisman attunement" hint="Touching the talisman, for a spell the attunement fits">
              <select value={attunement} onChange={(e) => setAttunement(Number(e.target.value))}>
                <option value={-1}>none applies</option>
                {talismanItem.attunements
                  .map((a, i) => ({ a, i }))
                  .sort((x, y) => y.a.bonus - x.a.bonus)
                  .map(({ a, i }) => (
                    <option key={i} value={i}>
                      +{a.bonus} {a.label}
                    </option>
                  ))}
              </select>
            </Field>
          )}
          {ctx.lab && (
            <label className="inline small">
              <input type="checkbox" checked={useLab} onChange={(e) => setUseLab(e.target.checked)} /> Lab Totals in {ctx.lab.lab.name}
            </label>
          )}
        </div>
        <MythicToggle d={d} chars={['Sta']} on={mythic} onChange={setMythic} />
        <h4>What applies right now</h4>
        <div className="row">
          {d.magicalFocus !== 'none' && (
            <label className="inline small" title="Adds the lower of the Technique and Form again. Each spell has its own Focus box below.">
              <input type="checkbox" checked={focusNow} onChange={(e) => setFocusNow(e.target.checked)} /> Inside my Magical Focus ({d.focusText ?? d.magicalFocus}) for the grid,
              Lab Totals and spontaneous magic
            </label>
          )}
          {conditional.map((b) => (
            <label key={b.uid} className="inline small">
              <input type="checkbox" checked={conds.includes(b.uid)} onChange={(e) => setConds(e.target.checked ? [...conds, b.uid] : conds.filter((x) => x !== b.uid))} /> {b.label}
              {b.casting ? ` (casting ${b.casting > 0 ? '+' : ''}${b.casting})` : ''}
              {b.lab ? ` (Lab ${b.lab > 0 ? '+' : ''}${b.lab})` : ''}
            </label>
          ))}
          {hasLifeBoost && (
            <Field label="Life Boost: Fatigue levels to spend" hint="+5 each on Formulaic and Ritual Casting Totals; spent when you cast">
              <Stepper value={lifeBoost} min={0} max={10} width={36} onChange={setLifeBoost} />
            </Field>
          )}
          {atTable && d.virtues.some((v) => v.cv.defId === 'flexible-formulaic-magic') && (
            <Field label="Flexible Formulaic Magic" hint="Range, Duration, Target or size moved one step: cast against the new level">
              <select value={flex} onChange={(e) => setFlex(Number(e.target.value))} data-tour="flexible-formulaic">
                <option value={0}>as the spell is</option>
                <option value={1}>a step up (+5 levels)</option>
                <option value={-1}>a step down (−5 levels)</option>
              </select>
            </Field>
          )}
          {atTable && needsTools && (
            <label className="inline small" data-tour="casting-tools" title="Verditius magi need their casting tools for Formulaic and Ritual spells; Spontaneous spells do not (unless a Flaw says so)">
              <input type="checkbox" checked={tools} onChange={(e) => setTools(e.target.checked)} /> The casting tools are to hand
            </label>
          )}
          {atTable && (
            <div className="row tight small" data-tour="fast-cast">
              <label className="inline" title="ArM5, Fast Casting: answering something as it happens. Spontaneous magic, or a Formulaic spell mastered with Fast Casting; never a Ritual.">
                <input type="checkbox" checked={fast} onChange={(e) => setFast(e.target.checked)} /> Fast-cast (−10 to the Casting Total; spontaneous magic, or a spell mastered with Fast Casting)
              </label>
              {fast && (
                <button className="small ghost" onClick={rollSpeed}>
                  Roll the Speed ({signed(speed)})
                </button>
              )}
            </div>
          )}
          <Field label="Other modifier" hint="Anything temporary or obscure; applies to every total here">
            <Stepper value={other} min={-30} max={30} width={40} onChange={setOther} />
          </Field>
          <Field label="Raw vis to boost a casting" hint={rules.rigid ? 'Rigid Magic: none' : '+2 Casting Score a pawn, a botch die each; up to your Technique + Form'}>
            <Stepper value={visBoost} min={0} max={30} width={36} onChange={setVisBoost} />
          </Field>
          <label className="inline small" title="Vis gathered in an Infernal aura: twice as many botch dice as usual for the vis spent, a Ritual's and a boost's (DE, Tainted Vis)">
            <input type="checkbox" checked={infernalVis} onChange={(e) => setInfernalVis(e.target.checked)} data-tour="infernal-vis" /> The vis is Infernal-tainted
          </label>
          <Field label="Days away from the lab" hint={daysAway > 20 ? 'Past twenty: no lab work this season' : daysAway > 10 ? `Lab Totals ${10 + 2 * (daysAway - 10) > 30 ? -30 : -(10 + 2 * (daysAway - 10))}` : 'Up to ten cost nothing'}>
            <Stepper value={daysAway} min={0} max={30} width={36} onChange={setDaysAway} />
          </Field>
          <button className="small ghost" onClick={() => setAura(ctx.aura)}>
            Reset to covenant aura ({ctx.aura.realm} {ctx.aura.strength})
          </button>
        </div>
        <p className="small muted" style={{ marginBottom: 0 }}>
          Current penalties: wounds {d.currentWoundPenalty}, fatigue {d.currentFatiguePenalty}{d.currentDiseasePenalty ? `, disease ${d.currentDiseasePenalty}` : ''}, encumbrance {-d.encumbrance}. These are included in every total below.
        </p>
      </Card>

      {/* the Arts are a magus's (Hedge Magic, line 433); anyone else sees them only to take off experience put there by mistake */}
      {!atTable && (learnsArts(d) || ARTS.some((x) => d.arts[x].effectiveXp > 0)) && <Card title="Arts">
        <div className="table-wrap">
          <table className="compact">
            <thead>
              <tr>
                <th>Art</th>
                <th className="num">Score</th>
                <th className="num">xp</th>
                <th>Notes</th>
                <th>Adjust xp</th>
                <th>Magic Resistance</th>
              </tr>
            </thead>
            <tbody>
              {ARTS.map((a: Art) => {
                const ar = d.arts[a];
                const mr = FORMS.includes(a as Form) ? magicResistance(d, a as Form, { aura, includeAura: false }) : null;
                return (
                  <tr key={a}>
                    <td>
                      {ART_NAMES[a]} <span className="muted small">({a})</span>
                    </td>
                    <td className="num">
                      <b>{ar.score}</b>
                      {ar.puissant ? <span className="small good-text"> +{ar.puissant}</span> : null}
                      {ar.remainder ? <span className="small muted"> ({ar.remainder})</span> : null}
                    </td>
                    <td className="num">
                      <Total value={ar.effectiveXp} parts={Object.entries(ar.xp).map(([k, v]) => ({ label: k, value: v ?? 0 }))} />
                    </td>
                    <td>
                      {ar.affinity && <span className="badge info">Affinity</span>}
                      {ar.deficient !== 'none' && <span className="badge bad">Deficient</span>}
                      {ar.elementalBonus ? <span className="badge">Elemental +{ar.elementalBonus}</span> : null}
                    </td>
                    <td>
                      <Stepper
                        value={c.arts[a]?.adjust ?? 0}
                        width={46}
                        onChange={(v) => update((x) => { x.arts[a] = x.arts[a] ?? {}; if (v) x.arts[a].adjust = v; else delete x.arts[a].adjust; })}
                      />
                    </td>
                    <td>{mr && <Total value={mr.total} parts={mr.parts} notes={mr.notes} label={`Magic Resistance vs ${ART_NAMES[a]}`} />}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="small muted">Click any number to see how it was calculated. Magic Resistance = the highest of Parma Magica × 5 + Form, True Faith × 10, or a relic's Faith × 10; they do not add together (DE p.55, p.221, p.419).</p>
      </Card>}

      <Card title="Casting Scores and Lab Totals">
        <p className="small muted" style={{ marginTop: 0 }}>
          Top: Casting Score (Te + Fo + Sta + aura + modifiers; add a die for a Formulaic Casting Total). Bottom: Lab Total for inventing spells (Te + Fo + Int + {d.theoryAbility === "magic-theory" ? "Magic Theory" : data.abilityById.get(d.theoryAbility)?.name} + aura + lab).
        </p>
        <div className="table-wrap">
          <table className="compact grid-table">
            <thead>
              <tr>
                <th />
                {FORMS.map((f) => (
                  <th key={f} className="num" title={ART_NAMES[f]}>
                    {f}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {TECHNIQUES.map((t) => (
                <tr key={t}>
                  <th title={ART_NAMES[t]}>{t}</th>
                  {FORMS.map((f) => {
                    const r = castingScore(d, { technique: t, form: f }, { kind: 'formulaic', aura, wordsGestures: words, inFocus: focusNow, circumstance: conds, other });
                    const l = labTotal(d, { technique: t, form: f }, { activity: 'spells', aura, lab: labCtx, inFocus: focusNow, circumstance: conds, other, daysAway });
                    return (
                      <td key={f} className="num">
                        <div>
                          <Total value={grid.cs[t + f]} parts={r.parts} notes={r.notes} label={`Casting Score ${t}${f}`} />
                        </div>
                        <div className="small muted">
                          <Total value={grid.lt[t + f]} parts={l.parts} notes={l.notes} label={`Lab Total ${t}${f}`} />
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card title="Penetration" fold="magic-penetration" summary="Whether a spell gets through a target’s Magic Resistance, with Arcane Connections and sympathies.">
        <div className="row">
          <Field label="Arcane connection">
            <select value={pen.arcaneConnection} onChange={(e) => setPen({ ...pen, arcaneConnection: e.target.value as PenetrationOptions['arcaneConnection'] })}>
              <option value="none">none (×1)</option>
              <option value="hours">lasts hours/days (×2)</option>
              <option value="weeks">lasts weeks/months (×3)</option>
              <option value="years">lasts years (×4)</option>
              <option value="indefinite">indefinite (×5)</option>
            </select>
          </Field>
          <Field label="Other sympathetic connection (+multiplier)" hint="One the troupe allows beyond those listed; none should give more than +2">
            <Stepper value={pen.sympathetic ?? 0} min={0} max={10} width={40} onChange={(v) => setPen({ ...pen, sympathetic: v })} />
          </Field>
          <label className="inline small">
            <input type="checkbox" checked={!!pen.specialty} onChange={(e) => setPen({ ...pen, specialty: e.target.checked })} /> Penetration specialty applies
          </label>
          <label className="inline small" title="The spell is cast with no more effort than avoids Fatigue: its Penetration Total is 0 at most, so it will not affect anyone with Magic Resistance (magi in a tournament, or caught in a wide Target)">
            <input type="checkbox" checked={!!pen.forceless} onChange={(e) => setPen({ ...pen, forceless: e.target.checked })} data-tour="forceless" /> Forceless casting (Penetration 0)
          </label>
          <div className="stat">
            <span className="v">
              <Total value={pb.bonus} parts={pb.parts} label={`× ${pb.multiplier}`} />
            </span>
            <span className="l">Penetration bonus (×{pb.multiplier})</span>
          </div>
        </div>
        <div className="stack" style={{ gap: 2, marginTop: 6 }} data-tour="sympathies">
          <span className="small">Sympathetic connections that apply{pen.arcaneConnection === 'none' ? ' (they need an Arcane Connection first)' : ''}:</span>
          {SYMPATHIES.filter((x) => !x.faerieMagic || d.abilities.some((a) => a.abilityId === 'faerie-magic' && a.total > 0)).map((x) => (
            <label key={x.id} className="inline small" title={x.hint}>
              <input
                type="checkbox"
                disabled={pen.arcaneConnection === 'none'}
                checked={!!pen.sympathies?.includes(x.id)}
                onChange={(e) => setPen({ ...pen, sympathies: e.target.checked ? [...(pen.sympathies ?? []), x.id] : (pen.sympathies ?? []).filter((y) => y !== x.id) })}
              />{' '}
              {x.label} (+{x.bonus}){x.hint ? <span className="muted"> — {x.hint}</span> : null}
            </label>
          ))}
        </div>
        <p className="small muted" style={{ marginBottom: 0 }}>Penetration Total = Casting Total + Penetration bonus − spell level (DE p.215).{pen.forceless ? ' Cast forcelessly: no more than 0, so anyone with Magic Resistance is untouched unless the spell botches.' : ''}</p>
      </Card>

      <Card title="Spells">
        {c.spells.length === 0 && <div className="small muted">No spells known.</div>}
        {c.spells.length > 0 && (
          <div className="table-wrap">
            <table className="compact">
              <thead>
                <tr>
                  <th>Spell</th>
                  <th>Arts</th>
                  <th className="num">Level</th>
                  <th>R / D / T</th>
                  <th className="num">Casting Score</th>
                  <th className="num">Pen. (avg die)</th>
                  <th>Mastery</th>
                  {atTable && <th>Cast</th>}
                </tr>
              </thead>
              <tbody>
                {c.spells
                  .slice()
                  .sort((a, b) => (a.spell.technique + a.spell.form).localeCompare(b.spell.technique + b.spell.form) || (a.spell.level ?? 0) - (b.spell.level ?? 0))
                  .map((sp) => {
                    const ms = masteryScore(sp, d);
                    const r = castingScore(d, { technique: sp.spell.technique, form: sp.spell.form, requisites: sp.spell.requisites }, {
                      kind: sp.spell.ritual || rules.unstructured ? 'ritual' : 'formulaic', aura, inFocus: spellFocus(sp), wordsGestures: words, circumstance: conds, other, lifeBoost, holyRite,
                      talismanBonus: talisman ? talismanBonus : 0, extra: [...(ms ? [{ label: 'Mastery', value: ms }] : []), ...mythPart, ...potencyPart(sp)],
                    });
                    const lvl = sp.spell.level ?? 0;
                    const avg = r.total + 5;
                    const penAvg = penetrationTotal(d, avg, lvl, { ...pen, masteryScore: sp.masteryAbilities.includes('Penetration') ? ms : 0 });
                    const risky = r.total + 10 < lvl;
                    return (
                      <tr key={sp.uid}>
                        <td>
                          <b>{sp.spell.name}</b>
                          {sp.spell.ritual && <span className="badge accent">Ritual</span>}
                          {sp.castingTool && (
                            <span className="badge info" title={`Enchanted casting tool${castingToolText(sp.castingTool)}`}>
                              tool{sp.castingTool.bonus ? ` +${sp.castingTool.bonus}` : ''}
                            </span>
                          )}
                          {sp.potency?.score ? (
                            <span className="badge info" title={`A Potent spell: cast holding ${sp.potency.items || 'its Casting Items'}, or it cannot be cast at all`}>
                              Potent +{sp.potency.score}
                            </span>
                          ) : null}
                          {(potentMagic || sp.potency) && !atTable && (
                            <details className="small">
                              <summary>Potent spell</summary>
                              <div className="row tight">
                                <input
                                  value={sp.potency?.items ?? ''}
                                  placeholder="Casting Items (a wand, magnetite)"
                                  aria-label="Casting Items"
                                  onChange={(e) => update((x) => { const z = x.spells.find((y) => y.uid === sp.uid)!; z.potency = { items: e.target.value, score: z.potency?.score ?? 0 }; })}
                                />
                                <Stepper value={sp.potency?.score ?? 0} min={0} max={30} width={34} onChange={(v) => update((x) => { const z = x.spells.find((y) => y.uid === sp.uid)!; z.potency = v ? { items: z.potency?.items ?? '', score: v } : undefined; })} />
                              </div>
                              <span className="muted">Their Shape &amp; Material bonuses summed; designed no higher than Magic Theory ({mtScore}); learned from a text or teacher as it was written.</span>
                            </details>
                          )}
                          {d.magicalFocus !== 'none' && (
                            <label className="inline small" title="This spell is inside your Magical Focus">
                              <input type="checkbox" checked={spellFocus(sp)} onChange={(e) => update((x) => void (x.spells.find((z) => z.uid === sp.uid)!.inFocus = e.target.checked))} /> Focus
                            </label>
                          )}
                        </td>
                        <td>
                          {sp.spell.technique}
                          {sp.spell.form}
                          {sp.spell.requisites.length ? <span className="small muted"> ({sp.spell.requisites.join(',')})</span> : null}
                        </td>
                        <td className="num">{lvl}</td>
                        <td className="small">
                          {sp.spell.range} / {sp.spell.duration} / {sp.spell.target}
                        </td>
                        <td className={`num ${r.total >= lvl ? 'good-text' : risky ? 'bad-text' : 'warn-text'}`}>
                          <Total value={r.total} parts={r.parts} notes={r.notes} label={sp.spell.name} />
                        </td>
                        <td className="num">{penAvg}</td>
                        <td>
                          <span className="badge">{ms}</span>
                          {sp.masteryAbilities.length < ms && <span className="badge warn" title="A level of Mastery with no special ability chosen yet: Game Table › Seasons, Spell Mastery">choose {ms - sp.masteryAbilities.length}</span>}
                          {sp.masteryAbilities.map((m) => (
                            <span key={m} className="badge" title={MASTERY_ABILITIES.find((x) => x.name === m)?.text}>
                              {m}
                            </span>
                          ))}
                        </td>
                        {atTable && <td className="nowrap">
                          {(!(sp.spell.ritual || rules.unstructured) || ms > 0) && (
                            <button className="small" onClick={() => castSpell(sp, false)} title="Calm: simple die (or stress die without botch if mastered)">
                              Calm
                            </button>
                          )}
                          <button className="small" onClick={() => castSpell(sp, true)} title="Stress die with botch dice">
                            Stress
                          </button>
                        </td>}
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        )}
        <Recent from="spells" />
        {atTable && lastCast && !lastCast.name.startsWith('Spontaneous') && castAfter()}
        {atTable && lastCast?.spell && <WorksOn key={lastCast.id} cast={lastCast.spell} casterId={c.id} sagaId={c.sagaId} data={data} push={push} />}
        {c.spells.length > 0 && <RollAtTable sagaId={c.sagaId} who={c.id} where="seasons" what="Spell Mastery is raised, and the special ability for each level chosen," />}
        <p className="small muted">
          Formulaic: fail by 1–10 and the spell still works at a cost of one Fatigue level. Ritual: always costs long-term Fatigue and 1 pawn of vis per magnitude, and each pawn is a
          botch die; a Ritual always rolls a stress die. Mastery adds its score to the Casting Total and removes a botch die per point.
        </p>
        <CastingRulesNote rules={rules} />
      </Card>

      <Card title="Spontaneous magic" fold="magic-spontaneous" summary="Casting without a formulaic spell: fatiguing or not, and the level it reaches.">
        <div className="row">
          <select value={tech} onChange={(e) => setTech(e.target.value as Technique)}>
            {TECHNIQUES.map((t) => (
              <option key={t} value={t}>
                {ART_NAMES[t]}
              </option>
            ))}
          </select>
          <select value={form} onChange={(e) => setForm(e.target.value as Form)}>
            {FORMS.map((f) => (
              <option key={f} value={f}>
                {ART_NAMES[f]}
              </option>
            ))}
          </select>
          <div className="stat">
            <span className="v">
              <Total value={spont.total} parts={spont.parts} notes={spont.notes} />
            </span>
            <span className="l">Casting Score</span>
          </div>
          <div className="stat">
            <span className="v" title={`exact ${spontaneousTotal(spont.total, false)}`}>{Math.floor(spontaneousTotal(spont.total, false))}</span>
            <span className="l">Non-fatiguing (÷5)</span>
          </div>
          <div className="stat">
            <span className="v">
              {rules.weakSpontaneous ? '—' : <Total value={Math.floor(spontaneousTotal(spontExerted.total, true, 5.5))} parts={spontExerted.parts} notes={['Exerted: (Casting Score + stress die) ÷ 2, shown with an average die of 5.5.', ...spontExerted.notes]} label="Exerted spontaneous" />}
            </span>
            <span className="l">Fatiguing, avg die (÷2)</span>
          </div>
          {hasImprovisation && (
            <Field label="Similar Formulaic spell (Spell Improvisation)" hint="Adds its magnitude">
              <select value={similar} onChange={(e) => setSimilar(e.target.value)}>
                <option value="">— none —</option>
                {c.spells
                  .filter((x) => !x.spell.ritual)
                  .map((x) => (
                    <option key={x.uid} value={x.uid}>
                      {x.spell.name} (+{Math.ceil((x.spell.level ?? 0) / 5)})
                    </option>
                  ))}
              </select>
            </Field>
          )}
        </div>
        <div className="row" style={{ marginTop: 6 }}>
          <label className="inline small" title={canCeremonial ? 'Fifteen minutes per magnitude; the spell is limited to one magnitude per fifteen minutes spent' : holyMagus ? 'Holy magic: needs a Method and a Power' : 'Needs experience in Artes Liberales or Philosophiae'}>
            <input type="checkbox" checked={cer} disabled={rules.ceremonialSpontaneous || !canCeremonial} onChange={(e) => setCeremonial(e.target.checked)} /> Ceremonial casting ({holyMagus ? `+${holyRite?.methodName ?? 'a Method'} and ${holyRite?.powerName ?? 'a Power'}, the Method performed` : '+Artes Liberales and Philosophiae'}; 15 minutes a magnitude){rules.ceremonialSpontaneous ? ': required by Ceremonial Spontaneous Magic' : ''}
          </label>
          {(rules.chaotic || rules.lifeLinked) && (
            <Field label="Declared level" hint={rules.chaotic ? 'Chaotic Magic: declare every spontaneous spell (Penetration levels included)' : 'Life-Linked: may include levels for Penetration'}>
              <Stepper value={declared} min={1} step={1} width={40} onChange={setDeclared} />
            </Field>
          )}
          {rules.lifeLinked && (
            <label className="inline small">
              <input type="checkbox" checked={lifeLinkedOn} onChange={(e) => setLifeLinkedOn(e.target.checked)} /> Use Life-Linked Spontaneous Magic (a Fatigue level per 5 points short)
            </label>
          )}
        </div>
        {atTable && <div className="row" style={{ marginTop: 6 }}>
          <button onClick={() => castSpont('calm')} disabled={rules.difficultSpontaneous} title={rules.difficultSpontaneous ? 'Difficult Spontaneous Magic: you must exert yourself' : 'Casting Score ÷ 5, no roll'}>
            Cast (no fatigue)
          </button>
          {rules.weakSpontaneous && !rules.difficultSpontaneous && (
            <button onClick={() => castSpont('calm-stress')} title="Weak Spontaneous Magic: under stress you still roll for a botch, but the die adds nothing">
              Cast under stress (÷5, botch check)
            </button>
          )}
          {rules.diedne && !rules.difficultSpontaneous && (
            <button onClick={() => castSpont('diedne')} title="Diedne Magic: divide by 2 instead of 5 with a stress die (may botch), without spending Fatigue">
              Cast (no fatigue, ÷2 on a stress die)
            </button>
          )}
          <button onClick={() => castSpont('exerted')} disabled={rules.weakSpontaneous} title={rules.weakSpontaneous ? 'Weak Spontaneous Magic: you may not exert yourself' : 'Stress die, ÷ 2, one Fatigue level'}>
            Cast (fatiguing)
          </button>
        </div>}
        <Recent from="spont" />
        {atTable && lastCast?.name.startsWith('Spontaneous') && castAfter()}
        <p className="small muted">Totals are rounded down (the DE default when a rule doesn't say otherwise).</p>
        {rules.weakSpontaneous && rules.difficultSpontaneous && <p className="small bad-text">Weak and Difficult Spontaneous Magic together: you cannot cast spontaneous spells at all.</p>}
        {rules.diedne && <p className="small good-text">Diedne Magic: exerted, your lowest Art counts twice before dividing by two (in the fatiguing total); calm, you may divide by 2 on a stress die instead of by 5.</p>}
      </Card>

      {fightsCertamen(c) && <Certamen ed={ed} push={push} begin={begin} recent={<Recent from="certamen" />} />}

      {atTable && log.length > 0 && (
        <Card title="Casting log" actions={<button className="small ghost" onClick={() => setLog([])}>Clear</button>}>
          {log.map((l, i) => (
            <div key={i} className="small list-row">
              {l}
            </div>
          ))}
        </Card>
      )}
      <p className="small muted">Botch dice: 1 for a stressful casting, plus the aura strength in a non-Magic aura (doubled in a regio), plus Virtues and Flaws, minus Mastery.</p>
    </div>
  );
}

/** How long a spell's effect is kept on its target: Moon and Year as they are, a Momentary Ritual's for good, the rest until ended. */
export function spellEffectDuration(duration: string, ritual: boolean): ActiveEffect['duration'] {
  // Holy Magic's 40 days and Fast last about as long as a Moon, Grace as long as a Year (RoP: The Divine)
  if (/moon|^40\b|^fast$/i.test(duration)) return 'moon';
  if (/year|^grace$/i.test(duration)) return 'year';
  if (ritual && /mom/i.test(duration)) return 'permanent';
  return 'indefinite';
}

/**
 * The spell just cast, put on whoever it works on: kept on them (Game Table › Overview › Health &
 * recovery) for as long as it lasts, with the Warping a powerful effect gives (DE, Powerful
 * Supernatural Effects). Their Magic Resistance is weighed against its Penetration first.
 */
function WorksOn({ cast, casterId, sagaId, data, push }: { cast: NonNullable<LastCast['spell']>; casterId: string; sagaId: string; data: GameData; push: (s: string) => void }) {
  const chars = useSagaCharacters(sagaId);
  const covs = useSagaCovenants(sagaId);
  const saga = useStore((s) => s.sagas[sagaId]);
  const updateCharacter = useStore((s) => s.updateCharacter);
  const groups = useMemo(() => groupPeople(chars.filter((x) => !x.wounds.dead), covs), [chars, covs]);
  const [on, setOn] = useState<string[]>([]);
  const [who, setWho] = useState('');
  const [designed, setDesigned] = useState(false);
  if (!saga) return null;
  const target = chars.find((x) => x.id === who);
  const td = target ? deriveCharacter(target, data, saga.houseRules) : undefined;
  const mr = td ? magicResistance(td, cast.form).total : 0;
  const self = who === casterId;
  const record = () => {
    if (!target) return;
    const duration = spellEffectDuration(cast.duration, cast.ritual);
    const warping = powerfulEffectWarping(cast.level, self, designed);
    let lines: string[] = [];
    updateCharacter(target.id, (x) => {
      lines = applyEffect(x, { name: cast.name, source: chars.find((y) => y.id === casterId)?.name, duration, warping: warping || undefined, notes: `Level ${cast.level}, Penetration ${cast.penetration}${mr && !self ? ` against Magic Resistance ${mr}` : ''}.` }, saga.currentYear, saga.currentSeason, data).lines;
    });
    setOn((o) => [...o, target.id]);
    push(`${cast.name} works on ${target.name || 'them'} (${duration === 'indefinite' ? 'until it ends' : duration === 'permanent' ? 'for good' : `a ${duration}`}).${lines.length ? ` ${lines.join(' ')}` : ''}`);
  };
  return (
    <div className="row small" style={{ marginTop: 6 }} data-tour="works-on">
      <Field label={`${cast.name} works on`} hint="Kept on them on Health & recovery for as long as it lasts">
        <select value={who} onChange={(e) => setWho(e.target.value)}>
          <option value="">— whom —</option>
          <PeopleOptions groups={groups} />
        </select>
      </Field>
      {target && !self && mr > 0 && (
        <span className={cast.penetration > mr ? 'good-text' : 'bad-text'}>
          Magic Resistance {mr}: {cast.penetration > mr ? 'the Penetration gets through' : 'it does not get through, unless they lower it'}
        </span>
      )}
      {target && cast.level >= 30 && !self && (
        <label className="inline">
          <input type="checkbox" checked={designed} onChange={(e) => setDesigned(e.target.checked)} /> designed for them (no Warping)
        </label>
      )}
      <button className="small" disabled={!target || on.includes(who)} onClick={record}>
        {on.includes(who) ? '✓ recorded' : 'Record it on them'}
      </button>
    </div>
  );
}

/** Certamen (DE): the totals for the chosen Technique and Form, and a round rolled against an opponent's numbers. */
function Certamen({ ed, push, begin, recent }: { ed: CharEditor; push: (s: string) => void; begin: (from: string) => void; recent: ReactNode }) {
  const { c, d, data, update, saga } = ed;
  const atTable = useAtTable();
  const others = useSagaCharacters(c?.sagaId);
  const covs = useSagaCovenants(c?.sagaId);
  // an opponent from the saga, the Tribunal's magi too: their totals fill in the numbers
  const [oppId, setOppId] = useState('');
  const [oppAttacks, setOppAttacks] = useState<CertamenArt>('technique');
  const updateCharacter = useStore((s) => s.updateCharacter);
  const [tech, setTech] = useState<Technique>('Re');
  const [form, setForm] = useState<Form>('Te');
  const [attackWith, setAttackWith] = useState<CertamenArt>('technique');
  const [vis, setVis] = useState(0);
  const [opp0, setOpp] = useState({ defense: 10, resistance: 5, attack: 12, weakening: 4 });
  if (!c || !d) return null;
  const t = certamenTotals(d, tech, form);
  const defendWith: CertamenArt = attackWith === 'technique' ? 'form' : 'technique';
  // the opponent's numbers from their sheet: they defend with the Art you do not attack with... their choice, so it is theirs to set
  // certamen is between Hermetic magi
  const groups = groupPeople(others.filter((o) => o.id !== c.id && o.creation.finalized && !o.wounds.dead && fightsCertamen(o)), covs);
  const oppC = others.find((o) => o.id === oppId);
  const oppT = oppC && saga ? certamenTotals(deriveCharacter(oppC, data, saga.houseRules), tech, form) : undefined;
  const oppDefends: CertamenArt = oppAttacks === 'technique' ? 'form' : 'technique';
  const opp = oppT ? { defense: oppT.defense[oppDefends].total, resistance: oppT.resistance.total, attack: oppT.attack[oppAttacks].total, weakening: oppT.weakening.total } : opp0;
  const artName = (w: CertamenArt) => (w === 'technique' ? ART_NAMES[tech] : ART_NAMES[form]);
  const visMax = (w: CertamenArt) => t.visLimit[w];
  const pawns = (w: CertamenArt) => Math.min(vis, visMax(w));
  const roll = (base: number) => {
    const r = stressDie(1);
    return { r, total: r.botches ? 0 : base + r.value };
  };
  const rollInitiative = () => {
    begin('certamen');
    const { r, total } = roll(t.initiative.total);
    push(`Certamen initiative: ${t.initiative.total} + ${describeStress(r)} = ${total}.`);
  };
  const attack = () => {
    begin('certamen');
    const p = pawns(attackWith);
    const { r, total } = roll(t.attack[attackWith].total + 2 * p);
    const adv = total - opp.defense;
    const weak = t.weakening.total + Math.max(0, adv);
    const lost = adv > 0 ? certamenFatigue(weak, opp.resistance) : 0;
    push(
      `Certamen attack with ${artName(attackWith)}: ${t.attack[attackWith].total}${p ? ` + ${p} pawns of vis (+${2 * p})` : ''} + ${describeStress(r)} = ${total} vs Defense ${opp.defense}. ` +
        (r.botches ? 'Botch: the storyguide decides what goes wrong.' : adv > 0 ? `Attack Advantage ${adv}; Weakening ${weak} vs Resistance ${opp.resistance}: the opponent loses ${lost} Fatigue level${lost === 1 ? '' : 's'}.` : 'No damage (the defender wins ties).'),
    );
    // the opponent's Fatigue goes on their sheet, when they are of the saga
    if (lost && !r.botches && oppC) updateCharacter(oppC.id, (x) => void (x.fatigueLost = Math.min(5, x.fatigueLost + lost)));
  };

  const defend = () => {
    begin('certamen');
    const p = pawns(defendWith);
    const { r, total } = roll(t.defense[defendWith].total + 2 * p);
    const adv = opp.attack - total;
    const lost = adv > 0 ? certamenFatigue(opp.weakening + adv, t.resistance.total) : 0;
    push(
      `Certamen defense with ${artName(defendWith)}: ${t.defense[defendWith].total}${p ? ` + ${p} pawns of vis (+${2 * p})` : ''} + ${describeStress(r)} = ${total} vs Attack ${opp.attack}. ` +
        (r.botches ? 'Botch: the storyguide decides what goes wrong. ' : '') +
        (adv > 0 ? `Their Weakening ${opp.weakening} + Advantage ${adv} vs your Resistance ${t.resistance.total}: you lose ${lost} Fatigue level${lost === 1 ? '' : 's'}.` : 'You hold (the defender wins ties).'),
    );
    if (lost) {
      const over = Math.max(0, c.fatigueLost + lost - 5);
      update((x) => void (x.fatigueLost = Math.min(5, x.fatigueLost + lost)));
      if (over) push(`Unconscious: ${over} more hour${over > 1 ? 's' : ''} for the levels beyond your Fatigue. You lose the certamen.`);
    }
  };
  const stat = (label: string, r: { total: number; parts: { label: string; value: number }[]; notes: string[] }) => (
    <div className="stat">
      <span className="v">
        <Total value={r.total} parts={r.parts} notes={r.notes} label={label} />
      </span>
      <span className="l">{label}</span>
    </div>
  );
  return (
    <Card title="Certamen" fold="magic-certamen" summary="A duel of magic between magi: the Arts chosen, attack and defense, Fatigue.">
      <div className="row">
        <Field label="Technique (the challenger picks)">
          <select value={tech} onChange={(e) => setTech(e.target.value as Technique)}>
            {TECHNIQUES.map((x) => (
              <option key={x} value={x}>
                {ART_NAMES[x]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Form (the defender picks)">
          <select value={form} onChange={(e) => setForm(e.target.value as Form)}>
            {FORMS.map((x) => (
              <option key={x} value={x}>
                {ART_NAMES[x]}
              </option>
            ))}
          </select>
        </Field>
        {stat('Initiative', t.initiative)}
        {stat(`Attack with ${ART_NAMES[tech]}`, t.attack.technique)}
        {stat(`Attack with ${ART_NAMES[form]}`, t.attack.form)}
        {stat(`Defense with ${ART_NAMES[tech]}`, t.defense.technique)}
        {stat(`Defense with ${ART_NAMES[form]}`, t.defense.form)}
        {stat('Weakening', t.weakening)}
        {stat('Resistance', t.resistance)}
      </div>
      {!atTable && <RollAtTable sagaId={c.sagaId} who={c.id} where="magic" what="A certamen is fought, against anyone of the saga or the Tribunal," />}
      {atTable && <>
      <h4>A round</h4>
      {groups.length > 0 && (
        <div className="row small">
          <Field label="Against" hint="Their totals for these Arts fill in their numbers">
            <select value={oppId} onChange={(e) => setOppId(e.target.value)}>
              <option value="">— numbers only —</option>
              <PeopleOptions groups={groups} />
            </select>
          </Field>
          {oppT && (
            <Field label="They attack with">
              <select value={oppAttacks} onChange={(e) => setOppAttacks(e.target.value as CertamenArt)}>
                <option value="technique">{ART_NAMES[tech]} (defending with {ART_NAMES[form]})</option>
                <option value="form">{ART_NAMES[form]} (defending with {ART_NAMES[tech]})</option>
              </select>
            </Field>
          )}
        </div>
      )}
      <div className="row">
        <Field label="This round you attack with">
          <select value={attackWith} onChange={(e) => setAttackWith(e.target.value as CertamenArt)}>
            <option value="technique">{ART_NAMES[tech]} (defend with {ART_NAMES[form]})</option>
            <option value="form">{ART_NAMES[form]} (defend with {ART_NAMES[tech]})</option>
          </select>
        </Field>
        <Field label="Raw vis this round (+2 a pawn)" hint={`Vis of the Art it boosts, no more pawns than your score in that Art (${visMax('technique')} ${tech}, ${visMax('form')} ${form})`}>
          <Stepper value={vis} min={0} max={Math.max(visMax('technique'), visMax('form'))} width={36} onChange={setVis} />
        </Field>
        {oppT ? (
          <span className="small">
            {oppC?.name || 'Their'}: Defense {opp.defense}, Resistance {opp.resistance}, Attack {opp.attack}, Weakening {opp.weakening}.
          </span>
        ) : (
          <>
            <Field label="Opponent's Defense Total">
              <Stepper value={opp.defense} min={-20} max={99} width={40} onChange={(v) => setOpp({ ...opp, defense: v })} />
            </Field>
            <Field label="Opponent's Resistance">
              <Stepper value={opp.resistance} min={-10} max={60} width={40} onChange={(v) => setOpp({ ...opp, resistance: v })} />
            </Field>
            <Field label="Opponent's Attack Total">
              <Stepper value={opp.attack} min={-20} max={99} width={40} onChange={(v) => setOpp({ ...opp, attack: v })} />
            </Field>
            <Field label="Opponent's Weakening">
              <Stepper value={opp.weakening} min={-10} max={60} width={40} onChange={(v) => setOpp({ ...opp, weakening: v })} />
            </Field>
          </>
        )}
      </div>
      <div className="row" style={{ marginTop: 6 }}>
        <button className="small" onClick={rollInitiative}>
          Roll initiative
        </button>
        <button className="small" onClick={attack}>
          Roll attack
        </button>
        <button className="small" onClick={defend} title="Adds the Fatigue levels you lose">
          Roll defense
        </button>
      </div>
      {recent}
      </>}
      <HowItWorks summary="Attack with one Art and defend with the other; Weakening past Resistance costs Fatigue.">
        Each round, use one Art to attack and the other to defend; you may swap them between rounds. Every 5 points (or fraction) of Weakening over Resistance costs a Fatigue level,
        and Fatigue penalties count against Attack and Defense. Certamen causes no wounds. Win by knocking the opponent unconscious (you may then cast one spell of the duel&apos;s
        Arts through their Parma), by their surrender, or by their failed Concentration roll (DE, Certamen).
      </HowItWorks>
    </Card>
  );
}

/** Which casting Virtues and Flaws the roller applies, and reminders for the ones it can't. */
function CastingRulesNote({ rules }: { rules: ReturnType<typeof castingRules> }) {
  const applied = [
    rules.unstructured && 'Unstructured Caster (Formulaic spells cast as Rituals)',
    rules.rigid && 'Rigid Magic (no Rituals)',
    rules.unpredictable && 'Unpredictable Magic (always a stress die, at least one botch die)',
    rules.vulnerable && `Vulnerable Casting (+${rules.vulnerable} Fatigue)`,
    rules.withstand && `Withstand Casting (−${rules.withstand} Fatigue, never below one)`,
    rules.ritualVisMultiplier !== 1 && 'Mercurian Magic (half the Ritual vis)',
    rules.wasterOfVis && 'Waster of Vis (a quarter of the vis lost)',
    rules.weakSpontaneous && 'Weak Spontaneous Magic',
    rules.difficultSpontaneous && 'Difficult Spontaneous Magic',
    rules.ceremonialSpontaneous && 'Ceremonial Spontaneous Magic',
    rules.diedne && 'Diedne Magic',
    rules.lifeLinked && 'Life-Linked Spontaneous Magic',
    rules.chaotic && 'Chaotic Magic',
  ].filter(Boolean);
  if (!applied.length && !rules.notes.length) return null;
  return (
    <div className="small">
      {applied.length > 0 && (
        <div>
          <b>Applied when you cast:</b> {applied.join('; ')}.
        </div>
      )}
      {rules.notes.map((n) => (
        <div key={n} className="muted">
          {n}
        </div>
      ))}
    </div>
  );
}

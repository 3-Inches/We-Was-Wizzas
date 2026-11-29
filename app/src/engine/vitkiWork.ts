// A vitki's season (Hedge Magic, Revised Edition, Chapter Seven): rune scripts invented, or learned from a
// teacher, a season's work (seasonWork.ts) done from the Seasons page's card (VitkiSeasonCard, VitkirPart.tsx)
// and by the clock for a living covenant's people (livingSeasons.ts). "At the end of the season, the vitki
// gains a number of spell levels equal to his Lab Total, which may be spent on any number of rune scripts
// that use the associated runes" (HMRE, line 6427). The runes' rules are vitkir.ts's.

import { RUNES } from '../data/hedgeVitkir';
import { RUNE_SCRIPTS } from '../data/vitkirRunes';
import type { DerivedCharacter } from './character/derive';
import type { AuraState } from './magic';
import { vitkiTold } from './seasonTold';
import type { SeasonWorkFn } from './seasonWork';
import type { Character, RuneScript } from './types';
import { inventedLevels, vitkiLabTotal, vitkirRunes } from './vitkir';
import { uid } from '../util/id';

/** A book's script names its maker "(the runemaster)": the vitki's own name stands there. */
export const withName = (text: string, name: string) => text.replace(/\(the runemaster\)/gi, name || 'the runemaster');

/** What is chosen for a vitki's season: the card's controls, and the scripts added to it. */
export interface VitkiChoice {
  mode: 'invent' | 'taught';
  /** the rune, the best when none is chosen; a second rune, or none */
  effect: string;
  target: string;
  /** months of the season given to it (inventing), or the teacher's Lab Total (taught) */
  months: number;
  teacher: number;
  pending: RuneScript[];
}

/** The card's defaults, which the clock keeps for one nobody plays. */
export const VITKI_DEFAULTS: VitkiChoice = { mode: 'invent', effect: '', target: '', months: 3, teacher: 20, pending: [] };

/** The level the card's script designer gives a General script (a book script of level 0) unless the player sets another. */
export const GENERAL_SCRIPT_LEVEL = 10;

/** The season as chosen: the runes, the Lab Total, the levels it gives and those the scripts added take. */
export function vitkiPlan(c: Character, d: DerivedCharacter, aura: AuraState | undefined, k: VitkiChoice) {
  const runes = vitkirRunes(c, d);
  const best = runes.reduce((m, r) => (r.score > m.score ? r : m), runes[0]);
  const eff = runes.some((r) => r.name === k.effect) ? k.effect : best?.name ?? '';
  const set = [eff, ...(k.target && k.target !== eff ? [k.target] : [])];
  const lt = vitkiLabTotal(c, d, set, aura);
  const levels = k.mode === 'invent' ? inventedLevels(lt.total, k.months) : Math.max(0, k.teacher);
  const used = k.pending.reduce((s, x) => s + x.level, 0);
  return { runes, best, eff, set, lt, levels, used };
}

export type VitkiPlan = ReturnType<typeof vitkiPlan>;

/** The season log entry's title, and the Ability its Exposure goes to (the rune, when inventing). */
export const vitkiTitle = (k: Pick<VitkiChoice, 'mode'>) => `Vitki: ${k.mode === 'invent' ? 'inventing rune scripts' : 'learning rune scripts'}`;
export const vitkiExposure = (k: Pick<VitkiChoice, 'mode'>, p: Pick<VitkiPlan, 'eff'>) => (k.mode === 'invent' ? RUNES.find((r) => r.name === p.eff)?.id : undefined);

/** The season's work, for workSeason: the scripts added put on the sheet. */
export function vitkiSeasonWork(k: VitkiChoice, p: VitkiPlan): SeasonWorkFn {
  const { mode, months, teacher, pending } = k;
  const { set, lt, levels, used } = p;
  const text = `${mode === 'invent' ? `Inventing rune scripts with ${set.join(' and ')} (Lab Total ${lt.total}${months < 3 ? `, ${months} month${months === 1 ? '' : 's'}` : ''})` : `Taught rune scripts (the teacher's Lab Total ${teacher})`}: ${pending.map((s) => `${s.name} (${s.level})`).join(', ') || 'none finished'}; ${used} of ${levels} levels.`;
  return (x) => {
    x.vitki = { ...(x.vitki ?? {}), scripts: [...(x.vitki?.scripts ?? []), ...pending.map((s) => ({ ...s, source: 'play' as const }))] };
    return { lines: [text], told: vitkiTold(mode, set, pending.map((s) => s.name)), made: pending.length ? 'rune scripts' : undefined };
  };
}

/**
 * The season the clock works for a vitki nobody plays: scripts invented, the whole season, as the card
 * opens; with their best rune, or the next in the card's list (highest first) when the book has no script of
 * the best that the season could finish. The levels are spent on the book's scripts of that rune alone that
 * they do not know yet, in the book's order, each that still fits (a General one at the designer's level).
 * Learning from a teacher needs a teacher, whom only a player names. A season that would finish no script
 * is not worked.
 */
export function vitkiChosen(c: Character, d: DerivedCharacter, _cov: unknown, aura: AuraState | undefined) {
  const runes = vitkirRunes(c, d);
  const known = new Set((c.vitki?.scripts ?? []).map((s) => s.name));
  for (const rune of [...runes].sort((a, b) => b.score - a.score)) {
    const plan = vitkiPlan(c, d, aura, { ...VITKI_DEFAULTS, effect: rune.name });
    const pending: RuneScript[] = [];
    let left = plan.levels;
    for (const s of RUNE_SCRIPTS) {
      if (!s.runes.every((n) => plan.set.includes(n))) continue;
      const name = withName(s.name, c.name);
      const level = s.level || GENERAL_SCRIPT_LEVEL;
      if (known.has(name) || level > left) continue;
      pending.push({ uid: uid(), name, runes: s.runes, level, method: s.method, text: s.text, source: 'play' });
      left -= level;
    }
    if (!pending.length) continue;
    const k: VitkiChoice = { ...VITKI_DEFAULTS, effect: rune.name, pending };
    const p = vitkiPlan(c, d, aura, k);
    return { title: vitkiTitle(k), ability: vitkiExposure(k, p), fn: vitkiSeasonWork(k, p) };
  }
  return undefined;
}

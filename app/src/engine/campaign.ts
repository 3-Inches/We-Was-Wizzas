// A season on campaign (Lords of Men, line 4082): "Characters suffer a –1 Living Conditions modifier for
// each year during which they spend at least one season in a campaigning army. After a whole year spent in
// a campaigning army, characters must make a Disease Avoidance Roll as per Art & Academe, page 46."
//
// A season on campaign is logged from Plan a season, with the army; it is work, so it gives Exposure (DE:
// two experience points for a season of something other than study). The toolkit's readings:
// - "A whole year" is four seasons on campaign one after another; each further four owe the roll again.
// - The disease is the bloody flux, "common in towns and campaigning armies" (Art & Academe, line 1832):
//   Stable 6, a Serious disease, a stage worse on a botch (line 1738).
// - The roll is owed in Resolve as the fourth season ends, and kept on each season of the run: Unlog of any takes it
//   back while it waits; once rolled, it stands (owner point 2). It is owed only while the saga uses
//   Art & Academe's disease (the optional rule Disease and illness).

import type { DerivedCharacter } from './character/derive';
import { DISEASES, STAGES, avoidanceRoll, illnessFrom } from './disease';
import type { Rng } from './dice';
import { defaultRng } from './dice';
import { SEASONS } from './effects';
import type { Character, Owed, Season, SeasonLogEntry } from './types';
import { uid } from '../util/id';

export const FLUX_ID = 'aa-bloody-flux';
export const fluxDef = () => DISEASES.find((x) => x.id === FLUX_ID)!;

const at = (year: number, season: Season) => year * 4 + SEASONS.indexOf(season);

/** The season's campaign entry, if the character spent it with an army. */
export const campaignEntry = (c: Pick<Character, 'seasonLog'>, year: number, season: Season): SeasonLogEntry | undefined =>
  c.seasonLog.find((e) => e.year === year && e.season === season && e.activity === 'campaign');

/** "–1 Living Conditions modifier for each year during which they spend at least one season in a campaigning army" (line 4082). */
export const campaignLiving = (c: Pick<Character, 'seasonLog'>, year: number | undefined) =>
  year !== undefined && c.seasonLog.some((e) => e.year === year && e.activity === 'campaign') ? -1 : 0;

/** The seasons on campaign one after another, ending with this one (0 if this one was not). */
export function campaignRun(c: Pick<Character, 'seasonLog'>, year: number, season: Season): number {
  const seasons = new Set(c.seasonLog.filter((e) => e.activity === 'campaign').map((e) => at(e.year, e.season)));
  let n = 0;
  for (let i = at(year, season); seasons.has(i); i--) n++;
  return n;
}

/**
 * As a season ends: a character whose fourth season on campaign in a row it was owes a Disease Avoidance
 * roll, kept on the season's entry so Unlog takes it back while it waits. Changes `c`. Returns the text owed.
 */
export function oweCampaignRoll(c: Character, year: number, season: Season, illnessOn: boolean): string | undefined {
  const e = campaignEntry(c, year, season);
  const run = campaignRun(c, year, season);
  if (!e || !illnessOn || run === 0 || run % 4 !== 0 || (c.owed ?? []).some((o) => o.kind === 'flux' && o.year === year && o.season === season)) return undefined;
  const text = `A whole year with ${e.campaign?.army || 'a campaigning army'}: roll Disease Avoidance against the bloody flux (Stable ${fluxDef().stable}).`;
  const o: Owed = { uid: uid(), year, season, kind: 'flux', text };
  (c.owed ??= []).push(o);
  // on each season of the year's run, so unlogging any of them takes back the roll while it waits
  for (let i = 0, y = year, si = SEASONS.indexOf(season); i < 4; i++) {
    const r = campaignEntry(c, y, SEASONS[si]);
    if (r) (r.undo ??= {}).owed = [...(r.undo.owed ?? []), o.uid];
    if (--si < 0) [si, y] = [SEASONS.length - 1, y - 1];
  }
  return text;
}

/**
 * The Disease Avoidance roll (Art & Academe, line 1734): Stamina + Living Conditions + Corpus/5 + Wound
 * Penalty + stress die against the bloody flux's Stable 6. Failed, the character has the flux; botched, a
 * stage worse. Kept on the campaign season's entry, and marked made: Unlog leaves what it did. Changes `c`.
 */
export function rollFlux(c: Character, d: DerivedCharacter, living: number, o: Pick<Owed, 'year' | 'season'>, rng: Rng = defaultRng): string[] {
  const def = fluxDef();
  const r = avoidanceRoll(d, living, def, rng);
  const out = [`Disease Avoidance against the bloody flux: ${r.text}.`];
  if (r.caught) {
    const ill = illnessFrom(def);
    if (r.worse) ill.stage = STAGES[Math.min(STAGES.length - 1, STAGES.indexOf(ill.stage) + 1)];
    (c.illnesses ??= []).push(ill);
    out.push(`${c.name || 'They'} ${c.name ? 'has' : 'have'} the bloody flux, ${ill.stage}${r.worse ? ' (a botch: a stage worse)' : ''}: on the Illness card.`);
  } else out.push('Avoided.');
  const e = campaignEntry(c, o.year, o.season);
  if (e) {
    e.notes = [e.notes, ...out].filter(Boolean).join(' ');
    (e.undo ??= {}).rolled = 'The Disease Avoidance roll has been made: what it did stands (the flux caught stays caught).';
  }
  return out;
}

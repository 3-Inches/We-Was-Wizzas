// A season's work done from a card: logged by the engine's workSeason (src/engine/seasonWork.ts), which the
// clock calls too for a living covenant's people, and saved as one change that Undo and Unlog take back.
// The hedge traditions', the holy and the mason's season cards use it, on the Seasons page, in a character's season in full.

import { useState } from 'react';
import { ART_NAMES, type Art } from '../data';
import { workSeason, type SeasonWorkFn } from '../engine/seasonWork';
import { seasonBusy } from '../engine/time';
import { artsText, fullerPlace, visInPlaces, visShortText, type VisPlace } from '../engine/vis';
import type { Character, Covenant } from '../engine/types';
import { useStore } from '../store/store';
import type { CharEditor } from './character/useChar';
import { Field } from './kit';

export type { SeasonWorkDone, SeasonWorkResult } from '../engine/seasonWork';

/** A season's work for the character being edited: this season, whether it is spent, their covenant, and the work itself. */
export function useSeasonWork(ed: CharEditor) {
  const putSagaState = useStore((s) => s.putSagaState);
  const { c, d, ctx, saga } = ed;
  const year = saga?.currentYear ?? 1220;
  const season = saga?.currentSeason ?? 'Spring';
  const busy = !!c && seasonBusy(c, year, season);
  const cov = ctx.covenant;
  /**
   * Spend the season. `fn` changes copies of the character and their covenant, and says what happened;
   * it is given the season log entry's uid. The season is logged with 2 experience points of Exposure
   * in `ability` (an Ability id), and with what Unlog needs. Returns the lines to show.
   */
  const work = (title: string, ability: string | undefined, fn: SeasonWorkFn): string[] => {
    if (!c || !saga) return [];
    if (seasonBusy(c, year, season)) return [`${season} ${year} is already spent.`];
    const r = workSeason(c, cov, d, year, season, title, ability, fn);
    if ('refused' in r) return [r.refused];
    putSagaState({ saga, characters: [r.character], covenants: r.covenant ? [r.covenant] : [] });
    return r.lines;
  };
  return { year, season, busy, cov, work };
}

/**
 * Where a season's vis comes from, or where vis it draws goes: the purse or the covenant's stores, and
 * which of the Arts that serve. The place that holds more is chosen until the player picks one.
 */
export function useVisSource(c: Character | undefined, cov: Covenant | undefined, arts: Art[]) {
  const [placeChosen, setPlace] = useState<VisPlace | undefined>();
  const [artChosen, setArt] = useState<Art | undefined>();
  const use = artChosen && arts.includes(artChosen) ? [artChosen] : arts;
  const place: VisPlace = !cov ? 'purse' : (placeChosen ?? (c ? fullerPlace(c, cov, use) : 'purse'));
  const have = c ? visInPlaces(c, cov, use) : { purse: 0, covenant: 0 };
  const covName = `${cov?.name || 'the covenant'}’s stores`;
  /** The controls: where from (or, with `to`, where to), and which Art when more than one serves. */
  const node = (to = false) => (
    <>
      {cov ? (
        <Field label={to ? 'Vis goes to' : 'Vis from'}>
          <select value={place} onChange={(e) => setPlace(e.target.value as VisPlace)}>
            <option value="purse">the purse{to ? '' : ` (${have.purse})`}</option>
            <option value="covenant">
              {covName}
              {to ? '' : ` (${have.covenant})`}
            </option>
          </select>
        </Field>
      ) : null}
      {!to && arts.length > 1 && (
        <Field label="Of">
          <select value={artChosen && arts.includes(artChosen) ? artChosen : ''} onChange={(e) => setArt((e.target.value || undefined) as Art | undefined)}>
            <option value="">{artsText(arts)} vis</option>
            {arts.map((a) => (
              <option key={a} value={a}>
                {ART_NAMES[a]} ({c ? visInPlaces(c, cov, [a])[place] : 0})
              </option>
            ))}
          </select>
        </Field>
      )}
    </>
  );
  /** The line under the controls: what will be taken, or what is missing. */
  const line = (pawns: number) => {
    if (pawns <= 0 || !c) return null;
    const short = visShortText(c, cov, place, use, pawns);
    const where = place === 'purse' ? 'the purse' : covName;
    return short ? <span className="warn-text">{short}</span> : <span>It takes {pawns} pawn{pawns === 1 ? '' : 's'} of {artsText(use)} vis from {where} ({have[place]} there).</span>;
  };
  return { place, arts: use, have: have[place], node, line, short: (pawns: number) => (c ? visShortText(c, cov, place, use, pawns) : undefined) };
}

// Seasons of devotion, on the Seasons page, in a character's season in full. Each is a season's work,
// logged with useSeasonWork; what each does is the engine's (src/engine/devotion.ts), which the clock
// calls too for a living covenant's people:
// - a season at a saint's shrine and a season with a saint's hagiography (The Church, Devotion)
// - the mystic's path's seasons (The Church, Spiritual Paths)
// - a ring of Solomon's first recitation, and a season's search for the Book of Solomon (RoP: The Divine,
//   Ars Notoria). These two are rolled in Resolve when the season ends (seasonRolls.ts).
// The Faith & miracles page keeps the records and what happens in play.

import { useState } from 'react';
import { ARS_NOTORIA_MODS } from '../../data/divine';
import type { DerivedCharacter } from '../../engine/character/derive';
import { devotionScore, type HagiographyKind } from '../../engine/church';
import { DEVOTION_DEFAULTS, DEVOTION_LORES, DEVOTION_WORK_NAMES, devotionExposure, devotionPlan, devotionSeason, devotionTitle, devotionWorks, saintName, type DevotionWork } from '../../engine/devotion';
import type { Character } from '../../engine/types';
import { Card, Field, Stepper, Total } from '../kit';
import type { CharEditor } from '../character/useChar';
import { useSeasonWork } from '../seasonWork';
import { ModList, modParts } from './holyMods';

const sum = (ps: { value: number }[]) => ps.reduce((s, p) => s + p.value, 0);

/** The seasons of devotion open to a character, named as the card names them. */
export function devotionSeasonWorks(c: Character, d: DerivedCharacter): string[] {
  return devotionWorks(c, d).map((w) => DEVOTION_WORK_NAMES[w]);
}

export function DevotionSeasonsCard({ ed }: { ed: CharEditor }) {
  const { c, d } = ed;
  const sw = useSeasonWork(ed);
  const [work, setWork] = useState<DevotionWork>(DEVOTION_DEFAULTS.work);
  const [devUid, setDevUid] = useState(DEVOTION_DEFAULTS.devUid);
  const [lore, setLore] = useState(DEVOTION_DEFAULTS.lore);
  const [quality, setQuality] = useState(DEVOTION_DEFAULTS.quality);
  const [hagKind, setHagKind] = useState<HagiographyKind>(DEVOTION_DEFAULTS.hagKind);
  const [quest, setQuest] = useState(DEVOTION_DEFAULTS.quest);
  const [seasons, setSeasons] = useState(DEVOTION_DEFAULTS.seasons);
  const [mods, setMods] = useState<Record<string, number>>({});
  const [disease, setDisease] = useState(DEVOTION_DEFAULTS.disease);
  const [lines, setLines] = useState<string[]>([]);
  if (!c || !d) return null;
  const choice = { work, devUid, lore, quality, hagKind, quest, seasons, mods: modParts(ARS_NOTORIA_MODS, mods), disease };
  const p = devotionPlan(c, d, choice, sw.year, sw.season, sw.busy);
  const { works, w, devs, dev, quests, q, ring, ringParts, why } = p;
  if (!works.length) return null;
  const doSeason = () => setLines(sw.work(devotionTitle(w), devotionExposure(w), devotionSeason(d, choice, p, sw.year, sw.season)));
  return (
    <Card title="Seasons of devotion" tour="holy-seasons" fold="holy-seasons" summary={works.map((x) => DEVOTION_WORK_NAMES[x]).join(' · ')}>
      <div className="row">
        <Field label="Work">
          <select value={w} onChange={(e) => setWork(e.target.value as DevotionWork)}>
            {works.map((x) => (
              <option key={x} value={x}>{DEVOTION_WORK_NAMES[x]}</option>
            ))}
          </select>
        </Field>
        {(w === 'shrine' || w === 'hagiography' || (w === 'path' && q && /personal devotion/.test(q.label))) && devs.length > 0 && (
          <Field label="Devotion to">
            <select value={dev?.uid ?? ''} onChange={(e) => setDevUid(e.target.value)}>
              {devs.map((x) => (
                <option key={x.uid} value={x.uid}>{saintName(x.saint)} ({devotionScore(x.points)})</option>
              ))}
            </select>
          </Field>
        )}
        {(w === 'shrine' || w === 'hagiography') && (
          <Field label={w === 'shrine' ? 'Exposure in' : 'Read for'}>
            <select value={lore} onChange={(e) => setLore(Number(e.target.value))}>
              {DEVOTION_LORES.filter((_, i) => w === 'hagiography' || i < 2).map((x) => (
                <option key={x.name} value={DEVOTION_LORES.indexOf(x)}>{x.name}</option>
              ))}
            </select>
          </Field>
        )}
        {w === 'hagiography' && (
          <>
            <Field label="The book" hint="A work by the saint counts as a hagiography (Augustine’s City of God: Quality 10, 5 points)">
              <select value={hagKind} onChange={(e) => setHagKind(e.target.value as HagiographyKind)}>
                <option value="about">entirely about the saint</option>
                <option value="by">by the saint</option>
                <option value="general">a general work on the saints</option>
              </select>
            </Field>
            <Field label="Its Quality">
              <Stepper value={quality} min={1} max={30} width={34} onChange={setQuality} />
            </Field>
          </>
        )}
        {w === 'path' && (
          <Field label="Quest Component">
            <select value={Math.min(quest, quests.length - 1)} onChange={(e) => setQuest(Number(e.target.value))} style={{ maxWidth: 320 }}>
              {quests.map((x, i) => (
                <option key={x.label} value={i}>+{x.value} {x.label}</option>
              ))}
            </select>
          </Field>
        )}
        {w === 'ring' && ring && (
          <>
            <Field label="For seasons" hint="+1 to the Ease Factor a season; they begin after this one">
              <Stepper value={seasons} min={1} max={8} width={34} onChange={setSeasons} />
            </Field>
            {ring.ring === 3 && (
              <Field label="The disease">
                <input value={disease} onChange={(e) => setDisease(e.target.value)} />
              </Field>
            )}
          </>
        )}
      </div>
      {w === 'ring' && <ModList mods={ARS_NOTORIA_MODS} value={mods} onChange={setMods} />}
      <p className="small">
        {w === 'ring' && (
          <>
            Recitation score <Total value={sum(ringParts)} parts={ringParts} label="Recitation" />.{' '}
          </>
        )}
        {p.text}
      </p>
      <button onClick={doSeason} disabled={!!why}>
        {w === 'shrine' ? 'Pray at the shrine' : w === 'hagiography' ? 'Read it' : w === 'path' ? 'Walk the path' : w === 'ring' ? 'Recite' : 'Search'} (a season)
      </button>
      {why && <span className="small muted"> {why}</span>}
      {lines.length > 0 && (
        <div className="log small" aria-live="polite">
          {lines.map((l, i) => (
            <div key={i}>{l}</div>
          ))}
        </div>
      )}
    </Card>
  );
}

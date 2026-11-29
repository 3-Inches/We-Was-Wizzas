// Character-creation and sheet validation. Every rule cites where it comes from so
// players/storyguides can decide whether to follow it or acknowledge it as a house ruling.
//
// Severity:
//   error   – breaks a hard rule of the Definitive Edition ("may not", "must")
//   warning – breaks a guideline ("should") or is very likely a mistake
//   info    – reminders and suggestions

import { CHARACTERISTICS, CHAR_NAMES, PARAMETERIZED_ABILITIES, STATUS_CULTURES, abilityTypeOf, type GameData } from '../../data';
import { abilityRefName, namesAbility, splitAbilityRef } from '../abilityRef';
import { LAB_ONLY_VF } from '../../data/restrictions';
import { secondDivination } from '../hermeticMysteries';
import type { Character, HouseRules } from '../types';
import { VITKI_APPRENTICESHIP, canSpend, purchasedCharacteristic, sumAlloc, type DerivedCharacter } from './derive';
import { creationSpellLimit } from '../magic';
import { EX_MISC_TRADITIONS, HOUSE_BY_ID } from '../../data/houses';
import { abilityAvailability, statusesCompatible, vfProblems } from './restrictions';
import { MYTHIC_TYPES, hasFaerieVirtue, mythicAbility } from './factory';
import { POWER_KINDS, POWER_KIND_ORDER, masteryPools, powerSpending, powerStats } from './powers';
import type { PowerKind } from '../../data';
import { FAERIE_SOCIAL } from './faerieCharacter';
import { RUNE_IDS, runeByName } from '../../data/hedgeVitkir';
import { vitkiAbilities } from '../vitkir';
import { paramSpecFor, RUNE_ART_VIRTUES } from './effects';

export type Severity = 'error' | 'warning' | 'info';
export type Step = 'basics' | 'house' | 'virtues' | 'characteristics' | 'abilities' | 'arts' | 'spells' | 'personality' | 'equipment' | 'sheet';

export interface Issue {
  id: string;
  /** the kind of issue (defaults to the id); fixes are offered by kind */
  code?: string;
  severity: Severity;
  step: Step;
  message: string;
  ref?: string; // rules reference
  fix?: string;
  // what the issue is about, for one-click fixes
  vf?: string; // uid of the character's Virtue/Flaw
  other?: string; // another Virtue/Flaw id, Characteristic... involved
  needIndex?: number;
  ability?: string; // uid of the character's Ability
  art?: string;
  pool?: string; // xp source
  spell?: string; // uid of the character's spell
  /** copies of a Magic Quality to remove */
  quality?: { id: string; param?: string; count: number };
}

export function validateCharacter(d: DerivedCharacter, data: GameData, rules: HouseRules): Issue[] {
  const c = d.char;
  const issues: Issue[] = [];
  const seenIds = new Set<string>();
  const add = (i: Issue) => {
    if (seenIds.has(i.id)) return;
    seenIds.add(i.id);
    if (!c.acknowledgedIssues.includes(i.id)) issues.push({ ...i, code: i.code ?? i.id });
  };
  const t = d.tally;
  const type = c.type;
  const creating = !c.creation.finalized;

  // --------------------------------------------------------------- basics
  if (!c.name.trim()) add({ id: 'name', severity: 'warning', step: 'basics', message: 'The character has no name yet.' });
  if (type === 'magus' && !c.house) add({ id: 'house', severity: 'error', step: 'house', message: 'A Hermetic magus must belong to a House.', ref: 'DE p.43' });

  // --------------------------------------------------------------- Gift & status
  if (type === 'magus' && !d.hasGift) add({ id: 'magus-gift', severity: 'error', step: 'virtues', message: 'All magi must have The Gift.', ref: 'DE p.63', fix: 'Add The Gift (free).' });
  if (type === 'grog' && d.hasGift) add({ id: 'grog-gift', severity: 'error', step: 'virtues', message: 'Grogs may not have The Gift.', ref: 'DE p.63' });
  if (type === 'magus' && !c.virtues.some((v) => v.defId === 'hermetic-magus')) add({ id: 'magus-status', severity: 'error', step: 'virtues', message: 'Magi must take the Hermetic Magus Social Status.', ref: 'DE p.63', fix: 'Add Hermetic Magus (free).' });
  if (t.socialStatuses.length === 0) add({ id: 'status-none', severity: 'error', step: 'virtues', message: 'Every character must take one Social Status.', ref: 'DE p.63', fix: d.magicChar ? 'A magic character takes Magical Master, Champion, Covenfolk, Friend or Monster.' : type === 'grog' ? 'Covenfolk is the usual choice.' : 'Covenfolk, Wanderer or a status fitting the concept.' });
  // --------------------------------------------------------------- learned magicians (Hedge Magic)
  if (c.virtues.some((v) => v.defId === 'mathematicus-of-bologna')) {
    const opened = (ids: string[]) => d.hasGift || ids.some((id) => d.abilities.some((a) => a.abilityId === id));
    const lack = [!opened(['tueor', 'succurro', 'vulnero']) ? 'a Technique (Tueor, Succurro or Vulnero)' : '', !opened(['fortunam', 'magicam', 'salutem']) ? 'a Form (Fortunam, Magicam or Salutem)' : ''].filter(Boolean);
    if (lack.length) add({ id: 'learned-arts', severity: 'error', step: 'virtues', message: `A mathematicus must have ${lack.join(' and ')} of the tradition.`, fix: 'Take the Virtue of each Art (a Technique is Major, a Form Minor), or The Gift, opened to all six.', ref: 'Hedge Magic, Learned Magicians' });
    // "All magicians must possess minimum scores of 1 in Latin to learn charms" (HMRE, Learned Magicians)
    const latin = c.abilities.filter((a) => a.abilityId === 'dead-language' && /^latin$/i.test((a.param ?? '').trim())).reduce((m, a) => Math.max(m, d.abilityByUid.get(a.uid)?.score ?? 0), 0);
    if (latin < 1) add({ id: 'learned-latin', severity: 'error', step: 'abilities', message: 'A mathematicus needs Latin 1 to learn charms.', fix: 'Give the character Latin (a Dead Language) at 1 or more.', ref: 'Hedge Magic, Learned Magicians' });
    if (t.socialStatuses.length === 1) add({ id: 'learned-status', severity: 'warning', step: 'virtues', message: 'A mathematicus also takes a Social Status for their place in mundane society (a clerk, a magister in artibus, a mendicant friar, a priest…).', ref: 'Hedge Magic, Learned Magicians' });
  }
  // --------------------------------------------------------------- gruagachan (Hedge Magic)
  if (c.virtues.some((v) => v.defId === 'gruagach') && !d.hasGift) {
    const body = ['giant-blood', 'large', 'shapeshifter'].some((id) => c.virtues.some((v) => v.defId === id));
    const pair = ['gruagach-give', 'gruagach-take'].some((id) => d.abilities.some((a) => a.abilityId === id)) && ['gruagach-blessing', 'gruagach-curse', 'gruagach-shape', 'gruagach-vision'].some((id) => d.abilities.some((a) => a.abilityId === id));
    if (!body || !pair) add({ id: 'gruagach-needs', severity: 'error', step: 'virtues', message: `An unGifted gruagach needs ${[!body ? 'Giant Blood, Large or Shapeshifter' : '', !pair ? 'a gruagach Technique and Form (their Virtues)' : ''].filter(Boolean).join(' and ')}.`, ref: 'Hedge Magic, Gruagachan' });
  }
  // --------------------------------------------------------------- vitkir (Hedge Magic)
  if (c.virtues.some((v) => v.defId === 'vitki')) {
    const pool = d.budgets.find((b) => b.id === VITKI_APPRENTICESHIP);
    const onRunes = c.abilities.filter((a) => RUNE_IDS.includes(a.abilityId)).reduce((t, a) => t + (a.xp[VITKI_APPRENTICESHIP] ?? 0), 0);
    if (pool && pool.spent >= pool.total && onRunes < pool.total / 2) add({ id: 'vitki-runes', severity: 'warning', step: 'abilities', message: `A vitki's apprenticeship puts at least half its experience into the runes: ${onRunes} of ${pool.total} here.`, ref: 'Hedge Magic, Vitkir' });
    const { runeMagic, craftRunes, oldNorse } = vitkiAbilities(c, d);
    const lack = [craftRunes < 2 ? 'Craft: Runes 2' : '', oldNorse < 3 ? 'Old Norse 3' : '', runeMagic < 1 ? 'Rune Magic 1' : ''].filter(Boolean);
    if (lack.length) add({ id: 'vitki-abilities', severity: 'warning', step: 'abilities', message: `A vitki needs ${lack.join(', ')} to study and practice rune magic.`, fix: 'About 50 experience points of the apprenticeship.', ref: 'Hedge Magic, Vitkir' });
    const high = d.abilities.filter((a) => RUNE_IDS.includes(a.abilityId) && a.total > 10);
    if (!c.creation.finalized && high.length) add({ id: 'vitki-rune-ten', severity: 'info', step: 'abilities', message: `A score of 10 in a rune is the practical most just out of apprenticeship: ${high.map((a) => `${a.name} ${a.total}`).join(', ')}.`, ref: 'Hedge Magic, Vitkir' });
  }
  // --------------------------------------------------------------- folk witches (Hedge Magic)
  if (c.virtues.some((v) => v.defId === 'folk-witch')) {
    const magicFlaw = c.virtues.some((v) => {
      const def = data.vfById.get(v.defId);
      return def?.kind === 'flaw' && (def.categories.includes('Supernatural') || def.categories.includes('Hermetic'));
    });
    if (!magicFlaw) add({ id: 'folk-witch-flaw', severity: 'warning', step: 'virtues', message: 'A folk witch must take at least one Flaw that limits her magic.', fix: 'Silent Tradition, Unstable Magic, Harsh Moon, Short-Ranged Curses, Primitive or Rarefied Tradition, or a Hermetic Flaw for a Gifted witch.', ref: 'Hedge Magic, Folk Witches' });
  }
  // --------------------------------------------------------------- elementalists (Hedge Magic)
  {
    const tech = ['elemental-summoning', 'elemental-controlling', 'elemental-divining', 'elemental-refining'].some((id) => d.abilities.some((a) => a.abilityId === id));
    const form = ['elementalist-air', 'elementalist-earth', 'elementalist-fire', 'elementalist-water'].some((id) => d.abilities.some((a) => a.abilityId === id));
    if (tech !== form) add({ id: 'elemental-arts', severity: 'warning', step: 'virtues', message: `An elementalist's Arts work only together: this character has ${tech ? 'a Technique but no Elementalist Form' : 'an Elementalist Form but no Technique'}.`, fix: tech ? 'Take Elementalist Air, Earth, Fire or Water (Minor).' : 'Take (Type) Summoning, Controlling, Divining or Refining (Major for the first type).', ref: 'Hedge Magic, Elementalists' });
  }
  // --------------------------------------------------------------- magic characters (RoP: Magic)
  // --------------------------------------------------------------- faerie characters (RoP: Faerie)
  for (const f of d.faerieChar?.issues ?? []) add({ id: f.id, severity: f.severity, step: 'virtues', message: f.message, fix: f.fix, ref: 'RoP: Faerie, Faerie Characters' });
  if (d.faerieChar) {
    // a faerie's Social Interaction Virtues and Flaws replace human Social Status (RoP: Faerie, Inappropriate Virtues and Flaws)
    const human = t.socialStatuses.filter((v) => !FAERIE_SOCIAL.includes(v.cv.defId));
    if (human.length) add({ id: 'faerie-status', severity: 'error', step: 'virtues', message: `Faeries do not have human Social Status: ${human.map((v) => v.name).join(', ')}.`, fix: 'A faerie that lives as a human takes Infiltrator, which costs as the status it mimics.', ref: 'RoP: Faerie, Inappropriate Virtues and Flaws' });
    const hermetic = d.virtues.filter((v) => !v.cv.free && v.def?.categories.includes('Hermetic'));
    if (hermetic.length) add({ id: 'faerie-hermetic', severity: 'error', step: 'virtues', message: `Faeries may not have Hermetic Virtues or Flaws: ${hermetic.map((v) => v.name).join(', ')}.`, ref: 'RoP: Faerie, Inappropriate Virtues and Flaws' });
    const otherRealm = d.virtues.filter((v) => v.def?.categories.includes('Supernatural') && (v.def.tags ?? []).some((x) => /^realm:(divine|infernal|magic)$/.test(x)));
    if (otherRealm.length) add({ id: 'faerie-realm-power', severity: 'error', step: 'virtues', message: `Faeries may not have powers of the Divine, Infernal or Magic realms: ${otherRealm.map((v) => v.name).join(', ')}.`, ref: 'RoP: Faerie, Inappropriate Virtues and Flaws' });
    if (t.personalityFlaws > 4 || t.majorPersonalityFlaws > 1) add({ id: 'faerie-personality', severity: 'warning', step: 'virtues', message: 'A faerie may have up to three Minor Personality Flaws and one Major, so long as all come into play.', ref: 'RoP: Faerie, Personality Flaws' });
  }
  if (c.creature && c.creature.realm !== 'None' && !d.magicChar && !d.faerieChar) {
    add({ id: 'magic-rules', code: 'magic-rules', severity: 'info', step: 'basics', message: c.creature.realm === 'Faerie' ? 'A faerie: the Faerie Character rules of Realms of Power: Faerie give its Might, its Pretenses in place of Abilities and its required Virtues and Flaws. Turn them on in the Creature card on the sheet.' : 'A magical being: the Magic Character Creation rules of Realms of Power: Magic give its experience by Season (not age), its Might by the saga\'s power level and role, and Qualities. Turn them on in the Creature card on the sheet.', ref: 'RoP: Magic, Magic Character Creation' });
  }
  if (d.magicChar) {
    for (const [i, m] of d.magicChar.issues.entries()) {
      add({ id: `magic-char-${i}`, code: m.remove ? 'magic-quality' : 'magic-char', severity: m.severity, step: 'sheet', message: m.text, ref: 'RoP: Magic, Qualities and Inferiorities', quality: m.remove });
    }
    // a companion Flaw's being is designed with the Magical Friend Social Status (RoP: Magic, Magic (Being) Companion)
    // a character switched to these rules after creation keeps what it bought with its age: say so
    const season = d.budgets.find((b) => b.id === 'laterLife');
    if (c.creation.finalized && season && season.spent > season.total) {
      add({ id: 'magic-season-xp', code: 'magic-season-xp', severity: 'warning', step: 'abilities', message: `${season.label}: its Abilities use ${season.spent} experience points of ${season.total}. They were bought from its age before the Realms of Power: Magic rules applied; use Edit creation to rebuild them from its Season.`, ref: 'RoP: Magic, Season' });
    }
    // Improved Confidence raises the Score (and a starting character's points): a finished character keeps
    // what is stored, so say when the Score no longer matches its Qualities
    if (c.creation.finalized || c.creation.confidenceSet) {
      const want = (c.creature?.intelligence === 'grog' ? 0 : 1) + d.magicChar.confidence.score;
      if (c.confidence.score !== want) {
        add({
          id: 'magic-confidence', code: 'magic-confidence', severity: 'warning', step: 'sheet', ref: 'RoP: Magic, Improved Confidence',
          message: `Confidence Score ${c.confidence.score}, but ${d.magicChar.confidence.score ? `Improved Confidence ×${d.magicChar.confidence.score} on a base of ${want - d.magicChar.confidence.score}` : 'its Qualities'} give ${want}.`,
        });
      }
    }
    if (c.creature?.ownerId && !c.virtues.some((v) => v.defId === 'magical-friend-flaw')) {
      const other = d.virtues.filter((v) => ['magical-master', 'magical-champion', 'magical-covenfolk'].includes(v.cv.defId)).map((v) => v.name);
      add({
        id: 'magic-friend', code: 'magic-friend', severity: 'warning', step: 'virtues', ref: 'RoP: Magic, Magic (Being) Companion',
        message: `The companion of a Magic (Being) Companion Flaw: "Design this being as a magic character with the Magical Friend Social Status Flaw…"${other.length ? ` ${other.join(' and ')} may be combined with it, so take both.` : ''}`,
      });
    }
  }
  if (t.socialStatuses.length > 1) {
    const names = t.socialStatuses.map((s) => s.name);
    const compatible = t.socialStatuses.every((s) => t.socialStatuses.every((o) => o === s || !s.def || !o.def || statusesCompatible(s.def, o.def)));
    add({
      id: 'status-many', severity: compatible ? 'info' : 'error', step: 'virtues', ref: 'DE p.63',
      message: compatible ? `More than one Social Status (${names.join(', ')}); their descriptions say they are compatible.` : `More than one Social Status (${names.join(', ')}). A character may only take more than one if the descriptions say they are compatible.`,
    });
  }
  for (const s of t.socialStatuses) {
    const cultures = STATUS_CULTURES[s.def?.name ?? ''];
    if (cultures && !cultures.includes('All Cultures') && c.society && !cultures.includes(c.society)) {
      add({ id: `status-culture-${s.cv.uid}`, severity: 'info', step: 'virtues', message: `${s.name} is a ${cultures.join('/')} status; the character's society is ${c.society}.`, ref: 'DE p.64' });
    }
  }

  // --------------------------------------------------------------- point totals
  if (type === 'grog') {
    if (t.flawPoints > rules.grogMaxFlawPoints) add({ id: 'grog-flaws', severity: 'error', step: 'virtues', message: `Grogs may take at most ${rules.grogMaxFlawPoints} points of Flaws (have ${t.flawPoints}).`, ref: 'DE p.63' });
    if (t.personalityFlaws > 1) add({ id: 'grog-personality', severity: 'warning', step: 'virtues', message: 'Grogs should not take more than one Personality Flaw.', ref: 'DE p.63' });
  } else {
    if (t.flawPoints > rules.maxFlawPoints) add({ id: 'max-flaws', severity: 'error', step: 'virtues', message: `At most ${rules.maxFlawPoints} points of Flaws (have ${t.flawPoints}).`, ref: 'DE p.61' });
    if (t.minorFlaws > rules.maxMinorFlaws) add({ id: 'max-minor-flaws', severity: 'error', step: 'virtues', message: `No more than ${rules.maxMinorFlaws} Minor Flaws (have ${t.minorFlaws}).`, ref: 'DE p.61' });
  }
  if (t.virtuePoints > t.allowedVirtuePoints) {
    add({
      id: 'vf-balance', severity: 'error', step: 'virtues',
      message: `Virtues cost ${t.virtuePoints} points but Flaws only provide ${t.allowedVirtuePoints}.`,
      ref: type === 'mythic' ? 'DE p.63 (Mythic Companions: 2 Virtue points per Flaw point)' : 'DE p.61',
      fix: 'Remove Virtues or add Flaws.',
    });
  }
  if (t.virtuePoints < t.allowedVirtuePoints && creating) {
    add({ id: 'vf-unspent', severity: 'info', step: 'virtues', message: `${t.allowedVirtuePoints - t.virtuePoints} Virtue point(s) unspent. You do not have to take the maximum, but Flaws only earn Virtue points if used.` });
  }
  if (t.storyFlaws > rules.maxStoryFlaws) add({ id: 'story-flaws', severity: 'warning', step: 'virtues', message: `Characters should not have more than ${rules.maxStoryFlaws} Story Flaw (have ${t.storyFlaws}). Allowed with the whole troupe's agreement.`, ref: 'DE p.63' });
  if (t.majorPersonalityFlaws > 1) add({ id: 'major-personality', severity: 'error', step: 'virtues', message: 'A character may not have more than one Major Personality Flaw.', ref: 'DE p.63' });
  if (t.personalityFlaws > rules.maxPersonalityFlaws) add({ id: 'personality-flaws', severity: 'warning', step: 'virtues', message: `Characters should not have more than ${rules.maxPersonalityFlaws} Personality Flaws.`, ref: 'DE p.63' });
  const taintedMax = type === 'mythic' ? 10 : 5;
  if (t.taintedVirtuePoints > taintedMax) add({ id: 'tainted-v', severity: 'warning', step: 'virtues', message: `No more than ${taintedMax} points of Tainted Virtues.`, ref: 'DE p.66' });
  if (t.taintedFlawPoints > 5) add({ id: 'tainted-f', severity: 'warning', step: 'virtues', message: 'No more than 5 points of Tainted Flaws.', ref: 'DE p.66' });

  // --------------------------------------------------------------- magus specifics
  if (type === 'magus') {
    if (t.majorHermeticVirtues > rules.maxMajorHermeticVirtues) add({ id: 'major-hermetic', severity: 'error', step: 'virtues', message: `Magi may not have more than ${rules.maxMajorHermeticVirtues} Major Hermetic Virtue.`, ref: 'DE p.63' });
    if (t.hermeticFlaws === 0) add({ id: 'hermetic-flaw', severity: 'warning', step: 'virtues', message: 'Magi should take at least one Hermetic Flaw — nobody fits Hermetic theory perfectly.', ref: 'DE p.63' });
    const house = c.house ? HOUSE_BY_ID[c.house] : undefined;
    if (house && !house.exMiscellanea && !c.virtues.some((v) => v.free && v.freeReason === 'House Virtue')) add({ id: 'house-virtue', severity: 'warning', step: 'house', message: `Choose the free House Virtue for ${house.name}: ${house.benefitText}`, ref: 'DE p.44' });
    if (house?.exMiscellanea) {
      const pkg = c.virtues.filter((v) => v.freeReason === 'Ex Miscellanea');
      // a book's tradition may name a Virtue of another kind for a place (the Karaites' Holy Magic and Craft Amulets)
      const trad = EX_MISC_TRADITIONS.find((x) => x.id === c.creation.exMiscTradition);
      const def = (v: { defId: string }) => data.vfById.get(v.defId);
      const hasMinor = pkg.some((v) => (v.defId === trad?.minorHermetic || def(v)?.categories.includes('Hermetic')) && v.size === 'Minor' && def(v)?.kind === 'virtue');
      const hasMajor = pkg.some((v) => (v.defId === trad?.majorNonHermetic || !def(v)?.categories.includes('Hermetic')) && v.size === 'Major' && def(v)?.kind === 'virtue');
      const hasFlaw = pkg.some((v) => (v.defId === trad?.majorHermeticFlaw || def(v)?.categories.includes('Hermetic')) && v.size === 'Major' && def(v)?.kind === 'flaw');
      if (trad?.womenOnly && c.gender === 'Male') add({ id: 'exmisc-women', severity: 'warning', step: 'house', message: `The ${trad.name} take only women as apprentices.`, ref: 'HoH:S, Ex Miscellanea' });
      for (const id of trad?.forbids ?? []) {
        const held = d.virtues.find((v) => v.cv.defId === id);
        if (held) add({ id: `exmisc-forbids-${id}`, severity: 'warning', step: 'virtues', message: `A magus of the ${trad!.name} may not have ${held.name}${trad!.id === 'seirenes' ? ': all her spells must be sung' : ''}.`, ref: 'HoH:S, Ex Miscellanea', fix: `Remove ${held.name}.` });
      }
      if (!hasMinor || !hasMajor || !hasFlaw) add({ id: 'exmisc-package', severity: 'warning', step: 'house', message: 'Ex Miscellanea magi get a free Minor Hermetic Virtue, a free Major non-Hermetic Virtue, and a compulsory Major Hermetic Flaw.', ref: 'DE p.44' });
    }
    if (c.house === 'merinita' && (creating || c.seasonLog.length === 0)) {
      const faerie = hasFaerieVirtue(c, data);
      if (!faerie && c.warpingPoints < 1) add({ id: 'merinita-warping', severity: 'info', step: 'house', message: 'Merinita magi without a faerie-related Virtue or Flaw start with 1 Warping Point.', ref: 'DE p.44', fix: 'Set Warping Points to 1 on the sheet.' });
      if (faerie && c.warpingPoints === 1) add({ id: 'merinita-warping-faerie', severity: 'warning', step: 'house', message: 'This Merinita magus has a faerie-related Virtue or Flaw, so does not take the Warping Point the House gives to magi without one.', ref: 'DE p.44', fix: 'Set Warping Points to 0 (unless another rule gave the point).' });
    }
    if (c.house === 'bjornaer' && c.familiar) add({ id: 'bjornaer-familiar', severity: 'warning', step: 'sheet', message: 'Bjornaer magi cannot bind familiars.', ref: 'DE p.233' });
    if (c.house === 'bjornaer' && !c.heartbeast?.trim()) add({ id: 'bjornaer-heartbeast', severity: 'info', step: 'house', message: 'Choose the heartbeast: the one creature a Bjornaer magus is as well as human.', ref: 'DE, Bjornaer: The Heartbeast' });
  }

  // "a Seirene's score in Music limits her skill in Siren Song" (HoH:S, Seirenes)
  const siren = d.abilities.find((a) => a.abilityId === 'siren-song');
  if (siren) {
    const music = d.abilities.filter((a) => a.abilityId === 'music').reduce((m, a) => Math.max(m, a.score), 0);
    if (siren.score > music) add({ id: 'siren-song-music', severity: 'warning', step: 'abilities', message: `Siren Song ${siren.score} is limited by Music ${music}: raise Music to ${siren.score} for the song to work at its full score.`, ref: 'HoH:S, Seirenes' });
  }

  // only one relic helps at a time (DE, Realms: Relics): a second is points that buy nothing
  const relics = c.virtues.filter((v) => v.defId === 'relic' || v.defId === 'powerful-relic');
  if (relics.length > 1) {
    add({
      id: 'two-relics', severity: 'warning', step: 'virtues',
      message: 'Only one relic helps at a time: its Faith Points and Magic Resistance do not add to another\'s. Keep the stronger one, unless the troupe agrees the second has some other use in the saga.',
      ref: 'DE, Relics (Realms)', fix: 'Remove the lesser relic.',
    });
  }

  // --------------------------------------------------------------- mythic companions
  if (type === 'mythic') {
    // the type's Free Virtue: one in the Mythic Companion category, or one a type gives as its own (Perfectus, Kabbalist)
    const mc = d.virtues.filter((v) => v.def?.categories.includes('Mythic Companion') || v.cv.freeReason === 'Mythic Companion');
    if (mc.length === 0) add({ id: 'mythic-type', severity: 'error', step: 'virtues', message: `Mythic Companions must take the Free Virtue defining their type (${Object.values(MYTHIC_TYPES).map((t) => t.label).join(', ')}, or another agreed with the troupe).`, ref: 'DE p.63' });
    if (mc.length > 1) add({ id: 'mythic-type-many', severity: 'error', step: 'virtues', message: 'Mythic Companion Virtues are incompatible with each other.', ref: 'DE p.55' });
    if (d.hasGift) add({ id: 'mythic-gift', severity: 'error', step: 'virtues', message: 'Mythic Companion Virtues are incompatible with The Gift.', ref: 'DE p.55' });
    const freeMinor = c.virtues.filter((v) => v.free && v.freeReason === 'Mythic Companion free Minor Virtue');
    if (freeMinor.length === 0) add({ id: 'mythic-free-minor', severity: 'info', step: 'virtues', message: 'Mythic Companions gain a free Minor Virtue, normally specified by their type.', ref: 'DE p.55' });
    // the least Ability scores the type begins with (part of the 90 experience points agreed with the troupe)
    const mt = Object.values(MYTHIC_TYPES).find((t) => c.virtues.some((v) => v.defId === t.virtue && v.freeReason === 'Mythic Companion'));
    if (mt && creating) {
      const short = Object.entries(mt.minAbilities).flatMap(([key, min]) => {
        const { id, param } = mythicAbility(key);
        const mine = new Set(c.abilities.filter((a) => a.abilityId === id && (!param || (a.param ?? '').toLowerCase() === param.toLowerCase())).map((a) => a.uid));
        const have = d.abilities.filter((a) => mine.has(a.uid)).reduce((m, a) => Math.max(m, a.score), 0);
        const name = (data.abilityById.get(id)?.name ?? id).replace(/\([^)]*\)/, param ?? '$&').replace(/^Organization Lore$/, param ? `${param} Lore` : '$&');
        return have < min ? [`${name} ${min}${have ? ` (now ${have})` : ''}`] : [];
      });
      if (short.length) add({ id: 'mythic-min-abilities', severity: 'info', step: 'abilities', message: `A ${mt.label} begins with at least: ${short.join(', ')}.`, ref: mt.book === 'RoP_D' ? 'RoP: The Divine, Mythic Companions' : 'DE p.63' });
    }
  }

  // --------------------------------------------------------------- per virtue checks
  const seen = new Map<string, number>();
  const runeTwice = new Map<string, string[]>();
  for (const v of d.virtues) {
    const def = v.def;
    if (!def && LAB_ONLY_VF[v.cv.defId]) {
      const lab = data.labVFById.get(LAB_ONLY_VF[v.cv.defId].id);
      add({ id: `lab-vf-${v.cv.uid}`, code: 'unknown', vf: v.cv.uid, severity: 'warning', step: 'virtues', message: `${lab?.name ?? v.cv.defId} is a laboratory ${lab?.kind === 'flaw' ? 'Flaw' : 'Virtue'}, not a character one: add it to the magus's lab instead.`, ref: 'HP' });
      continue;
    }
    if (!def) {
      add({ id: `unknown-${v.cv.uid}`, code: 'unknown', vf: v.cv.uid, severity: 'warning', step: 'virtues', message: `Unknown Virtue/Flaw "${v.cv.defId}" (removed from data or custom content?).` });
      continue;
    }
    const key = `${def.id}|${v.cv.param ?? ''}`;
    seen.set(key, (seen.get(key) ?? 0) + 1);
    // a vitki's Puissant Art or Affinity with Art for a rune is the rune's, an Ability's (effects.ts): with
    // Puissant Ability or Affinity with Ability for the same rune, it is one Virtue twice ("Puissant (Rune)",
    // HMRE line 6185). Those two may be taken again for another Ability, so `seen` lets them repeat.
    const rune = RUNE_ART_VIRTUES.includes(def.id) && v.cv.param ? runeByName(v.cv.param) : undefined;
    const onRune = rune ? `${def.id === 'puissant-art' ? 'puissant-ability' : 'affinity-with-ability'}|${rune.id}` : ['puissant-ability', 'affinity-with-ability'].includes(def.id) && RUNE_IDS.includes(v.cv.param ?? '') ? key : undefined;
    if (onRune) runeTwice.set(onRune, [...(runeTwice.get(onRune) ?? []), v.name]);
    if (!def.sizes.includes(v.cv.size) && !v.cv.free && !(v.cv.size === 'Minor' && secondDivination(c, def.id, v.cv.uid))) add({ id: `size-${v.cv.uid}`, code: 'size', vf: v.cv.uid, severity: 'warning', step: 'virtues', message: `${def.name} is normally ${def.sizes.join(' or ')}, taken as ${v.cv.size}.` });
    const spec = paramSpecFor(c, def.id, def.param);
    if (spec && !spec.optional && !v.cv.param) add({ id: `param-${v.cv.uid}`, code: 'param', vf: v.cv.uid, severity: 'warning', step: 'virtues', message: `${def.name}: choose the ${spec.label}.` });
    // a vitki's Affinity with Art or Puissant Art names a rune: an Art is no use to rune magic (HMRE line 6148)
    else if (spec !== def.param && v.cv.param && !spec?.options?.includes(v.cv.param)) add({ id: `param-${v.cv.uid}`, code: 'param', vf: v.cv.uid, severity: 'warning', step: 'virtues', message: `${v.name}: a vitki takes it for a rune; choose the Rune.` });
    // and only a vitki: for anyone else, a rune is no Art
    else if (spec === def.param && rune) add({ id: `param-${v.cv.uid}`, code: 'param', vf: v.cv.uid, severity: 'warning', step: 'virtues', message: `${v.name}: only a vitki takes it for a rune; choose the Art.` });
    for (const p of vfProblems(d, data, def, v.cv)) add({ id: p.id, code: p.code, vf: v.cv.uid, other: p.other, needIndex: p.needIndex, severity: p.severity, step: 'virtues', message: p.message, ref: p.ref, fix: p.fix });
    // a Virtue or Flaw about an Ability the character cannot learn (Puissant Heartbeast outside House Bjornaer), unless it is what gives the Ability
    if (def.param?.kind === 'ability' && !def.param.multiple && v.cv.param && !def.effects?.some((e) => e.type === 'grantAbility' || e.type === 'abilityAccess')) {
      // one Ability of a kind is named with it, craft-type:Runes (abilityRef.ts)
      const { abilityId, kind } = splitAbilityRef(v.cv.param);
      const ab = data.abilityById.get(abilityId);
      const held = c.abilities.filter((a) => a.abilityId === abilityId);
      const av = ab && abilityAvailability(d, data, abilityId, kind);
      if (!ab) {
        add({ id: `vf-ability-${v.cv.uid}`, code: 'param', vf: v.cv.uid, severity: 'warning', step: 'virtues', message: `${v.name}: "${v.cv.param}" names no Ability; choose it again.` });
      } else if (av && !av.ok && !held.length) {
        add({ id: `vf-ability-${v.cv.uid}`, code: 'param', vf: v.cv.uid, severity: 'warning', step: 'virtues', message: `${v.name}: this character cannot learn ${ab.name} (${av.reason ?? 'not open to them'}).` });
      } else if (PARAMETERIZED_ABILITIES[abilityId] && !kind) {
        // "skill in one Craft does not imply skill in any others" (DE line 7474)
        add({ id: `vf-ability-${v.cv.uid}`, code: 'param', vf: v.cv.uid, severity: 'warning', step: 'virtues', message: `${v.name}: say which ${PARAMETERIZED_ABILITIES[abilityId]}; each is an Ability of its own.` });
      } else if (kind && held.length && !held.some((a) => namesAbility(v.cv.param, abilityId, a.param))) {
        // a kind typed that names none of the character's: likely spelled two ways
        add({ id: `vf-ability-${v.cv.uid}`, code: 'param', vf: v.cv.uid, severity: 'warning', step: 'virtues', message: `${v.name} names ${abilityRefName(v.cv.param, data)}, which the character does not have; they have ${held.map((a) => abilityRefName(`${abilityId}:${a.param ?? ''}`, data)).join(', ')}. Check the spelling.` });
      }
    }
    if (!data.inBooks(def)) add({ id: `book-${v.cv.uid}`, severity: 'info', step: 'virtues', message: `${def.name} comes from ${def.source.book}, which is not enabled for this saga.` });
    if (def.id === 'great-characteristic' && v.cv.param) {
      const base = purchasedCharacteristic(c, v.cv.param as keyof typeof c.characteristics);
      if (base !== undefined && base < 3) add({ id: `great-${v.cv.uid}`, code: 'great', vf: v.cv.uid, other: v.cv.param, severity: 'error', step: 'characteristics', message: `Great ${CHAR_NAMES[v.cv.param as keyof typeof CHAR_NAMES]} requires a purchased score of at least +3 (have ${base}).`, ref: 'DE p.83' });
    }
    if (def.id === 'poor-characteristic-flaw' && v.cv.param) {
      const base = purchasedCharacteristic(c, v.cv.param as keyof typeof c.characteristics);
      if (base !== undefined && base > -3) add({ id: `poorchar-${v.cv.uid}`, code: 'poorchar', vf: v.cv.uid, other: v.cv.param, severity: 'error', step: 'characteristics', message: `Poor ${CHAR_NAMES[v.cv.param as keyof typeof CHAR_NAMES]} requires a purchased score of –3 or lower (have ${base}).`, ref: 'DE p.141' });
    }
  }
  for (const [key, names] of runeTwice) if (names.length > 1) add({ id: `dup-${key}`, code: 'dup', other: key, severity: 'error', step: 'virtues', message: `${names.join(' and ')} are one Virtue for one rune, taken twice.`, ref: 'Hedge Magic, Vitkir' });
  for (const [key, count] of seen) {
    if (count > 1) {
      const def = data.vfById.get(key.split('|')[0]);
      if (def && !def.repeatable) add({ id: `dup-${key}`, code: 'dup', other: key, severity: 'error', step: 'virtues', message: `${def.name} can only be taken once (unless its description says otherwise).`, ref: 'DE p.63' });
    }
  }

  // --------------------------------------------------------------- characteristics
  if (creating) {
    if (d.charPointsSpent > d.charPointsBudget) add({ id: 'char-over', severity: 'error', step: 'characteristics', message: `Characteristics cost ${d.charPointsSpent} points; only ${d.charPointsBudget} available.`, ref: 'DE p.48' });
    else if (d.charPointsSpent < d.charPointsBudget) add({ id: 'char-under', severity: 'info', step: 'characteristics', message: `${d.charPointsBudget - d.charPointsSpent} Characteristic point(s) unspent.` });
    for (const ch of CHARACTERISTICS) {
      const b = purchasedCharacteristic(c, ch);
      if (b > 3 || b < -3) add({ id: `char-range-${ch}`, code: 'char-range', other: ch, severity: 'error', step: 'characteristics', message: `${CHAR_NAMES[ch]} must be bought between –3 and +3 (use Great/Poor Characteristic to go beyond).`, ref: 'DE p.48' });
    }
    if (type === 'magus') {
      if (c.characteristics.Int < 1) add({ id: 'magus-int', severity: 'info', step: 'characteristics', message: 'Intelligence is central to laboratory work; magi should seriously consider a positive score.', ref: 'DE p.48' });
      if (c.characteristics.Sta < 0) add({ id: 'magus-sta', severity: 'info', step: 'characteristics', message: 'Stamina is important for spellcasting; a negative score is best avoided.', ref: 'DE p.48' });
    }
  }

  // --------------------------------------------------------------- xp budgets
  if (creating) {
    for (const b of d.budgets) {
      if (b.spent > b.total) add({ id: `budget-${b.id}`, code: 'budget', pool: b.id, severity: 'error', step: b.id === 'apprenticeship' || b.id === 'postGauntlet' ? 'arts' : 'abilities', message: `${b.label}: spent ${b.spent} of ${b.total} experience points.` });
      else if (b.total - b.spent > 0 && b.id !== 'native') add({ id: `budget-left-${b.id}`, code: 'budget-left', pool: b.id, severity: 'info', step: b.id === 'apprenticeship' || b.id === 'postGauntlet' ? 'arts' : 'abilities', message: `${b.label}: ${b.total - b.spent} experience points unspent.` });
      if (b.spellLevels && b.spellLevels.spent > b.spellLevels.total) add({ id: `spell-levels-${b.id}`, code: 'spell-levels', pool: b.id, severity: 'error', step: 'spells', message: `Apprenticeship spells total ${b.spellLevels.spent} levels; limit is ${b.spellLevels.total}.`, ref: 'DE p.49' });
    }
  }
  // Allocation legality: xp spent at creation stays checked after play starts
  {
    for (const ab of c.abilities) {
      const da = d.abilityByUid.get(ab.uid);
      const can = abilityAvailability(d, data, ab.abilityId);
      if (!can.ok && !ab.xp.free && !ab.xp.quality && !da?.granted) {
        add({ id: `ability-unavailable-${ab.uid}`, code: 'ability-unavailable', ability: ab.uid, severity: 'warning', step: 'abilities', message: `${da?.name ?? ab.abilityId}: this character cannot learn it (${can.reason}).` });
      }
      // a Gorgiastic magus, not of the Enigma: "Enigmatic Wisdom and House Criamon Lore scores after character
      // creation. The character's Enigmatic Wisdom Score cannot exceed 4 without the assistance of Criamon
      // magi, or a magical breakthrough" (DE line 4065)
      if (ab.abilityId === 'enigmatic-wisdom' && can.ok && !d.abilityAccess.abilities.has('enigmatic-wisdom') && c.virtues.some((v) => v.defId === 'gorgiastic')) {
        const atCreation = Object.entries(ab.xp).some(([src, xp]) => xp && !['play', 'adjust', 'free', 'quality'].includes(src));
        if (atCreation) add({ id: `gorgiastic-creation-${ab.uid}`, code: 'ability-unavailable', ability: ab.uid, severity: 'warning', step: 'abilities', message: `${da?.name ?? 'Enigmatic Wisdom'}: a Gorgiastic magus may have it only after character creation, not from its experience.`, ref: 'DE, Gorgiastic' });
        if ((da?.score ?? 0) > 4) add({ id: `gorgiastic-cap-${ab.uid}`, code: 'ability-unavailable', ability: ab.uid, severity: 'warning', step: 'abilities', message: `${da?.name ?? 'Enigmatic Wisdom'} ${da?.score}: a Gorgiastic magus's "cannot exceed 4 without the assistance of Criamon magi, or a magical breakthrough".`, ref: 'DE, Gorgiastic' });
      }
      for (const [src, xp] of Object.entries(ab.xp)) {
        if (!xp || src === 'play' || src === 'adjust' || src === 'free') continue;
        const b = d.budgets.find((x) => x.id === src);
        if (!b) {
          add({ id: `orphan-${ab.uid}-${src}`, code: 'orphan', ability: ab.uid, pool: src, severity: 'warning', step: 'abilities', message: `${da?.name}: ${xp} xp assigned to a pool that no longer exists (${src}).`, fix: 'Move the experience to another pool.' });
          continue;
        }
        const ok = canSpend(d, data, b, ab);
        if (!ok.ok) add({ id: `illegal-${ab.uid}-${src}`, code: 'illegal', ability: ab.uid, pool: src, severity: 'error', step: 'abilities', message: `${da?.name}: ${ok.reason} (${b.label}).` });
      }
      if (creating && da && rules.enforceAbilityAgeCap && da.score > da.cap && !c.virtues.some((v) => v.defId === 'mentored-by-demons')) {
        add({ id: `cap-${ab.uid}`, code: 'cap', ability: ab.uid, severity: 'error', step: 'abilities', message: `${da.name} ${da.score} exceeds the age-based maximum of ${da.cap} at character creation.`, ref: 'DE p.48' });
      }
      if (ab.abilityId === 'living-language' && !(ab.param ?? '').trim()) {
        add({ id: `lang-name-${ab.uid}`, severity: 'warning', step: 'abilities', message: `Name this language: ${ab.native ? 'the native tongue' : 'a Living Language'} has no name yet.`, fix: 'Write the language on the Abilities step (French, German, Occitan…).' });
      }
      if (creating && da?.type === 'Academic' && !ab.abilityId.includes('language') && !c.abilities.some((x) => (x.abilityId === 'dead-language' && /latin|greek|hebrew|arabic/i.test(x.param ?? '')) && (d.abilityByUid.get(x.uid)?.score ?? 0) >= 3)) {
        if (da.score > 0) add({ id: `academic-lang-${ab.uid}`, severity: 'info', step: 'abilities', message: `Learning ${da.name} normally requires Latin, Greek, Hebrew, or Arabic of at least 3.`, ref: 'DE p.158' });
      }
    }
    for (const art of Object.keys(c.arts)) {
      for (const [src, xp] of Object.entries(c.arts[art as keyof typeof c.arts] ?? {})) {
        if (!xp) continue;
        if (!['apprenticeship', 'postGauntlet', 'play', 'adjust', 'free'].includes(src) && !src.startsWith('pool:')) add({ id: `art-src-${art}-${src}`, code: 'art-src', art, pool: src, severity: 'error', step: 'arts', message: `Arts can only be bought during and after apprenticeship (${art} has ${xp} xp from ${src}).` });
      }
    }
    const native = c.abilities.filter((a) => a.native);
    if (creating && native.length === 0 && !d.magicChar && !d.faerieChar) add({ id: 'native-lang', severity: 'warning', step: 'abilities', message: 'Choose a native language (75 xp, normally score 5).', ref: 'DE p.48' });
  }

  // magus minimum abilities
  if (type === 'magus') {
    const sc = (id: string, lang?: string) => {
      const a = c.abilities.find((x) => x.abilityId === id && (!lang || (x.param ?? '').toLowerCase() === lang));
      return a ? d.abilityByUid.get(a.uid)?.score ?? 0 : 0;
    };
    const latin = sc('dead-language', 'latin');
    if (sc('parma-magica') < 1) add({ id: 'min-parma', severity: 'error', step: 'abilities', message: 'Magi must have Parma Magica 1 or they would not be admitted to the Order.', ref: 'DE p.49' });
    const theory = d.theoryAbility === 'magic-theory' ? 'Magic Theory' : data.abilityById.get(d.theoryAbility)?.name ?? d.theoryAbility;
    if (sc(d.theoryAbility) < 1) add({ id: 'min-mt', severity: 'error', step: 'abilities', message: `Magi must have ${theory} 1.`, ref: d.theoryAbility === 'magic-theory' ? 'DE p.49' : 'RoP: The Divine, Holy Magic' });
    if (d.theoryAbility !== 'magic-theory' && creating) {
      const mtAb = c.abilities.find((a) => a.abilityId === 'magic-theory');
      if (mtAb && (['apprenticeship', 'postGauntlet', 'laterLife'] as const).some((s) => mtAb.xp[s])) {
        add({ id: 'mt-with-holy', code: 'mt-with-holy', ability: mtAb.uid, severity: 'warning', step: 'abilities', message: `A magus with ${theory} did not learn Magic Theory; ${theory} is used in its place.`, ref: 'RoP: The Divine, Holy Magic' });
      }
    }
    if (latin < 1) add({ id: 'min-latin', severity: 'error', step: 'abilities', message: 'Magi must have Latin 1.', ref: 'DE p.49' });
    if (latin >= 1 && latin < 4) add({ id: 'rec-latin', severity: 'warning', step: 'abilities', message: 'Without Latin 4 (and Artes Liberales 1) the magus cannot read the books of the Order.', ref: 'DE p.49' });
    if (latin === 4) add({ id: 'rec-latin5', severity: 'info', step: 'abilities', message: 'Latin below 5 means the magus cannot write books.', ref: 'DE p.49' });
    if (sc('artes-liberales') < 1) add({ id: 'rec-al', severity: 'warning', step: 'abilities', message: 'Artes Liberales 1 is needed to read (and for Ritual casting).', ref: 'DE p.49' });
    const mt = sc(d.theoryAbility);
    if (mt >= 1 && mt < 3) add({ id: 'rec-mt', severity: 'warning', step: 'abilities', message: `${theory} below 3 is weak, and the magus cannot set up a laboratory.`, ref: 'DE p.49' });
    if (sc('parma-magica') > 1 && c.creation.yearsPostGauntlet === 0) add({ id: 'parma-high', severity: 'info', step: 'abilities', message: 'Very few magi have Parma Magica above 1 just out of apprenticeship.', ref: 'DE p.49' });
    // spell limits
    for (const s of c.spells) {
      if (s.source !== 'apprenticeship' && s.source !== 'postGauntlet') continue;
      const lim = creationSpellLimit(d, { technique: s.spell.technique, form: s.spell.form, requisites: s.spell.requisites }, rules.spellLevelLimitBonus, !!s.notes?.includes('[focus]'));
      if ((s.spell.level ?? 0) > lim.total) add({ id: `spell-limit-${s.uid}`, code: 'spell-limit', spell: s.uid, severity: 'error', step: 'spells', message: `${s.spell.name} (level ${s.spell.level}) exceeds the maximum ${lim.total} for ${s.spell.technique}${s.spell.form} (Te + Fo + Int + ${theory} + ${rules.spellLevelLimitBonus}).`, ref: 'DE p.49' });
    }
  }

  // mastery pools
  for (const mp of d.masteryPools) {
    const spent = c.spells.reduce((s, sp) => s + (sp.masteryXp[`pool:${mp.uid}`] ?? 0), 0);
    if (spent > mp.total) add({ id: `mastery-pool-${mp.uid}`, code: 'mastery-pool', pool: `pool:${mp.uid}`, severity: 'error', step: 'spells', message: `${mp.label}: ${spent} of ${mp.total} mastery xp spent.` });
  }

  // only one Magical Focus, Major or Minor, whatever its source (DE, Magical Focus)
  const foci = d.virtues.filter((v) => v.cv.defId === 'major-magical-focus' || v.cv.defId === 'minor-magical-focus');
  for (const v of foci.slice(1)) add({ id: `one-focus-${v.cv.uid}`, code: 'one-focus', vf: v.cv.uid, severity: 'error', step: 'virtues', message: `A character can have only one Magical Focus, whatever its source; ${v.name} is a second one.`, ref: 'DE, Major Magical Focus' });

  // --------------------------------------------------------------- personality & misc
  for (const v of d.virtues) {
    if (v.def?.categories.includes('Personality') && v.def.kind === 'flaw') {
      const need = v.cv.size === 'Major' ? 6 : 3;
      if (!c.personality.some((p) => Math.abs(p.score) >= need)) add({ id: `ptrait-${v.cv.uid}`, severity: 'info', step: 'personality', message: `${v.name}: represent it with a Personality Trait of ±${need}.`, ref: 'DE p.52' });
    }
  }
  if (type === 'grog' && !c.personality.some((p) => /loyal/i.test(p.trait))) add({ id: 'grog-loyal', severity: 'info', step: 'personality', message: 'Grogs should all have a score in Loyal.', ref: 'DE p.52' });
  const warrior = c.abilities.some((a) => abilityTypeOf(data, a.abilityId) === 'Martial' && sumAlloc(a.xp) > 0);
  if (warrior && !c.personality.some((p) => /brave|cowardly/i.test(p.trait))) add({ id: 'warrior-brave', severity: 'info', step: 'personality', message: 'Warriors should all have a score in Brave.', ref: 'DE p.52' });
  for (const p of c.personality) if (Math.abs(p.score) > d.personalityMax && !d.virtues.some((v) => v.def?.categories.includes('Personality'))) add({ id: `ptrait-range-${p.uid}`, severity: 'info', step: 'personality', message: `${p.trait}: starting Personality Traits range from –${d.personalityMax} to +${d.personalityMax} unless a Personality Flaw justifies more.` });
  // --------------------------------------------------------------- supernatural powers
  const spentLevels = powerSpending(c.powers, !!d.magicChar);
  for (const kind of POWER_KIND_ORDER) {
    const info = POWER_KINDS[kind];
    const budget = d.powerBudgets[kind] ?? 0;
    const spent = spentLevels[kind] ?? 0;
    if (spent > budget) {
      add({
        id: `powers-${kind}`, code: 'powers-over', other: kind, severity: 'error', step: 'virtues', ref: info.ref,
        message: budget
          ? `${info.label}: the powers use ${spent} levels but the Virtue gives ${budget}.`
          : `${info.label} powers are listed but the character does not have ${info.label}.`,
      });
    }
    if (budget > 0 && spent < budget) add({ id: `powers-unspent-${kind}`, code: 'powers-unspent', other: kind, severity: 'info', step: 'virtues', ref: info.ref, message: `${info.label}: ${budget - spent} of ${budget} levels not yet designed into a power.` });
  }
  if (d.magicChar) {
    // RoP: Magic, Magic Powers and Improved Powers
    const mp = masteryPools(c.powers, d.powerBudgets, d.magicChar.mastery, c.creature?.magicCharacter?.masteryXp ?? 0);
    if (mp.over > 0) {
      add({
        id: 'mastery-over', severity: 'error', step: 'virtues', ref: 'RoP: Magic, Improved Powers',
        message: mp.general < 0 && mp.spent <= 0
          ? `Reduced Power takes ${-mp.general} mastery points: give its powers a higher Might cost or lower Initiative.`
          : mp.spent <= mp.available && Object.keys(mp.unused).length
            ? `Improved Powers gives ${mp.general} mastery points, and ${mp.fromGeneral} are used on powers and experience (${mp.over} too many). ` +
              Object.entries(mp.unused)
                .map(([k, n]) => `${n} point${n === 1 ? '' : 's'} from unused ${POWER_KINDS[k as PowerKind].label} levels can only go to ${POWER_KINDS[k as PowerKind].label}s (${k === 'focus' ? 'a higher level or Initiative' : k === 'ritual' ? 'Might cost, down to half the magnitude' : 'Initiative or Might cost'})`)
                .join('; ') +
              ', not to experience: spend it there, or take a point off elsewhere.'
            : `The powers use ${mp.spent} mastery points; Improved Powers${Object.keys(mp.leftover).length ? ' and unused power levels' : ''} give ${mp.available}${mp.over < mp.spent ? ` (${mp.over} too many for the pools they may come from)` : ''}.`,
      });
    }
    const might = d.magicChar.might;
    const reduced = !!c.creature?.magicCharacter?.qualities.some((q) => q.id === 'reduced-power-inferiority');
    for (const p of c.powers ?? []) {
      const name = p.name || `A ${POWER_KINDS[p.kind].label}`;
      if (p.kind === 'holy' || p.kind === 'birthright') continue;
      if (p.kind !== 'ritual' && p.level >= 50) {
        add({
          id: `power-ritual-${p.uid}`, code: 'power-ritual', other: p.uid, severity: 'error', step: 'virtues', ref: 'RoP: Magic, Magic Powers (sidebar)',
          message: `${name} is level ${p.level}: "all powers with effects of Level 50 or more must be designed as Ritual Powers."`,
        });
      }
      if (!reduced && ((p.mastery?.cost ?? 0) < 0 || (p.mastery?.init ?? 0) < 0)) {
        add({
          id: `power-mastery-neg-${p.uid}`, code: 'power-mastery-neg', other: p.uid, severity: 'warning', step: 'virtues', ref: 'RoP: Magic, Reduced Power',
          message: `${name}: its mastery ${(p.mastery?.cost ?? 0) < 0 ? `raises its Might cost by ${-(p.mastery!.cost!)}` : `lowers its Initiative by ${-(p.mastery!.init!)}`}; only the Reduced Power Inferiority does that.`,
        });
      }
      if (p.kind === 'ritual' && p.level < 20) {
        add({ id: `power-ritual-min-${p.uid}`, severity: 'warning', step: 'virtues', ref: 'RoP: Magic, Magic Powers', message: `${name}: Ritual Powers are always at least level 20.` });
      }
      if (p.kind === 'focus' && p.level > might + 5 * (p.mastery?.level ?? 0)) {
        add({ id: `power-focus-${p.uid}`, severity: 'warning', step: 'virtues', ref: 'RoP: Magic, Focus Power', message: `${name}: a Focus Power's effects cannot exceed the Might Score (${might})${p.mastery?.level ? ` plus ${5 * p.mastery.level} from mastery` : ''} until its Might grows; mastery points can raise the limit by 5 each.` });
      }
      if (p.kind === 'focus' && p.mastery?.cost) {
        add({ id: `power-focus-cost-${p.uid}`, severity: 'error', step: 'virtues', ref: 'RoP: Magic, Focus Power', message: `${name}: mastery points cannot change a Focus Power's Might cost.` });
      }
      const st = powerStats(p, d.characteristics.Qik.value, true);
      if ((st.mightCost ?? 0) > might) add({ id: `power-cost-${p.uid}`, severity: 'error', step: 'virtues', ref: 'RoP: Magic, Reduced Power', message: `${name}: its Might cost (${st.mightCost}) may not exceed the Might Score (${might}).` });
    }
  }
  for (const p of c.powers ?? []) {
    const max = POWER_KINDS[p.kind].maxLevel;
    if (max && p.level > max) add({ id: `power-level-${p.uid}`, code: 'power-level', other: p.uid, severity: 'error', step: 'virtues', ref: POWER_KINDS[p.kind].ref, message: `${p.name || 'A power'}: ${POWER_KINDS[p.kind].label} powers cannot be above level ${max}.` });
  }

  const lastAgingYear = c.age - 1;
  const agedThrough = c.creation.agedThrough ?? d.agingStartAge - 1;
  if (creating && lastAgingYear >= d.agingStartAge && agedThrough < lastAgingYear) {
    add({
      id: 'aging', severity: 'warning', step: 'basics', ref: 'DE p.50',
      message: `Characters older than ${d.agingStartAge} make an aging roll for each year before play: ages ${Math.max(d.agingStartAge, agedThrough + 1)}–${lastAgingYear} still to roll.`,
    });
  }

  return issues;
}

export function summarize(issues: Issue[]) {
  return {
    errors: issues.filter((i) => i.severity === 'error').length,
    warnings: issues.filter((i) => i.severity === 'warning').length,
    infos: issues.filter((i) => i.severity === 'info').length,
  };
}

export type { Character };

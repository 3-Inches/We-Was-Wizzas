// Hermetic Projects: what its chapters add to the lab and the bestiary's ailments that the extracted
// lists lack: the volcanic laboratory's Features, Virtues and Flaws (Chapter Two), two shape and
// material bonuses, and the diseases of a menagerie's beasts (Chapter Seven).

import type { LabFeatureDef, LabVFDef, ShapeMaterialDef } from './types';

const src = (line: number, anchor: string) => ({ book: 'HP', line, anchor });

const lab = (id: string, name: string, kind: 'virtue' | 'flaw', size: LabVFDef['size'], group: LabVFDef['group'], line: number, text: string, modText: string, characteristics: LabVFDef['mods']['characteristics'], specializations: Record<string, number> = {}): LabVFDef => ({
  id, name, kind, size, group, repeatable: false, text, modText, mods: { characteristics, specializations, choicePoints: null, choice: null }, source: src(line, id),
});

// `text` is the book's, word for word (data/quotations.test.ts holds it to the book); `modText` is the
// effects line as the extracted lab Virtues write it.
// The Volcanic Spirit Forge and the Hell Portal are not here: the extraction filed them with the character
// Virtues, and they come to the lab list from there with the book's own words (LAB_ONLY_VF, data/index.ts).
export const HP_LAB_VF: LabVFDef[] = [
  lab('dormant-volcano', 'Dormant Volcano', 'virtue', 'Free', 'Structure', 1185, 'The laboratory is located in a dormant volcano crater.', '+1 Aesthetics; +1 Ig.', { Aesthetics: 1 }, { Ig: 1 }),
  lab('active-volcano', 'Active Volcano', 'flaw', 'Major', 'Structure', 1189, 'The laboratory is located in an active volcanic crater. Note that the Safety, Upkeep, and Health factors here assume that this laboratory and the magus are both somehow protected from the catastrophic hazards of being in an active volcano crater.', '+2 Upkeep, −2 Safety, −1 Health; +1 Experimentation, +3 Ig.', { Upkeep: 2, Safety: -2, Health: -1 }, { Experimentation: 1, Ig: 3 }),
  lab('mineral-bath', 'Mineral Bath', 'virtue', 'Minor', 'Outfittings', 1193, 'The laboratory contains a mineral bath that is heated by a volcanic source. The magus takes frequent baths while contemplating his work.', '+2 Health, −1 Safety; +1 Aq, +1 Longevity Rituals.', { Health: 2, Safety: -1 }, { Aq: 1, 'Longevity Rituals': 1 }),
];

const feature = (id: string, name: string, line: number, text: string, specializations: string[]): LabFeatureDef => ({ id, name, text, specializations, source: src(line, id) });

/** Greater (Major) or Lesser (Minor) Features: a volcanic laboratory’s, with the book's words. */
export const HP_LAB_FEATURES: LabFeatureDef[] = [
  feature('fumes', 'Fumes', 1175, 'A sphere of glass rests on plinth in the laboratory. Trapped in the sphere are swirling, noxious vapors captured from a volcanic vent.', ['Pe', 'Au', 'Ig']),
  feature('pool-of-lava', 'Pool of Lava', 1177, 'The laboratory is either built to enclose a pool of lava or a specially constructed cauldron keeps a sample of lava hot and molten.', ['Ig', 'Te']),
  feature('thermal-spring', 'Thermal Spring', 1181, 'A volcanically heated spring bubbles up from the center of the laboratory.', ['Cr', 'Aq', 'Ig']),
  feature('volcanic-rock', 'Volcanic Rock', 1183, 'In the center of the laboratory is a huge slab of volcanic rock.', ['Mu', 'Ig', 'Te']),
];

export const HP_SHAPE_MATERIAL: ShapeMaterialDef[] = [
  { id: 'volcano', name: 'Volcano', bonuses: [{ bonus: 5, effect: 'volcanoes' }] },
  { id: 'manticore-teeth', name: 'Manticore Teeth', bonuses: [{ bonus: 4, effect: 'ferocity' }, { bonus: 5, effect: 'swiftness' }] },
];

/** The diseases of a menagerie's beasts (treated with Animal Handling, not Medicine). Rabies is in Art & Academe already. */
export const HP_DISEASES = [
  { id: 'hp-gingivitis', name: 'Gingivitis (animals)', stage: 'Minor' as const, humor: 'Sanguine', severity: 7, stable: 6, improve: 12, interval: 'Month' as const, cause: 'Too much stored grain and not enough living grass, common in large herbivores. Untreated, the teeth are lost.', symptoms: 'Swollen gums, odorous breath, loose teeth.', source: { book: 'HP', line: 5732 } },
  { id: 'hp-hoof-and-mouth', name: 'Hoof and Mouth (animals)', stage: 'Minor' as const, humor: 'Phlegmatic', severity: 9, stable: 4, improve: 18, interval: 'Week' as const, cause: 'Spreads quickly through a herd, mostly cows, sheep and goats; not fatal, but hard to cure, and it lowers milk.', symptoms: 'Lesions on the hoof and ulcers in the mouth.', source: { book: 'HP', line: 5741 } },
  { id: 'hp-spavin', name: 'Spavin (animals)', stage: 'Minor' as const, humor: 'Melancholic', severity: 12, stable: 12, improve: 18, interval: 'Season' as const, cause: 'The cartilage of a quadruped’s joints hardens.', symptoms: 'Hard to diagnose: at most a joint swells, over a long time.', source: { book: 'HP', line: 5757 } },
];

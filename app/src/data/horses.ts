// Horses as mounts (Lords of Men, Horses, line 2332; the templates from line 2344). The core book's
// two horses (DE, Bestiary: Mundane Beasts) are read from MUNDANE_BEASTS, for a saga without Lords of Men.

import { MUNDANE_BEASTS } from './beasts';

export interface HorseDef {
  id: string;
  name: string;
  book: 'LoM' | 'DE';
  line: number;
  /** Cun, Per, Pre, Com, Str, Sta, Dex, Qik */
  characteristics: Record<string, number>;
  size: number;
  soak: number;
  /** the book prints no Soak; Stamina stands for it, as it does in every horse that has one */
  soakWorkedOut?: boolean;
  abilities: { athletics: number; awareness: number; brawl: number };
  /** Confidence Score and Points, where printed */
  confidence?: [number, number];
  virtues: string;
  /** trained for battle (LoM line 5406): 'ride3' when the rider needs Ride 3 or more to control it in combat */
  trained: boolean | 'ride3';
  /** its hooves, as printed; none for a horse that does not fight */
  hooves?: { init: number; atk: number; dfn: number; dam: number };
  price: string;
}

const lom = (h: Omit<HorseDef, 'book'>): HorseDef => ({ ...h, book: 'LoM' });

/** Lords of Men's horse templates, each as printed. */
export const LOM_HORSES: HorseDef[] = [
  lom({
    id: 'destrier',
    name: 'Destrier (noble warhorse)',
    line: 2348,
    characteristics: { Cun: -2, Per: 1, Pre: 1, Com: -4, Str: 6, Sta: 3, Dex: 1, Qik: 0 },
    size: 3,
    soak: 3,
    abilities: { athletics: 5, awareness: 2, brawl: 3 },
    confidence: [1, 3],
    virtues: 'Ferocity (when ridden in battle), Improved Characteristics x 2, Long-Winded, Proud (minor)',
    trained: true,
    hooves: { init: 2, atk: 7, dfn: 7, dam: 7 },
    price: '£50 to £140',
  }),
  lom({
    id: 'courser',
    name: 'Courser (warhorse)',
    line: 2376,
    characteristics: { Cun: -2, Per: 0, Pre: 0, Com: -4, Str: 4, Sta: 3, Dex: 1, Qik: 0 },
    size: 2,
    soak: 3,
    abilities: { athletics: 5, awareness: 2, brawl: 3 },
    confidence: [1, 3],
    virtues: 'Ferocity (when ridden in battle), Improved Characteristics, Long-Winded, Proud (minor)',
    trained: true,
    hooves: { init: 2, atk: 7, dfn: 7, dam: 5 },
    price: '£10 to £20, £16 on average',
  }),
  // "retains the combat training of the courser; such horses lack Ferocity and Confidence" (line 2402)
  lom({
    id: 'rouncey',
    name: 'Rouncey (utility warhorse)',
    line: 2402,
    characteristics: { Cun: -2, Per: 0, Pre: 0, Com: -4, Str: 4, Sta: 3, Dex: 1, Qik: 0 },
    size: 2,
    soak: 3,
    abilities: { athletics: 5, awareness: 2, brawl: 3 },
    virtues: 'Improved Characteristics, Long-Winded, Proud (minor)',
    trained: true,
    hooves: { init: 2, atk: 7, dfn: 7, dam: 5 },
    price: '£5 to £10',
  }),
  lom({
    id: 'palfrey',
    name: 'Palfrey or jennet (riding horse)',
    line: 2404,
    characteristics: { Cun: -2, Per: -1, Pre: 0, Com: -4, Str: 4, Sta: 3, Dex: 1, Qik: 1 },
    size: 2,
    soak: 3,
    abilities: { athletics: 5, awareness: 2, brawl: 1 },
    virtues: 'Improved Characteristics, Long-Winded',
    // "capable of … being controlled in combat by anyone with a Ride Ability of 3 or more" (line 2428)
    trained: 'ride3',
    hooves: { init: 3, atk: 5, dfn: 6, dam: 5 },
    price: 'about £2',
  }),
  lom({
    id: 'hackney',
    name: 'Hackney (draught horse)',
    line: 2430,
    characteristics: { Cun: -3, Per: -1, Pre: 0, Com: -4, Str: 6, Sta: 4, Dex: 1, Qik: -2 },
    size: 3,
    soak: 4,
    soakWorkedOut: true,
    abilities: { athletics: 3, awareness: 2, brawl: 1 },
    virtues: 'Long-Winded, Noncombatant',
    trained: false,
    price: 'a pair for about £1',
  }),
  lom({
    id: 'pony',
    name: 'Working pony (fell or Icelandic)',
    line: 2450,
    characteristics: { Cun: -2, Per: 1, Pre: 0, Com: -4, Str: 2, Sta: 3, Dex: 2, Qik: 0 },
    size: 1,
    soak: 3,
    abilities: { athletics: 0, awareness: 2, brawl: 0 },
    virtues: 'Improved Characteristics, Long-Winded, Perfect Balance, Noncombatant',
    trained: false,
    price: 'about £1',
  }),
];

const score = (text: string, name: string): number => Number(new RegExp(`${name} (\\d+)`).exec(text)?.[1] ?? 0);

/** The core book's courser and destrier, from the bestiary. Its courser is a Non-combatant, so untrained for battle, but its Hooves are printed all the same (DE line 18238). */
export const DE_HORSES: HorseDef[] = MUNDANE_BEASTS.filter((b) => b.id.startsWith('horse-')).map((b) => {
  const hooves = b.combat.find((x) => /hoof|hooves/i.test(x.name)) ?? b.combat[0];
  const noncombatant = /non-?combatant/i.test(b.virtues);
  return {
    id: b.id,
    name: `${b.name} (core book)`,
    book: 'DE',
    line: b.line,
    characteristics: b.characteristics,
    size: b.size,
    soak: b.soak,
    abilities: { athletics: score(b.abilities, 'Athletics'), awareness: score(b.abilities, 'Awareness'), brawl: score(b.abilities, 'Brawl') },
    virtues: b.virtues,
    trained: !noncombatant,
    hooves: !hooves ? undefined : { init: hooves.init, atk: hooves.attack, dfn: hooves.defense, dam: hooves.damage ?? 0 },
    price: '',
  };
});

export const HORSES: HorseDef[] = [...LOM_HORSES, ...DE_HORSES];

export function horseById(id: string | undefined): HorseDef | undefined {
  return id ? HORSES.find((h) => h.id === id) : undefined;
}

/** The horses a saga offers: Lords of Men's templates when the book is in the saga, else the core book's two. */
export function horsesFor(lomOn: boolean): HorseDef[] {
  return lomOn ? LOM_HORSES : DE_HORSES;
}

// The Virtues and Flaws that may be taken more than once. "A Virtue or Flaw may be taken more than once only
// if the description explicitly allows it. Most Virtues and Flaws may only be taken once." (DE line 2898)
//
// This is the one list: a Virtue is repeatable when it is here (data/index.ts), and the rules check
// (engine/character/vfRepeats.ts) holds each copy to what its line says. Each entry quotes the line of the
// Virtue's own description (its book is the Virtue's `source`).
//
// `differ`: each copy must make another choice: the book allows it again only for a different one, named
//   here for the message ("Ability", "Form").
// `most`: no more copies than this in all. `mostSame`: no more copies than this with the same choice.
// `perSupernatural`: no more copies than the Supernatural Virtues the character holds that it can apply to
//   (engine/character/vfRepeats.ts says which). `laterSize`: each copy after the first is taken at this size.
// `half`: the copies can be no more than half of the character's Virtues, by points (vfRepeats.ts says why).
//
// A choice is compared as typed but for case and spaces at its ends, and by the id an Ability, Art or Form
// it names stands for ("Brawl" and "brawl" are one Ability; "Creo" and "Cr" one Art).

export interface Repeat {
  differ?: string;
  most?: number;
  mostSame?: number;
  perSupernatural?: boolean;
  laterSize?: 'Minor';
  half?: boolean;
}

export const REPEATS: Record<string, Repeat> = {
  // ------------------------------------------------------------------ the core rules
  'affinity-with-ability': { differ: 'Ability' }, // "You may only take this Virtue once for a given Ability, but may take it again for different Abilities."
  'affinity-with-art': { differ: 'Art', most: 2 }, // "You may take this Virtue twice, for two different Arts."
  'careless-with-ability-flaw': { differ: 'Ability' }, // "each time, it applies to a different Ability"
  // DE is silent, but a Fifth Edition book's own magus takes it for two Forms: "Deficient Form (Animal),
  // Deficient Form (Ignem)" (GotF line 2185)
  'deficient-form-flaw': { differ: 'Form' },
  'demonic-might': { half: true }, // "more than once, though it can account for no more than half of the character's total Virtues"
  'demonic-powers': { half: true }, // the same
  'deteriorating-power-flaw': {}, // "more than once, if the character has more than one Power"
  // "multiple times, once for each appropriate Supernatural Virtue that the character possesses, but in each
  // subsequent instance as a Minor Flaw rather than a Major one" (DE line 6180). Which Virtue each copy is
  // for is not kept, so the copies are counted against the Virtues it could be for
  'false-power-flaw': { perSupernatural: true, laterSize: 'Minor' },
  'extractor-of-form-vis': { differ: 'Form' }, // "multiple times (once for each Form)"
  'flawed-parma-magica-flaw': { differ: 'Form' }, // "more than once for different Forms"
  'focus-power': {}, // "more than once, and the points gained may be combined"
  // "to acquire expertise in a different category of spells … align it to the same Realm as before or pick a
  // different one": the choice kept is the Realm Lore, which may be the same
  'folk-magic': {},
  'great-characteristic': { mostSame: 2 }, // "twice for the same Characteristic, and for more than one Characteristic"
  'greater-immunity': { differ: 'immunity' }, // "with a different immunity each time"
  'greater-power': {}, // "more than once, and the levels added together"
  'improved-characteristics': {}, // "multiple times"
  'incompatible-arts-flaw': { differ: 'combination' }, // "repeatedly with different combinations"
  'learn-ability-from-mistakes': { differ: 'Ability' }, // "several times, once for each Ability chosen"
  'lesser-power': {}, // "more than once, and the levels added together"
  'limited-magic-resistance-flaw': { differ: 'Form' }, // "multiple times, for multiple Forms"
  'magic-items': {}, // "you may take it more than once"
  'master-of-form-creatures': { differ: 'Form' }, // "multiple times, once for each Form"
  'mastered-spells': {}, // "multiple times"
  'mentored-by-demons': {}, // "multiple times, and gain 50 further experience points each time"
  'minor-enchantments': {}, // "more than once: add the total levels together"
  'necessary-realm-aura-for-ability-flaw': { differ: 'Ability' }, // "A character may take this Flaw once for any particular Ability."
  'performance-magic': { differ: 'Ability' }, // "There are distinct Virtues for each possible Ability"
  'personal-power': {}, // "more than once, and the levels added together"
  'poor-characteristic-flaw': { mostSame: 2 }, // "twice for a single Characteristic, lowering it to —5, and multiple times for different Characteristics"
  'potent-magic': { differ: 'field' }, // "a maga may have more than one area of Potent Magic"
  'puissant-ability': { differ: 'Ability' }, // "You may only take this Virtue once for a given Ability, but may take it more than once for different Abilities."
  'puissant-art': { differ: 'Art', most: 2 }, // "You may take this Virtue twice, for two different Arts."
  'quiet-magic': { most: 2 }, // "You may take this Virtue twice"
  'restricted-power-flaw': { differ: 'power' }, // "once for each power the character possesses"
  'ritual-power': {}, // "more than once, and the levels added together"
  'slow-power-flaw': { differ: 'power' }, // "not more than once for a single power"
  // "each time specifying a different social group": the character records no group, so the copies are not
  // checked against one another
  'social-contacts': {},
  // "you only gain a +3 bonus even if more than one set of circumstances applies"
  'special-circumstances': {},
  'strong-angelic-heritage': {}, // "multiple times"
  'student-of-realm': { differ: 'realm' }, // "multiple times, for a different realm each time"
  'true-faith': {}, // each True Faith Score above 1 is another Major Virtue (RoP: The Divine, Increased Faith)
  // "more than once, if the character has more than one power, but it only applies once to a single power":
  // the character records no power it applies to, so the copies are not checked against the powers
  'variable-power': {},
  'vulnerable-casting-flaw': {}, // "more than once, losing 1 extra Fatigue level for each level of this Flaw"
  'vulnerable-magic-flaw': { differ: 'condition' }, // "so long as a different condition is specified for each"
  'ways-of-the-land': { differ: 'terrain' }, // "multiple times, for different types of terrain"
  'weak-characteristics-flaw': { most: 2 }, // "You may take this Flaw twice"
  'withstand-casting': {}, // "more than once, and withstand 1 Fatigue level for each level of the Virtue"

  // ------------------------------------------------------------------ the other books
  'hyperborean-hymnist': {}, // AM, "You may choose this Virtue multiple times to have your character know other hymns."
  'heroes-birthright': {}, // HoH: TL, "more than once to indicate a more powerful birthright"
  'mythic-characteristic': { differ: 'Characteristic' }, // HoH: TL, "more than once, though not for the same Characteristic"
  'elemental-affinity': { differ: 'Ability' }, // HMRE, "as long as a different Ability is chosen each time"
  // HMRE, "up to three times, to indicate that the character can control multiple types of elemental targets"
  'type-controlling': { differ: 'type', most: 3 },
  'type-divining': { differ: 'type', most: 3 },
  'type-refining': { differ: 'type', most: 3 },
  'type-summoning': { differ: 'type', most: 3 },
  'vulnerable-to-form-flaw': { differ: 'Form', most: 4 }, // HMRE, "up to four times, as long as a different Form is chosen each time"
  'well-trained-gruagach': {}, // HMRE, "multiple times"
  'poorly-trained-gruagach-flaw': {}, // HMRE, "multiple times, but may not reduce the gained experience to 0"
  'skilled-master': {}, // HMRE, "multiple times"
  'poorly-trained-magician-flaw': {}, // HMRE, "multiple times, but may not reduce the available experience points to zero"
  'deft-rune': { differ: 'rune' }, // HMRE, "more than once, each time with a different rune"
  'mastered-rune': { differ: 'rune' }, // HMRE, "more than once, each time with a different rune"
  'secret-runes': { most: 2 }, // HMRE, "twice to eliminate the penalty altogether"
  'flawed-folk-witch-gift-opening': { differ: 'Supernatural Ability' }, // HMRE, "each time for a different Supernatural Ability"
  'well-trained-folk-witch': {}, // HMRE, "several times"
  'essential-virtue': { differ: 'Essential Trait' }, // RoP: M, "so long as you choose a different Essential Trait each time"
  'essential-flaw-flaw': { differ: 'Characteristic' }, // RoP: M, "only affecting a different Characteristic each time"
  'faerie-antipathy-flaw': {}, // RoP: F, "more than once"
  'faerie-sympathy': {}, // RoP: F, "more than once"
  'improved-soak': {}, // RoP: F, "more than once"
  'reduced-soak-flaw': {}, // RoP: F, "multiple times"
  'improved-powers': {}, // RoP: F, "more than once"
  'reduced-power-flaw': {}, // RoP: F, "more than once, but the activation cost for a power may not exceed the character's Might Score"
  'freshly-sprung-flaw': {}, // RoP: F, "more than once, but players cannot select this Flaw unless the character has at least 50 pretense points to lose"
  'greater-infernal-power': {}, // RoP: I, "more than once, each for a different Power"
  'lesser-infernal-power': {}, // RoP: I, the same
  'infernal-blessing': {}, // RoP: I, "more than once, and the total number of levels may be added together"
  'artistic-renown': { most: 2 }, // A&A, "Characters may take this Virtue twice"
  'mythic-farrier': { most: 2 }, // Grogs, "You may take this Virtue twice, but no more."
  'hyperborean-relic': {}, // Ancient Magic, "multiple times to increase the number of levels of Powers the relic has"
  'knowledge-of-true-names': {}, // "more than once to gain additional experience points to spend on True Names"
  'slave-owner': {}, // GotF, "multiple times"
};

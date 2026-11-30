// No practice character holds a Virtue or Flaw more often than the rules check allows (Batch J): the
// practice sagas in scripts/qa/fixtures/, and the owner's saga as `QA_LIVING=all QA_OPTIONAL=all npm run
// qa:saga` makes it. Ida, the gruagach saga's monk, once held the Regular Flaw twice: the saga generator
// added it to a Quick build that had drawn it already. Six monks it had added to a Quick build that had not
// went over the Flaw points; each now holds the Rule in place of one Minor Flaw (Batch J review).

import { describe, expect, it } from 'vitest';
import { buildGameData } from '../../data';
import { tribunalBook } from '../../data/livingCovenants';
import { deriveCharacter } from '../character/derive';
import { validateCharacter } from '../character/validate';
import type { SagaState } from '../time';
import { DEFAULT_HOUSE_RULES, type Character } from '../types';
import { buildTestSaga } from './sagaFixture';

const data = buildGameData();
const fixtures = import.meta.glob('../../../scripts/qa/fixtures/*.saga.json', { eager: true, import: 'default' }) as Record<string, SagaState>;

/** Each character's errors of the kinds asked for, as "file: name: message". */
function errors(where: string, chars: Character[], rules = DEFAULT_HOUSE_RULES, codes: string[]): string[] {
  return chars.flatMap((c) => validateCharacter(deriveCharacter(c, data, rules), data, rules)
    .filter((i) => i.severity === 'error' && codes.includes(i.code ?? i.id))
    .map((i) => `${where}: ${c.name}: ${i.message}`));
}

describe('no practice character takes a Virtue or Flaw more often than the book allows', () => {
  it('in every practice saga', () => {
    expect(Object.keys(fixtures).length).toBeGreaterThanOrEqual(7);
    expect(Object.entries(fixtures).flatMap(([f, s]) => errors(f.split('/').pop()!, s.characters, s.saga.houseRules, ['dup', 'size']))).toEqual([]);
  });
  it('nor the monk the saga generator puts under a Rule over the Flaw points (the same line added it)', () => {
    expect(Object.entries(fixtures).flatMap(([f, s]) => errors(f.split('/').pop()!, s.characters.filter((c) => c.virtues.some((v) => v.defId === 'regular-flaw')), s.saga.houseRules, ['max-flaws', 'max-minor-flaws']))).toEqual([]);
  });
  it('and each practice saga\'s monk keeps the Rule, once: the Regular Flaw makes worship take a free season (seasons.ts)', () => {
    // the generator's fifth character, after three magi and the physician (sagaFixture.ts, monkUnderRule)
    expect(Object.entries(fixtures).map(([f, s]) => [f.split('/').pop(), s.characters[4].virtues.filter((v) => v.defId === 'regular-flaw').length])
      .filter(([, n]) => n !== 1)).toEqual([]);
  });
  it('in the owner\'s saga, as `npm run qa:saga` makes it; its monk holds the Regular Flaw once, within the Flaw points', () => {
    const st = buildTestSaga(data, { seed: 7, seasons: 8, name: 'QA saga 7', living: tribunalBook('Rhine')!.covenants.map((c) => c.id), allOptional: true });
    expect(errors('owner', st.characters, st.saga.houseRules, ['dup', 'size', 'max-flaws', 'max-minor-flaws'])).toEqual([]);
    const abbey = st.covenants.find((c) => c.name === 'St. Test Abbey')!;
    const monk = st.characters.find((c) => c.covenantId === abbey.id)!;
    expect(monk.virtues.filter((v) => v.defId === 'regular-flaw').length).toBe(1);
  }, 60_000);
});

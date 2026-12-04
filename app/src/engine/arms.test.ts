// Lords of Men's Supplement: Arms & Armor (LoM line 5858): the tables as printed, and the rules.
import { describe, expect, it } from 'vitest';
import { buildGameData, type WeaponDef } from '../data';
import { LOM_DIFFERS, lomWeaponId } from '../data/arms';
import lomJson from '../data/generated/armsLoM.json';
import { armorOf, attackQuality, breakageEase, canStone, clashLevels, clashLoser, damageModifier, damageTotal, defenseQuality, extrasFor, helmetOf, noHelmetDice, offeredArmor, offeredWeapons, otherEndPenalty, untrainedDice, weaponNotes, weaponQuality, shieldQuality } from './arms';
import { allCombatLines, combatLine } from './combat';
import { ensureAbility, newCharacter } from './character/factory';
import { deriveCharacter } from './character/derive';
import { ownedItems, giveItem } from './possessions';
import { DEFAULT_HOUSE_RULES, type Character } from './types';

const data = buildGameData();
const w = (id: string) => data.weaponById.get(id)!;
const BOOK: string[] = Object.values(import.meta.glob<string>('../../../reviewed/Ars Magica 5e - Lords of Men.md', { query: '?raw', import: 'default', eager: true }))[0].split('\n');

/** The rows of the blockquoted table under a heading, read from the book itself. */
function bookTable(heading: string): string[][] {
  let i = BOOK.findIndex((l) => l.startsWith(heading));
  while (!BOOK[i].replace(/^>\s?/, '').startsWith('|')) i++;
  i += 2;
  const rows: string[][] = [];
  for (; BOOK[i]?.replace(/^>\s?/, '').startsWith('|'); i++) rows.push(BOOK[i].replace(/^>\s?/, '').trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim()));
  return rows;
}
const num = (v: string) => (v === 'n/a' ? null : Number(v.replace(/\\\*|\*/g, '').replace('+', '').replace('–', '-')));

describe('the weapon tables (LoM lines 5902, 5947)', () => {
  const rows = [
    ...bookTable('> ## Melee Weapon Table').map((r) => ({ kind: 'melee' as const, r, stats: { init: r[2], atk: r[3], dfn: r[4], dam: r[5], str: r[6], load: r[7] } })),
    ...bookTable('> ## Missile Weapon Table').map((r) => ({ kind: 'missile' as const, r, stats: { init: r[2], atk: r[3], dfn: r[4], dam: r[5], range: r[6], str: r[7], load: r[8] } })),
  ];
  it('has every row of both tables, with its damage types, damage levels and period', () => {
    expect(rows.length).toBe(47);
    for (const { kind, r } of rows) {
      const def = w(lomWeaponId({ name: r[0].replace(/\\\*|\*/g, '').trim(), kind }));
      expect(def, r[0]).toBeDefined();
      const types = kind === 'melee' ? r[10] : r[11];
      const levels = kind === 'melee' ? r[11] : r[12];
      expect(def.lom!.types.join(','), r[0]).toBe(types === 'n/a' ? '' : types.replace(/\s/g, ''));
      expect(def.lom!.damageLevels, r[0]).toBe(num(levels));
    }
  });
  it("keeps the book's numbers for its new weapons, and the core book's where both print one", () => {
    const differs = new Set<string>();
    for (const { kind, r, stats } of rows) {
      const def = w(lomWeaponId({ name: r[0].replace(/\\\*|\*/g, '').trim(), kind }));
      for (const [k, v] of Object.entries(stats)) {
        const printed = num(v);
        const ours = (def as unknown as Record<string, number | null>)[k];
        // where Lords of Men prints n/a the core book prints 0 (a shield's Initiative, Attack and Damage, a fist's Load)
        if (printed === null && ours === 0) continue;
        if (ours !== printed) differs.add(def.id);
        if (def.book === 'LoM') expect(ours, `${r[0]} ${k}`).toBe(printed);
      }
      const cost = kind === 'melee' ? r[8] : r[9];
      if (def.cost !== cost) differs.add(def.id);
    }
    // where the books differ, the core book stands: and these are all the places they differ
    expect([...differs].sort()).toEqual(Object.keys(LOM_DIFFERS).sort());
    expect(w('cudgel').dam).toBe(7);
  });
  it('names the new weapons by the book, and the bastard sword both ways (LoM line 6021)', () => {
    expect(w('falchion')).toMatchObject({ ability: 'Single Weapon', init: 1, atk: 4, dfn: 1, dam: 4, cost: 'Std.', book: 'LoM' });
    expect(w('falchion').lom!.avail).toBe('Late');
    expect(w('crossbow-missile')).toMatchObject({ ability: 'Bows', crossbow: true, dam: 8, range: 25 });
    expect(w('bow-short-missile').lom!.line).toBeGreaterThan(5947);
    // one hand: a long sword's statistics but "Str and Load remain at +1 and 2"
    expect(w('sword-bastard-one-handed')).toMatchObject({ ability: 'Single Weapon', init: 2, atk: 4, dfn: 1, dam: 6, str: 1, load: 2 });
    expect(w('sword-bastard-two-handed')).toMatchObject({ ability: 'Great Weapon', atk: 5, dfn: 2, dam: 9, str: 1, load: 2 });
  });
  it("offers Lords of Men's weapons and armor only to a saga that uses the book, and still knows them in an old save", () => {
    // buildGameData's [] is the core book alone (the app's "every book" is undefined here: store/hooks.ts)
    const core = buildGameData({ enabledBooks: [] as string[] });
    const noLoM = buildGameData({ enabledBooks: ['CG'] });
    expect(offeredWeapons(noLoM).some((x) => x.id === 'falchion')).toBe(false);
    expect(offeredArmor(noLoM).some((x) => x.book === 'LoM')).toBe(false);
    expect(noLoM.weaponById.get('falchion')).toBeDefined();
    expect(offeredWeapons(buildGameData({ enabledBooks: ['LoM'] })).some((x) => x.id === 'falchion')).toBe(true);
    expect(core.weapons.length).toBe(data.weapons.length);
  });
});

describe('the Expanded Armor Table (LoM line 6077)', () => {
  const eq = (armorId: string, more: Partial<Character['equipment']> = {}): Character['equipment'] => ({ weapons: [], armorId, armorCoverage: 'partial', other: '', ...more });
  it('has every material at every outfitting, as printed', () => {
    const rows = bookTable('> #### Body Armors');
    expect(rows.length).toBe(8);
    for (const r of rows) {
      const a = data.armor.find((x) => x.name === r[0] && x.book === 'LoM')!;
      (['cuirass', 'haubergeon', 'hauberk', 'full'] as const).forEach((o, k) => {
        const p = num(r[1 + 2 * k]);
        expect(a.outfits![o]?.prot ?? null, `${r[0]} ${o}`).toBe(p);
        if (p !== null) expect(a.outfits![o]!.load, `${r[0]} ${o}`).toBe(num(r[2 + 2 * k]));
      });
    }
    const extras = bookTable('> #### Surcoats and Greaves');
    expect(data.armorExtras.map((x) => [x.prot, x.load])).toEqual(extras.map((r) => [num(r[1]), num(r[2])]));
  });
  it("comes out as the core book's chain mail with a gambeson (LoM line 6122: the tables are compatible)", () => {
    // mail hauberk +5 / 2.5 and a gambeson +1 / 1.5: the core book's partial chain mail, +6 / 4 (DE line 22989)
    const t = armorOf(eq('lom-mail', { armorOutfit: 'hauberk', armorExtras: ['gambeson'] }), data)!;
    expect([t.prot, t.load]).toEqual([6, 4]);
    expect([data.armorById.get('chain-mail')!.partialProt, data.armorById.get('chain-mail')!.partialLoad]).toEqual([6, 4]);
  });
  it('keeps fractions to the end, then rounds up', () => {
    // reinforced haubergeon +2.5 / 2.5 and a gambeson +1 / 1.5: 3.5 and 4, so +4 and 4 (rounding each part first gives +4 and 5)
    const t = armorOf(eq('lom-reinforced', { armorOutfit: 'haubergeon', armorExtras: ['gambeson'] }), data)!;
    expect([t.prot, t.load]).toEqual([4, 4]);
    // plate-and-mail jambes, Load 0.5, with a mail cuirass, Load 1.5: Load 2, not 3
    expect(armorOf(eq('lom-mail', { armorOutfit: 'cuirass', armorExtras: ['plate-and-mail-jambes'] }), data)!.load).toBe(2);
  });
  it("with a closed helm, full suits come out as the core book's (LoM line 6122)", () => {
    const full = (id: string, more: Partial<Character['equipment']> = {}) => armorOf(eq(id, { armorCoverage: 'full', armorOutfit: 'full', ...more }), data)!;
    // full mail 7 / 3.5, a gambeson 1 / 1.5, a closed helm 0.5 / 0.5: 8.5 and 5.5, rounded up 9 and 6, as full chain mail
    expect(full('lom-mail', { armorExtras: ['gambeson'] })).toMatchObject({ prot: 9, load: 6 });
    expect(data.armorById.get('chain-mail')).toMatchObject({ fullProt: 9, fullLoad: 6 });
    // full metal scale 6 / 6 and the helm: 7 and 7, as the core book's full metal scale
    expect(full('lom-metal-scale')).toMatchObject({ prot: 7, load: 7 });
    expect(data.armorById.get('metal-scale')).toMatchObject({ fullProt: 7, fullLoad: 7 });
    // without the helm, one short: the helm is what tells the two apart
    expect(full('lom-mail', { armorExtras: ['gambeson'], helmet: 'open' })).toMatchObject({ prot: 8, load: 5 });
    // a closed helm with a partial suit adds to it too; an open helmet, cap or coif adds nothing (LoM line 6130)
    expect(armorOf(eq('lom-reinforced', { armorOutfit: 'cuirass', helmet: 'closed' }), data)).toMatchObject({ prot: 3, load: 3 });
    expect(armorOf(eq('lom-reinforced', { armorOutfit: 'cuirass' }), data)).toMatchObject({ prot: 2, load: 2 });
  });
  it('adds no greaves to full armor, and wears a cuirass where the material has no sleeved coat', () => {
    const full = armorOf(eq('lom-mail', { armorCoverage: 'full', armorOutfit: 'full', armorExtras: ['plate-jambes', 'gambeson'], helmet: 'open' }), data)!;
    expect([full.prot, full.load]).toEqual([8, 5]); // 7 + 1, 3.5 + 1.5; the jambes are left out
    expect(extrasFor(eq('lom-mail', { armorCoverage: 'full' }), data).some((x) => x.greaves)).toBe(false);
    expect(armorOf(eq('lom-plate', { armorOutfit: 'hauberk' }), data)!.outfit).toBe('cuirass'); // plate has no hauberk ("n/a")
    expect(armorOf(eq('lom-mail'), data)!.outfit).toBe('hauberk'); // partial coverage, no outfitting chosen
  });
  it('marks outfittings not in use in 1220, and adds quality to Protection (LoM line 5882)', () => {
    expect(armorOf(eq('lom-plate', { armorCoverage: 'full' }), data)!.period).toBe('Late');
    // "by the early Middle Ages, all-plate harness fell out of use" (LoM line 6074)
    expect(armorOf(eq('lom-plate', { armorOutfit: 'cuirass' }), data)!.period).toBe('Ancient');
    expect(armorOf(eq('lom-plate-and-mail', { armorOutfit: 'cuirass' }), data)!.period).toBe('Late');
    expect(armorOf(eq('lom-mail', { armorOutfit: 'cuirass', armorExtras: ['plate-and-mail-jambes'] }), data)!.period).toBe('Late');
    expect(armorOf(eq('lom-mail'), data)!.period).toBeUndefined();
    expect(armorOf(eq('lom-mail', { armorQuality: 1 }), data)!.prot).toBe(6);
    expect(armorOf(eq('lom-mail', { armorQuality: 3 }), data)!.prot).toBe(8);
    expect(armorOf(eq('lom-mail', { armorQuality: -1 }), data)!.prot).toBe(5);
  });
  it("leaves the core book's armor as it was, and adds no surcoat to it", () => {
    expect(armorOf(eq('chain-mail', { armorCoverage: 'full', armorExtras: ['gambeson'] }), data)).toMatchObject({ prot: 9, load: 6 });
    expect(extrasFor(eq('chain-mail'), data)).toEqual([]);
  });
  it('sets Soak and Load on the sheet', () => {
    const c = newCharacter('grog', 's');
    c.characteristics.Sta = 1;
    c.equipment = eq('lom-mail', { armorOutfit: 'hauberk', armorExtras: ['gambeson'] });
    expect(deriveCharacter(c, data, DEFAULT_HOUSE_RULES).soak).toBe(7);
  });
  it('goes to another character with its outfitting, surcoat and quality', () => {
    const a = newCharacter('grog', 's');
    const b = newCharacter('grog', 's');
    a.equipment = eq('lom-mail', { armorOutfit: 'haubergeon', armorExtras: ['gambeson'], armorQuality: 1, helmet: 'closed' });
    b.equipment.armorExtras = ['plate-jambes'];
    expect(giveItem(a, b, 'armor')).toBeUndefined();
    expect(b.equipment).toMatchObject({ armorId: 'lom-mail', armorOutfit: 'haubergeon', armorExtras: ['gambeson'], armorQuality: 1, helmet: 'closed' });
    expect(a.equipment.armorExtras).toBeUndefined();
    expect(helmetOf(a.equipment)).toBe('none'); // the helmet went with the armor
    expect(ownedItems(b, data).find((x) => x.key === 'armor')).toMatchObject({ name: 'Mail haubergeon', quality: 'superior' });
  });
});

describe('weapons as made (LoM lines 5876-5900)', () => {
  it('stone: −2 Damage, but not below +1', () => {
    expect(damageModifier(w('axe'), 'stone')).toBe(4); // +6
    expect(damageModifier(w('bludgeon'), 'stone')).toBe(1); // +2: −2 would be 0
    expect(damageModifier(w('fist'), 'stone')).toBe(0); // already below +1: unchanged
  });
  it('blunted: −3 Damage, below zero if so, and only for a slashing or piercing weapon', () => {
    expect(damageModifier(w('dagger'), 'blunted')).toBe(0); // +3
    expect(damageModifier(w('knife'), 'blunted')).toBe(-1); // +2
    expect(damageModifier(w('mace'), 'blunted')).toBe(8); // crushing only
  });
  it('a crossbow: Strength does not add to Damage (LoM line 5987)', () => {
    expect(damageTotal(2, w('crossbow-missile'))).toBe(8);
    expect(damageTotal(2, w('bow-long-missile'))).toBe(10);
  });
  it('quality: superior +1 Attack, a superior shield +1 Defense, excellent its bonus to both', () => {
    expect(weaponQuality(1)).toEqual({ atk: 1, dfn: 0 });
    expect(weaponQuality(3)).toEqual({ atk: 3, dfn: 3 });
    expect(weaponQuality(-1)).toEqual({ atk: 0, dfn: 0 });
    expect(shieldQuality(1)).toBe(1);
  });
  it('one quality bonus to Defense, the larger (City & Guild line 1943); a shield as the weapon takes its own', () => {
    const sword = w('sword-long');
    expect(defenseQuality(sword, 2, 1, true)).toBe(2); // excellent +2 sword, superior shield: +2, not +3
    expect(defenseQuality(sword, 1, 1, true)).toBe(1); // a superior sword adds nothing to Defense; the shield's +1
    expect(defenseQuality(sword, 3, 1, false)).toBe(3);
    // a superior heater shield used as the weapon: +1 Defense, and no Attack bonus
    expect(defenseQuality(w('shield-heater'), 1)).toBe(1);
    expect(attackQuality(w('shield-heater'), 1)).toBe(0);
    expect(attackQuality(sword, 1)).toBe(1);
  });
  it('offers stone only where it changes Damage, and never for a shield (LoM line 5892)', () => {
    expect(canStone(w('sword-long'))).toBe(true);
    expect(canStone(w('dagger'))).toBe(true); // +2 to +1
    expect(canStone(w('fist'))).toBe(false); // stone leaves +1 or less as it is
    expect(canStone(w('shield-heater'))).toBe(false);
  });
  it("the crossbows' spanning, by the book (LoM lines 5995-5999)", () => {
    expect(weaponNotes(w('crossbow-missile'), 0)[0]).toMatch(/3 rounds/);
    expect(weaponNotes(w('crossbow-missile'), 3)[0]).toMatch(/by hand in 1 round/);
    expect(weaponNotes(w('arbalest-missile'), 1)[0]).toMatch(/4 rounds .* or 5 with block-and-tackle/);
    expect(weaponNotes(w('arbalest-heavy-missile'), 5)[0]).toMatch(/6 rounds/);
    expect(weaponNotes(w('whip'), 0)[0]).toMatch(/Single Weapon/);
    expect(weaponNotes(w('sword-long'), 0)).toEqual([]);
  });
  it('the other end: −1 Attack for the type listed second, nothing for a weapon of one type', () => {
    expect(otherEndPenalty(w('sword-long'), 'P')).toBe(-1); // S, P
    expect(otherEndPenalty(w('sword-long'), 'S')).toBe(0);
    expect(otherEndPenalty(w('spear-long'), 'P')).toBe(0);
  });
});

describe('botch dice', () => {
  it('three extra untrained, none with a single experience point, none with a crossbow (LoM line 5985)', () => {
    expect(untrainedDice(undefined, w('bow-short-missile'))).toBe(3);
    expect(untrainedDice({ effectiveXp: 1, score: 0 }, w('bow-short-missile'))).toBe(0);
    expect(untrainedDice(undefined, w('crossbow-missile'))).toBe(0);
    // Jack-of-All-Trades "suffers no additional botch dice" for an Ability with no score (DE line 4241)
    expect(untrainedDice(undefined, w('bow-short-missile'), true)).toBe(0);
  });
  it('one more on Defense without a helmet, under the option (LoM line 6132)', () => {
    const bare: Character['equipment'] = { weapons: [], armorCoverage: 'none', other: '' };
    expect(noHelmetDice(bare, true)).toBe(1);
    expect(noHelmetDice(bare, false)).toBe(0);
    expect(noHelmetDice({ ...bare, armorId: 'chain-mail', armorCoverage: 'partial' }, true)).toBe(0); // armor comes with a helmet
    expect(noHelmetDice({ ...bare, armorId: 'lom-mail', armorCoverage: 'partial', helmet: 'none' }, true)).toBe(1);
    expect(noHelmetDice({ ...bare, helmet: 'open' }, true)).toBe(0); // a cap without armor
    expect(helmetOf({ ...bare, armorId: 'chain-mail', armorCoverage: 'full' })).toBe('closed'); // DE line 17028
    expect(helmetOf({ ...bare, armorId: 'chain-mail', armorCoverage: 'partial' })).toBe('open');
  });
});

describe('the clash of weapons (LoM line 5965)', () => {
  it('the lower roll checks its weapon at 9, an improvised one at 15', () => {
    expect(clashLoser(8, 10)).toBe('attacker');
    expect(clashLoser(10, 8)).toBe('defender');
    expect(clashLoser(9, 9)).toBe('again');
    expect([breakageEase(false), breakageEase(true)]).toEqual([9, 15]);
  });
  it("has the table's damage levels: a spear one, a shoddy weapon one, a superior sword three", () => {
    expect(clashLevels(w('spear-long'))).toBe(1);
    expect(clashLevels(w('sword-long'))).toBe(2);
    expect(clashLevels(w('sword-long'), -1)).toBe(1);
    expect(clashLevels(w('sword-long'), 1)).toBe(3);
    const c = newCharacter('grog', 's');
    c.equipment.weapons = [{ uid: 'a', weaponId: 'spear-long' }];
    expect(ownedItems(c, data, { clash: true })[0].levels).toBe(1);
    expect(ownedItems(c, data)[0].levels).toBe(2); // without the option, City & Guild's two
  });
});

describe('the combat totals', () => {
  const grog = (weapons: Character['equipment']['weapons'], xp = 5) => {
    const c = newCharacter('grog', 's');
    Object.assign(c.characteristics, { Str: 2, Dex: 1, Qik: 1 });
    if (xp) ensureAbility(c, 'single-weapon', { free: xp });
    c.equipment.weapons = weapons;
    return deriveCharacter(c, data, DEFAULT_HOUSE_RULES);
  };
  it('adds quality, make and the other end to the line', () => {
    const d = grog([]);
    const plain = combatLine(d, w('sword-long'));
    const fine = combatLine(d, w('sword-long'), w('shield-heater'), undefined, { quality: 2, shieldQuality: 1, type: 'P' });
    const shield = combatLine(d, w('sword-long'), w('shield-heater'));
    expect(fine.atk).toBe(plain.atk! + 2 - 1);
    expect(fine.dfn).toBe(shield.dfn + 2); // the sword's +2, not the shield's +1 as well (City & Guild line 1943)
    expect(combatLine(d, w('dagger'), undefined, undefined, { make: 'blunted' }).dam).toBe(2); // Str 2 + 0
    expect(plain.untrainedDice).toBe(0);
    expect(combatLine(grog([], 0), w('sword-long')).untrainedDice).toBe(3);
    const jack = newCharacter('grog', 's');
    jack.virtues.push({ uid: 'j', defId: 'jack-of-all-trades', size: 'minor' } as never);
    expect(combatLine(deriveCharacter(jack, data, DEFAULT_HOUSE_RULES), w('sword-long')).untrainedDice).toBe(0);
  });
  it('leaves an infantry shield off a mounted fighter (LoM line 6019)', () => {
    const d = grog([{ uid: 'a', weaponId: 'sword-long', shieldId: 'shield-infantry' }]);
    const foot = allCombatLines(d, data, { onFoot: true }).at(-1)!;
    const horse = allCombatLines(d, data, { mounted: true }).at(-1)!;
    expect(horse.dfn).toBe(foot.dfn - 4);
    expect(horse.notes[0]).toMatch(/only on foot/);
  });
});

// a weapon with Damage and no Strength minimum is not a crossbow by mistake
it('marks only the three crossbows', () => {
  expect(data.weapons.filter((x: WeaponDef) => x.crossbow).map((x) => x.id).sort()).toEqual(['arbalest-heavy-missile', 'arbalest-missile', 'crossbow-missile']);
  // the extractor's "Strength does not add" rows are those same three
  expect((lomJson as { weapons: { name: string; kind: 'melee' | 'missile'; noStrength?: boolean }[] }).weapons.filter((r) => r.noStrength).map(lomWeaponId).sort()).toEqual(['arbalest-heavy-missile', 'arbalest-missile', 'crossbow-missile']);
});

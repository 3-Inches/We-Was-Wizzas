# Roadmap

What is left to do, in order. Work the first open batch under **Now**.

## How to work this list

- **A batch is one session and one pull request.** It groups items that touch the same pages and files, or small items that together fill a session, so the checks at the end (`CLAUDE.md`, "Check work in this order") run once for all of them. Do its items in the order given. If a batch turns out twice the size expected, finish the first part and write the rest here as the next batch.
- **Mechanical** items have the fix written down, with file and line: follow it, test it against the book's example, and do not redesign. **Judgment** items need decisions about what a player sees: plan first and ask the owner where the choice is theirs, as `CLAUDE.md` says.
- **Fix the kind of fault, not only the case.** The same kinds keep turning up. A card that opens on a disabled button: audit 2's C5, then audit 3's B4. A card drawn in two places: audit 2's C4, then audit 3's B5 and more found in 5.5. Unlog leaving something behind: audit 3's B1, then 5.10 and 5.12. A big file growing: audit 3's C1, then 5.16. Each was fixed case by case, or guarded by a check that missed a road: the Warping guard matched source text and A1 got past it, the sweep never opened the Faith page, and the big-files test let a listed file grow. So when an item is one case of a kind, find every case, and add a check that tests the behavior on every road: a type the compiler enforces, a test, or a QA script that visits every page.
- **When a batch is done,** its pull request takes it out of Now and adds one line to Done. The detail stays in the pull request, whose title starts with the batch's name. A decision of the owner's goes into `owner.md`, under Decided, so it is not lost with the detail.
- **A finding the batch does not fix** goes under Found, with file and line. The lead session puts it into a batch.
- **Standing rules, not items:**
  - When the weekly check opens an issue (**The books have changed upstream**), the next batch takes it in. `tools/books/README.md` has the procedure.
  - A file on the list of big files in `src/quality.test.ts` is split before it grows. The test fails if it grows, so each batch below names the big files it will add to.
  - An audit is due after every five or six systems from the books, or when the owner asks. `audits/README.md` says how. Its findings become batches here.

## Now

### Batch O. *Lords of Men*, part 5: the battle

*Judgment.* M. On N's page. Heroic Endeavors (LoM line 4209) as the player characters' part in a battle: each leads a combat group; Territorial Advantage (line 4215, magic to seize it at line 4244), Weight of Numbers (line 4248), Battlefield Events (line 4262: the event's Maneuver, Size and Enemy as its Ease Factor, lines 4290 to 4320; wounds and attrition, line 4334; the book's example events, line 4344) and the Aftermath of Battle (line 4446). Morale and Discipline (line 5767: disordered and routed groups, rallying, groups with no leader) and Advanced Group Combat (line 5731: accelerated training, the leader's actions), with the core book's combat groups. A season on campaign (line 4082): −1 Living Conditions for each year with a season in a campaigning army, and a Disease Avoidance roll after a whole year (*Art & Academe*), in Resolve. Rolls at the Game Table (owner's point 1). From N: settle whether Weight of Numbers counts the baggage groups (line 4250 measures an army in combat groups; N leaves baggage out of its size, as line 4086 counts ten units against one of baggage; the record keeps both), and apply the Leadership penalty for baggage short (line 4086) to the leaders' totals, which N only shows. Files: N's, and the season planner where a season on campaign is logged. Big files: none expected.

### Batch P. *Lords of Men*, part 6: sieges

*Judgment.* M. Siegecraft (LoM line 4488) on the massed-combat page: the siege's seasons (a siege that lasts a season is a season's work for those in it, so it goes through `useSeasonWork` and the Resolve step), engines, mining, supply and starvation, assault. Files: N's and O's, and the covenant's defenses where it is the one besieged (*Covenants* fortifications, `src/engine/covenant.ts`, a big file: split first).

### Batch Q. *Lords of Men*, part 7: a lord's household

*Judgment.* M. For a companion or covenant with a lord's standing: the Gratitude system (LoM line 520) and what Gratitude buys (the table at line 554), the retinue (line 576), offices (line 734) and vassals (line 893) as records on the character's Society card (`src/ui/character/sheet/SocietyCard.tsx`), the Prudhomme Reputation (line 1220) with the Reputations already kept. Wardship of heirs and widows (lines 961 and 981), the family and marriage (line 580) and agents (line 1071) with it. Pointers, from the reader or the Roleplay page, for what a troupe reads once: Public Power for Women (line 1301), the Comparison of Titles (line 1398), Interference (line 1644), the Hunt (line 2041), Hawking (line 2491), Running an Establishment (line 2535), Romance (line 2688), Patronage (line 2738), the Tournament and its melee (lines 2766 and 2856), the Manor Court (line 3346), the Church on the manor (line 3442), and the Peasantry (line 3584, and the Agricultural Year, line 3920). Big files: none.

## Found

Findings not yet in a batch.

- **The search for the Book of Solomon asks no faith** (Batch H's review). RoP: The Divine, Ars Notoria: "Ars Notoria is part of a mystical Christian tradition and is only available for Christian believers", and its Finding a Text begins "An interested player". `devotionWorks` (`src/engine/devotion.ts` line 56) offers the search to anyone Gifted, or a magus, with Dominion Lore, and a character has no faith recorded to check. The clock makes the search once in a living person's life, "a single season in search of a copy" (the lead's decision in #96: a search every year, at an Ease Factor of 21, took a season a year from nine of the owner's living magi). A faith to check needs a record of one first.
- **The practice sagas' hand-made characters do not pass the rules check** (Batch J, item 3). With the generated monks mended, these are the only rules-check errors left in `scripts/qa/fixtures/`; each is a "who" character in `index.json`, made by hand, by a script not in the repository: elem's Hakim (no Social Status Virtue or Flaw, `status-none`; Virtues and Flaws out of balance, `vf-balance`), faerie's Brigid the Wise (`status-none`, `vf-balance`), faerie's Hob (the faerie's taboo, `vf-balance`), learned's Giacomo, tmre's Tullia and Urbanus, vit's Eirik Svennson (`vf-balance` each), vit's Bálint (`status-none`, `vf-balance`). Make each pass, or record why the book lets them stand (a faerie is not built on points), and add them to `practiceCharacters.test.ts`. The script that made the practice sagas is lost, so they are mended by hand, as Batch J did, until one is in `scripts/qa/`.
- **The creature's Virtue and Flaw Qualities offer what the rules check refuses** (Batch J's review). `src/ui/character/sheet/Creature.tsx`, the realm's Virtues (line 234) and a Quality's choice (line 487), list every General or Supernatural Virtue of the size and add it with `addVirtue`, without `vfProblems` or `vfSizesFor`: a third Demonic Might, or a second False Power at Major, is offered, and the rules check flags it only after. Filter both lists with `vfProblems` and take the size from `vfSizesFor`, as the sheet's own picker does.
- **Smaller points from Batch J's review.** (a) A troupe ruling is recorded under an id that holds the typed choice as typed, so "Runes" and "runes" are two rulings though `choiceKey` makes them one copy. (b) The odds shown beside a roll (`stressChance`) leave a negative Sympathy Trait's botch dice out, though the roll takes them. (c) The picker hides "allow anyway" for a Virtue refused as `taken`, "Nothing to take it for" among them, so a troupe that allows a False Power the book's count refuses has no button there (`VirtuesStep.tsx` line 329). (d) The Great Library's searches for a lab text and an enchantment (`greatLibrary.ts`, `findLabText`, `findEnchantment`) roll their botch dice without Sympathy, as on main. (e) The rules check's message for two copies on one choice names each as typed: an old save's "Creo" and " creo " read "Puissant Creo and Puissant  creo  are one Virtue for one Art".
- **The horse card's hooves leave out the moving horse's Defense** (Batch L's review, 10e). With the option Defensive Bonus for Moving Horses on (LoM line 5518), the blow card adds the gait's bonus when a missile is shot at the horse, but the Defense button on the horse's own card (`src/ui/character/sheet/MountedCombat.tsx`, the Hooves row) does not, having no gait of the round. Give the card's row the gait the combat rolls use, or a note.
- **The Helmets table of *Lords of Men* repeats the surcoat rows** (Batch M). LoM line 6108: under "Helmets" the table is the Surcoat and Greaves table again, so no helmet's Protection or Load is printed, and Complex Armor Design (line 6206 on) has no column for the head. The toolkit's reading: an open helmet, cap or coif adds nothing ("iron caps and mail coifs don't add appreciably to Protection at all", line 6130); a closed helm adds +0.5 and Load 0.5, the figure that makes each full suit come out at the core book's, as line 6122 says the tables do (`CLOSED_HELM`, `src/engine/arms.ts`). Check the printed book or upstream for the real table, and put its numbers in place of ours.
- **Quality that *Lords of Men* does not cover** (Batch M's review). (a) City & Guild's excellent item has a bonus of +1 or more on one feature (C&G line 1957, its worked example at line 2114); Lords of Men's excellent weapon has +2 or more on both Attack and Defense (LoM line 5884), so the quality picker offers no excellent +1. (b) The picker is offered only with *Lords of Men*: a saga with *City & Guild* alone has quality on Possessions' items but not in the combat totals. Settle which book's excellent the combat totals follow when both are used, then offer quality with either.
- **Smaller points from Batch M's review.** (a) Shooting a loaded crossbow is a fast action under the Ready Missiles option (LoM line 5991); the toolkit has no Ready Missiles option to put it in. (b) The blow card (`src/ui/pages/BlowCard.tsx`) has no choice of damage type, so the other end's −1 is on the Combat & perils card only. (c) A clash of weapons is named on the blow card, but the clash's rolls and the damage level it costs are made and recorded by hand on Possessions.
- **`qa:final` borrows a preview server it does not own** (Batch M). `scripts/qa/final.cjs` (line 149) serves `dist/` only when nothing answers on port 4173; in Batch M a `vite preview` started earlier for screenshots was stopped by its background time limit during the tutorials, and every check after it would have run against no server. The run was stopped and started again with no server running. Have `final.cjs` start its own server on a free port, or check the server answers before each check and name it when it does not.
- **Smaller points from Batch N.** (a) A lord who borrows against their income (LoM line 4177) is kept at the wealth they become in the army's record until the troupe marks the loan paid back, and the Massed combat page reads it from there, the Affinity roll's Wealthy and Poor modifiers among it; their sheet's Wealthy Virtue or Poor Flaw is not changed, and the page says so when the army is raised. Settle whether the loan should change the sheet. (b) A lord the storyguide plays with no sheet is known by name, case and spaces at the ends aside: two such lords of one name share their armies' penalties, purse and loan, and a lord renamed (one more space inside the name) is a new lord, with a new roll. (c) The Duke's Wealthy budget is printed "500+" (line 4176); the toolkit takes 500, and the troupe adds more through scutage or a loan. (d) A muster begun and not raised is left on the saga until the lord's next roll or army; it is in an exported saga, and nothing in Resolve names it.
- **`makePractice` takes no seed** (Batch N). It draws a new one each run (`src/ui/tour/actions.ts` line 151), so `tours.test.ts` tests a different practice character each time and a rare build is met only by chance (history, fault 15). Let it take a seed, and have the practice test run a few fixed seeds, one with two Faerie Sympathies among them.

## Next: what the other books add

In the owner's order. Before each, apply principle 11: build what a troupe will use, and point at the rest. The cuts suggested here are the owner's to overrule. **S** is part of a session, so it goes into a batch with others; **M** is a session; **L** is several, and the session that starts one first writes its split here.

Already built: *Hedge Magic*, *Realms of Power: Faerie*, *The Mysteries*, *The Church*, *Hermetic Projects*.

1. ***Lords of Men*.** Split into Batches K to Q (K to N done; O to Q under Now): the manor, mounted combat, arms and armor, raising an army, the battle, sieges, a lord's household, and pointers for the rest.
2. ***Apprentices*.** *Judgment.* M. Gifted children: child characters in the builder (apprentices in play are built already), Turbulence as a roll, the stages of maturing, Cantations as a spell list, the schools.
3. ***Ancient Magic*.** *Judgment.* L. Each lost tradition as a Breakthrough to research, with its book's Insight sources (original research is built); Defixio and Hyperborean hymns as magic to use. Point at the rest until a saga wants it.
4. ***Realms of Power: The Infernal*.** *Judgment.* L. Copy the shape of the Faith page. The Maleficia (RoP_I line 5032), the three Goetic Arts not yet built (line 5807), infernal characters, Infernal Warping and its causes (line 566), possession and exorcism (Church line 1568, RoP_D line 4011).
5. ***The Cradle & the Crescent*** (wip, but placed here in the owner's order). *Judgment.* L. Sahir summoning and binding of jinn; jinn as characters.
6. ***Rival Magic*.** *Judgment.* L or more, one tradition a batch, starting with the one the owner's saga would meet.
7. ***Art & Academe*.** *Judgment.* M. Medicine beyond disease, on the Recovery cards; university study as season activities, and a university's examinations (AA lines 3912 to 4008); experimental philosophy, its ligatures and formulae (AA line 2725 on); Mythic Alchemy (audit 2 left it for this book); mundane astrology; works of art.
8. ***Antagonists* and *Magi of Hermes*** (wip). *Mechanical.* L. About ten opponents and a dozen magi as characters, read by the stat-block reader that built the Rhine magi (`src/engine/character/statBlock.ts`).
9. **Living covenants for Normandy** (*The Lion and the Lily*). *Judgment.* L. Copy the Rhine: `src/data/livingCovenants/`.
10. **Living covenants for Thebes** (*The Sundered Eagle*). L.
11. **Living covenants for Transylvania** (*Against the Dark*). L.
12. **Other Tribunals** (*Lands of the Nile*, *Faith & Flame*, *The Contested Isle*, *Between Sand & Sea*). L each, and only those the owner asks for. The Tribunals covered only by Third or Fourth Edition books are not built.
13. ***Through the Aegis* and *The Living Covenant*** (wip). *Mechanical.* L. Seven covenants to import whole, and about fifteen named covenfolk.
14. **The Tribunal books' hedge traditions.** *Judgment.* M each. Copy the shape of the Hedge magic page. The owner's Rhine first: the Order of Odin and the Exsules (GotF lines 3423 and 3458). Then *Against the Dark*'s storm wizards (AtD line 5505) and vampire hunters with the Hunters' Arts (lines 5741 and 5841); *The Sundered Eagle*'s Katadesmos, Makhai and Diabolai (SE lines 4219 to 4283); Egypt's lector priests (LotN line 2699).
15. **Small additions.** *Judgment.* S each, one batch. Mostly a pointer to the book each (principle 11); the owner decides which to build.
    - *Grogs*: training packages for wealthy and poor grogs (Grogs line 2444) and templates (lines 4311, 4821 and 5005), as choices in the builder or Quick build; animal grogs (line 5087) and beasts as characters (Cov line 3051).
    - *Legends of Hermes*: adapting another cult's Initiation Script (LoH line 2294), temporary laboratories (line 2452), the optional rule for swarms (line 2086).
    - Travel in the Magic realm, and advancement there (RoP_M lines 980 and 1145).
    - Penalties under the Code: fines, determining penalties and seasons of service (HoH_TL lines 1898, 1906 and 1939), for a case judged at Tribunal.

## What "finished" means

The toolkit is finished when all of these are true. The owner may call it finished sooner.

1. **Every system in the Fifth Edition books that a troupe would use at the table more than once in a saga is built,** checked against the book, and can be found (design principles 8, 9 and 11). Anything rarer has a pointer to the book's text.
2. **No audit has open findings** (`audits/`).
3. **The books match upstream,** and the weekly check is quiet.

Out of scope:

- **Third and Fourth Edition books, and third-party books.** They are in the reader on shelves of their own, as setting reference. No rules, characters or covenants are taken from them, even where they are the only source for a Tribunal.
- **Setting, history and story seeds.** They are read in the reader.
- **Adventures** (*Dies Irae*, *Tales of Power* and the like).
- **Books in `wip/`** are optional. Their text is rougher, so anything taken from them needs more checking. Do them last, and only the ready-made characters and covenants.

## Done

One line each, newest first. The pull request has the detail.

**Batch N** (*Lords of Men*, part 4, raising an army):
- A new Game Table page, **Massed combat** (LoM line 4072): raising an army for a lord with a sheet, a covenant or a lord the storyguide plays; vassals by rank and wealth (line 4098), allies from an Affinity roll with the book's modifiers read from the sheet and the saga's armies (lines 4114 and 4149), an ally's forces, mercenaries from the budget, scutage or a loan (lines 4132 to 4195) or a covenant's treasury; the baggage an army needs and the Leadership its shortage costs (line 4086); the army kept on the saga for Batch O, told in the Chronicle; links from a lord's Society card and the covenant's Soldiers card.

**Batch M** (*Lords of Men*, part 3, arms and armor):
- The supplement's weapon and armor tables (LoM line 5858) read beside the core book's, marked with their book: the new weapons, crossbows (on Bows, no Strength to Damage, no untrained botch dice), the bastard sword, damage types and levels, the period each was in use; quality, stone and blunted weapons, untrained use; the expanded armor by material and outfitting, with surcoats and greaves, its fractions summed then rounded up; three options, the other end, the clash of weapons and fighting without a helmet; the equipment editor, the combat rolls, Possessions' damage levels and the reference tables.

**Batch L** (*Lords of Men*, part 2, mounted combat):
- Fighting from horseback on the combat rolls and the blow card (LoM line 5375): the mounted bonus, the trained and untrained horse, the gait, the charge, the lance on foot, a wounded, panicked or fallen horse; the battlefield's situations (line 5555); the horses (line 2344, and the core book's two) as a mount on Possessions, with a card of their own; two options, Shock of the Charge and the moving horse's Defense; the round's optional rules as pointers.

**Batch K** (*Lords of Men*, part 1, #102):
- The book split into Batches K to P; a manor as a covenant's source of income (LoM line 3030): an Agriculture source marked a manor, with the knight service it owes and how it is met (scutage, a mercenary knight, a knight of the mesnie, line 3034), its cost a payment to the liege, spent each year whatever the harvest among the tithes and taxes (*Covenants* line 3791), and said in the Plan, the year's end and the Chronicle; pointers to buying, renting, allods, improving, the manor court and the peasantry; Triamore holds a manorial estate, and the practice saga's covenant a manor owing a knight. The review found, and the batch fixed, the cost first taken from the manor's income (which could leave it below nothing, and the Indebted Hook's interest with it), scutage at its ceiling where England's is two pounds and not levied every year, and a ticked manor left at a Typical source's level.

**Batch J** (four findings from Batch I):
- The clock's own botch rolls (the year's end attendant's care, the aging crisis's Stamina roll) and the society rolls, a blow in combat and the opposed roll take a negative Sympathy Trait's dice, held by a guard on every stress roll in the engine; False Power is held to the Supernatural Virtues it can apply to, each copy after the first Minor, and Demonic Might and Demonic Powers to half the character's Virtues; a typed choice is compared as the rules check compares it, on every road; the saga generator's monk takes the Regular Flaw only as the rules check allows, and six practice sagas' monks hold the Rule in place of a Minor Flaw instead of a second copy; *Hermetic Projects*' laboratory texts are the book's words, checked. The review found, and the batch fixed, holy work's hand-rolled stress dice (golem, Merkavah), a Longevity Ritual that did not carry its holder through a crisis (the year's end and the years aged before play), and False Power applied to Corruption and Chthonic Magic.

**Batch I** (five small findings from Batches G and H, #98):
- A negative Sympathy Trait's botch dice on every botch roll the engine and the cards make for a character, the rolls a card hands to the engine among them, with `sumsBotchDice` widened and a guard for those; one rule for a Virtue or Flaw taken more than once (`data/repeats.ts`, each entry on its book's line), in place of `repeatable` flags and `runeTwice`; the sweep unlogs one lesson of the troupe's to the end and visits their pages after it, which found and fixed a teacher's lessons unlogged out of order (and the review, a drill unlogged for one grog of several); Unlog names an unnamed character by kind and covenant; each laboratory Virtue and Flaw held once.

**Batch H** (the living covenants' people work their tradition's seasons, #96):
- Each season card's work (devotion; the folk witch's kitchen, elemental refining, the gruagach, the vitki and the learned magician's charms; holy work; a mason's building) moved into an engine function the card and the clock both call; the clock works one a year for a living covenant's people, with the card's defaults, and tells it in the Tribunal's news; the Witch Moon's month is one function the card and the clock share; `livingEverySeason.test.ts` holds every season card's kind to the clock, and the Unlog check unlogs each.

**Batch G** (the decided rules, and the checks Batch F left short, #94):
- The owner's five decisions built: a folk witch's vis, and a healing's own, add a die a pawn; a learned charm's realm dice are the entreaty's only; a nightwalker's straying takes a foreign aura's botch dice; Blood of the Nephilim refuses every supernatural bloodline in the data (and the Ríastradh), with one restrictionText that loses neither source's words; a vitki's Affinity and Puissant take a rune (+2: a rune is an Accelerated Ability, "otherwise treated as Abilities in all respects", HMRE line 570, and Eirik's example has Othila 9+2, line 7438; the lead settled it so). The last cards that counted botch dice (the Magic tab, Dice, the combat card, the covenant's ritual) call `castingBotchDice` and `rollBotchDice`, and the guard follows a count named in a card; quotations are checked against the book they name, within a cut's gap; Quick build spends every pool for 57 roles on five seeds; Unlog of one student asks first, naming each, and checks against the whole troupe.

**Batch F** (checks that hold the rules, #92):
- One gate for gaining an Ability on every road; the hedge traditions' "suitable" lists are a preference and the gruagach's a limit, with the five dead ids fixed; every Virtue, Flaw and Ability points at its heading; every string shown as the book's is the book's words, and checked; every season logged is told as its own; botch dice counted in the engines; Blood of the Nephilim refuses Size and the named bloods; one reading of an Ability of a kind (F6, F7); "needs Artes Liberales 1" said once (F9); `tools/books/exceptions.py` for the review. The lead turned Low Self-Esteem away from the Divine tutorial's practice character, whose Entreat otherwise spent its one Faith Point (2 builds in 200).

**Batches D and E** (audit 3 and the Found list, #90):
- A book is read only by one who can read its language, on every road; Read matches a book by its Ability and can begin one; Unlog takes back a lesson's or a lab helper's linked season; Quick build spends every Virtue's pool; the second divination Mystery is Minor; a Virtue on Craft names the kind; Plain keeps the holy pair; a dead link in a book says so; a long tutorial scroll jumps on a phone; one list of the hedge traditions' Virtues; a living person's Witch Moon, Nátt-thel and Calling are rolled as the season ends; a year in Twilight is not aged. Item E2 is in Found.

**Between batches:**
- The reader opens what the books' own links and a search point at: a heading in a sidebar, and in a table its row, not the whole table; a link the book got wrong (ten in the Definitive Edition, listed in `src/ui/bookText.test.ts`) stays put rather than opening the front matter. Step 5's checks are one command (`npm run qa:final`), Vitest no longer fills the disk, and `CLAUDE.md` has Batch C's lessons (#87).

**Audit 3** (`audits/2026-11-18.md`):
- Quick build makes folk witches, gruagachan, learned magicians and vitkir, Gifted and unGifted as the book allows, faerie wizards and Mystery initiates, each passing the rules check; a tradition's own Virtues are drawn only for its members; the tutorials' practice characters are made the ordinary way, with nothing given for practice (5.7, B7, Batch C, #86).
- A botched study from vis teaches nothing; a book begins an Ability; a season that would draw no vis is not offered; the holy first on the Faith page; great projects’ rolls at Game Table › Dice; the card check reaches the last seasons and presses an Initiation and After a story (5.13, 5.11, 5.14, 5.17, 5.8, Batch B, #84).
- Living covenants' magi roll Twilight; a roll already made stands, and Unlog says so; holy work is unlogged whole; and two tests log and unlog every kind of season, by the clock and by pressing each card's buttons (5.9, 5.10, 5.12, Batch A, #83).
- A character's season in full opens on their own work and draws only the cards that apply to them, with a folded line for the rest; `AdvancementTab.tsx` split into a file a card (5.4, #82).
- Nothing on a page is wider than a phone, and the sweep visits every tab, every part of Dice and the practice sagas (5.15, #80).
- The Faith page split into a file a card; 32 more Game Mechanics topics point into the app (5.6, #79).
- Sympathy Traits are kept on the sheet only, and the troupe's list of changes names every field of a character, held there by a typecheck (5.5, #75).
- The Chronicle tells each kind of season's work in words of its own (5.3, #74).
- Only a magus is offered the Arts, and every season and power card opens on something the character can do, checked by `scripts/qa/firstChoice.cjs` (5.2, #72).
- What follows Warping from a season's work waits in Resolve, and Unlog takes it back with the points (5.1, #70).

**Audit 2** (`audits/2026-11-16.md`):
- Tutorials for hedge magic, Faerie and the Mysteries (1.7b, #66); every tutorial step 60 words or fewer, a file a tutorial (1.7, #65).
- The README cut to a page (1.6, #64; the last long one, which says how the systems connect, is `git show 079464b:app/README.md`); the Guide's toolkit page written as steps, its text in data (1.5, #62).
- Great buildings and the menagerie kept on the covenant; a mason's season on Seasons (1.4c, #61).
- What follows Warping waits in Resolve; Sympathy Traits on the Roll page (1.4b, #60).
- The Faith page shows only what applies; the seasons of devotion on Seasons (1.4, #59).
- Hedge magic's and holy work's seasons on Seasons, their vis from the stores (1.3, #58).
- Small fixes to how cards behave (1.2, #55), and the rules fixes (1.1, #54).

**The books:** item effects moved out of the spell catalog (2.3, #57); the books in step with upstream of 16 November 2026, with shelves for earlier editions and third-party books (2.1, #56).

**Before these:** the foundations of this list (`CLAUDE.md`, the design principles, `quality.test.ts`, the QA tools and practice sagas, the book tools, the weekly upstream check); the Guide's pages **Playing the game** and **Running the game**; audit 3, `owner.md` and the integration checklist. Earlier work is in the merged pull requests.

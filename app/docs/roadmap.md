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

### Batch H. The living covenants' people work their tradition's seasons

Batch E's item 2, *Decided by the owner* (`owner.md`, Decided): a living covenant's people work their own tradition's seasons, told in the Tribunal's news. The finding it comes from is the first in Found below; it leaves Found with this batch. *Mechanical*: the decision is made, and the work is to move code, not to design. L: if it runs past a session, finish the devotion search and as many traditions as hold, and write the rest here as the next batch.

1. **The devotion search, in the engine and on the clock.** `DevotionSeasonsCard.tsx` works its season in the card's callbacks. Move that work into an engine function (beside the Ars Notoria's rules in `src/engine/holy.ts`) that the card calls and the clock calls for a living person who has the Virtue, in `runStanding` or `runExtraSeason` (`src/engine/time.ts` lines 116 and 130). Tell it in the Tribunal's news through `seasonTold.ts`. The owner's saga reaches this one: its 11 devotees must log the search on the clock (`QA_LIVING=all QA_OPTIONAL=all npm run qa:saga`, then count).
2. **The hedge traditions' seasons, the same way.** `FolkWitchPart`, `GruagachPart`, `VitkirPart`, `HedgePart` and `ElementalPart` each work a season in the card. Move each into its tradition's engine module and call it from the card and the clock. `livingReactions.ts` already shares the cards' formulas for the Witch Moon, Nátt-thel and the Calling, but writes the Witch Moon's month a second time beside `WitchMoonCard`: share that too. The owner's saga has no living hedge wizard (its "hedge wizards" are ex-Miscellanea magi), so test each with a living person of the tradition built in the test.
3. **The holy and the mason's seasons.** `HolyWorksCard` and `MasonSeasonCard`, the same way.
4. **One test holds it.** As `src/ui/pages/unlogEverySeason.test.tsx` presses every card, a test runs every season card's kind (`seasonCards`) through the clock for a living person who may work it, and finds the season logged and told. A card added later then fails the test until the clock can work it. Unlog of a clock season must still put everyone back (`src/engine/unlogEverySeason.test.ts`).

Big files it touches: check `BIG_FILES` in `src/quality.test.ts` before adding to `time.ts` or a Part, and split first.

## Found

Findings not yet in a batch.

- **The living covenants' people work no hedge, holy, devotion or mason seasons** (Batch E item 2, not built in #90). Decided by the owner (`owner.md`, Decided): they work their tradition's seasons, told in the Tribunal's news. #90 found that in the owner's saga (`QA_LIVING=all QA_OPTIONAL=all npm run qa:saga`) every living person is a Hermetic magus: the "five faerie wizards, three hedge wizards and holy magus" are Merinita and ex-Miscellanea magi. None draws the hedge, holy or mason season card (`seasonCards`), and the 11 who draw devotion have only the Ars Notoria search. The work of those seasons is done in the cards' callbacks (`FolkWitchPart`, `GruagachPart`, `VitkirPart`, `HedgePart`, `ElementalPart`, `HolyWorksCard`, `DevotionSeasonsCard`, `MasonSeasonCard`), not in the engine, so the clock cannot call it. The plan: move each card's season into an engine function that the card and the clock share (`livingReactions.ts` shares the cards' formulas for the Witch Moon, Nátt-thel and Calling, but writes the Witch Moon's month a second time beside `WitchMoonCard`: share that too), starting with the devotion search, the only one the owner's saga reaches. It is a batch of its own, Batch H, after G.

## Next: what the other books add

In the owner's order. Before each, apply principle 11: build what a troupe will use, and point at the rest. The cuts suggested here are the owner's to overrule. **S** is part of a session, so it goes into a batch with others; **M** is a session; **L** is several, and the session that starts one first writes its split here.

Already built: *Hedge Magic*, *Realms of Power: Faerie*, *The Mysteries*, *The Church*, *Hermetic Projects*.

1. ***Lords of Men*.** *Judgment.* L. Build mass combat (battles, battlefield events, sieges) as one Game Table page; mounted combat as modifiers on the Combat page; a manor as a covenant income source, with its peasants, court and tithes (LoM line 3060 on); a lord's retinue, offices and wardship (LoM line 576). Point at hawking, tournaments and law.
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

- **A negative Sympathy Trait's botch dice are added on Dice's Roll and the faerie cards only** (Batch G's review). RoP: Faerie, Sympathy Traits: "a character with an Iron −3 Sympathy Trait would always roll at least three additional botch dice", on every botch roll. `sympathyBotchDice` (`src/engine/faerieWizardry.ts` line 47) is added by `rollBotchDice` on Dice and by `FaeriePart.tsx`, but not by `castingBotchDice` (a faerie wizard who is a Merinita magus casting on the Magic tab), the hedge traditions' cards (`witchBotchDice`, `elementalBotchDice`, `strayBotchDice`, the learned magician's and the vitki's) or the combat card (`CombatTab.tsx`, `rollBotchDice(1, mythic, 0)`). Pass the character's Sympathy into each helper, and widen `sumsBotchDice` in `src/quality.test.ts` to refuse a card that rolls a botch for a character with Sympathy and leaves it out.
- **The same Ability taken twice with Puissant or Affinity is not refused.** `puissant-ability` and `affinity-with-ability` are `repeatable: true` (`src/data/mechanics.ts` line 234), so the rules check (`src/engine/character/validate.ts`, the `seen` loop) lets Puissant (Brawl) be taken twice, each adding its +2. Batch G refuses it only for a rune (`runeTwice`). Refuse a repeat with the same parameter for every repeatable Virtue whose book gives it once an Ability.
- **The sweep never runs an Unlog to the end.** `scripts/qa/sweep.cjs` dismisses each dialog, so Unlog's question is met and cancelled, and no page after an Unlog is visited. Batch G's `src/ui/character/Unlog.test.tsx` presses OK in jsdom; a browser check that accepts one Unlog of a lesson and visits the troupe's pages after would hold it on a phone too.
- **Unlog's question names a linked character with no name as "another character".** The linked seasons' names (`src/engine/unlog.ts` line 289) use the name of each one whose season goes with it; one not yet named reads "It was logged with another character's seasons". Name such a one by their kind and covenant instead (for example "a grog of the covenant").

## Done

One line each, newest first. The pull request has the detail.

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

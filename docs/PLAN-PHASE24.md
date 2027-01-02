# Phase 24: The numbers the game gives you are true

Status: **complete, 2026-12-31 to 2027-01-02** (branch `claude/phase24-next`, on top of Phase 23, which is live as `main` dc262d5). Lead: the Claude session.

**Why this phase.** Phase 23 measured what each upgrade is worth in real fights and found that the region card's Army Power said something else: Muster, the card's favourite, won next to nothing. "Best value" named it most often. So the
numbers a player goes by were put to the test one after the other: what an upgrade is worth, what a General is worth, what an attack's chance is, what a raid's is. Each was measured in real fights first, then the formula (or the thing itself)
was changed, then it was measured again on worlds it had never seen.

## 24A. What Muster is good for
Muster's troops are in the camp when a fight starts. An attack is decided by what an army makes and how strong each troop is, so a level of Muster wins +1.3 attacks in a hundred where Steel wins +7. In a defense its larger militia is as good as
any other upgrade (+10 in a hundred with the Militia Captain). Making the camp fill faster was tried and did not change that. So Muster stays what it is, and says it:
- the War Council: "More troops in your War Camp, and a bigger militia in every region you hold", "+N% camp and militia" (a test holds both to what the upgrade does);
- after a lost attack the tip names Steel or Armour, after a lost defense Fortifications and Muster;
- the coach no longer sends a player who cannot win on to Muster.

## 24B. The region card counts what an army makes
The card (`meta/cardOdds.js`) was written anew: one ratio, Army Power against Region Strength times what the place is worth, and label, chance and surrender all go by it.
- Army Power: the troops an army starts with, those it makes in the time a fight takes, those Levy brings, Firestorm's kills, Bulwark's cover; each troop at attack x defence. A Region's Strength is made the same way.
- The General counts as a whole, by kind and level, not by adding up their passive.
- Every number is fitted to real fights (`tools/labelFit.mjs`). A third of the fights were fought again with the army's upgrades, powers, Boons, Relics and General moved at random (`tools/labelAudit.mjs --shake`): in a campaign everything grows
  together, and only such fights tell what each thing is worth by itself.
- Surrender asks for 5 to 1 from a rival and 15 to 1 from the Free Folk (it was 3 to 1 for all, on another ratio). Tried in campaigns of 8 worlds with 10, 15 and 24 for the Free Folk: the hours per dynasty stay the same (1.06 to 1.2), the
  surrenders go from 3 in the first dynasty to 5 to 9 in the later ones; nobody is ever stuck. Old Alliances (Legacy) brings the Free Folk's 15 down to 10, the Crown of the Reeve (Relic) to 7.

**Two cards.** One card for everybody was fitted first and was wrong about the Free Folk, whichever way it was turned: they never come for you, so what you make meanwhile counts for less, and how good each troop is for far more. So a rival's
region and one of the Free Folk have their own numbers in one shape (`DIFFICULTY.rivals`, `DIFFICULTY.freeFolk`). Fitted to 368,635 fights on 118 worlds, the challenge factors to 286 Dailies and scenarios.

The same four worlds, which neither card had seen, played with the live version and with this one (two players each, every dynasty to the Crown):

| | live version: said / won | now: said / won |
|---|---|---|
| the fights the players chose (1,386 / 1,235) | 90 / 85 | 93 / 93 |
| of these, Fair | 75 / 65 | 75 / 71 |
| of these, against the defensive rival | 89 / 75 | 91 / 86 |
| every region on the frontier (3,409 / 3,445) | 70 / 67 | 67 / 66 |
| how far off on average, per tenth of the scale: chosen / all | 4.9 / 2.6 | 1.0 / 1.4 |

Known and left: at the Throne of Ages (100 fights called Easy: said 94, won 78) a patient player wins nearly all and a hasty one few; the card cannot know which one is playing. The defensive rival's Easy regions are still said 5 too high.

**What each upgrade is said to be worth, and is.** The same 298 fights, each fought again with one upgrade raised for a third of the gold the army had cost (more wins in a hundred, said / won): Levy +20 / +19, Steel +9 / +11, Armour +9 / +10,
Firestorm +8 / +6, Recruitment +6 / +11, Bulwark +2 / +2, Muster +1 / +1, Rally and Forced March 0 / +1, Logistics 0 / +5 (in 75,000 fights of their own its march speed was worth no more than a point or two, so it is left out).
Firestorm was said +13 and won +3 until the card knew that it cannot burn more troops than stand where it falls. That one number helped more on unseen worlds than any other shape that was tried (levels that count less and less; a Firestorm
apart from the army's strength).

**"Best value"** names the upgrade that raises this Army Power most for its gold, so it follows by itself: Muster, its favourite before, is hardly named any more.

Army Power is counted differently, so what an older save remembers of lost attacks compares with nothing now: the card leaves those out (`state.intel` has them under a new name, `beatenAt`) and says nothing rather than something wrong.
The size of the number is as it was early in a dynasty; late it runs up to three times as high.

## 24E. Every General is worth taking along
The same fights, led by the Militia Captain and by each General (1,499 fights the Captain wins half of): more wins in a hundred at level 1 / level 10.

| | before | now |
|---|---|---|
| Gravewarden | +22 / +36 | as before |
| Marshal | +16 / +32 | as before |
| Violet Oracle | +14 / +26 | as before |
| Crimson Champion | +3 / +7 | +20 / +32 |
| Amber Outrider | +4 / +6 | +13 / +22 |
| Admiral (by the sea) | +1 / +3 | +15 / +25 |
| a mercenary | +5 / +12 | as before |

Stronger one-time abilities hardly changed that (a Raid of twice the size, a Charge of twice the strength: a point or two). What decides a fight is how many troops there are and how strong, all through it. So the three weak passives became of
that kind: the Champion gives all your troops +25 % attack in an attack (it was +4 % for squads storming a settlement), the Outrider +20 % troop growth beside the march speed, the Admiral +25 % troop growth by the sea beside the safe lanes.
Abilities, skills and levels are as they were. The card and the battle use the same numbers, and the General it proposes is the one with whom its own chance is best.

## 24D. The odds of a raid are true
The card of a raid and the absences go by `battle/defenseEstimate.js`. Of raids on real realms the Militia Captain was said to hold 69 in a hundred and held 50; in person it said 88 for 75. Now the odds count the troops both sides make until it
is decided, how good they are, Towers and the keep apart from the other settlements, how many settlements there are, and who leads the defense: the Captain, each General by kind and level, or you. Fitted to 66,622 raids on 88 worlds
(`tools/raidAudit.mjs --fit`); on worlds it had not seen every group is within a few points (log loss 0.431 before, 0.386 now). The card shows what was true all along: the Gravewarden (94 in a hundred) and the Marshal (81) hold best, the others 71 to 77.
Absences go by the same odds and stay as gentle as they were (0.3 to 0.75 regions lost in 8 hours, 12 worlds, before and after).

## 24F. A harder fight is worth it
Once the card told the truth, a patient player fought almost nothing but Easy battles: in the fourth dynasty 203 Easy and 1 Fair, 99 in a hundred won (the live version is the same). The game gave no reason to do otherwise: every region paid the same
bounty, and that a Fair win brings a Boon was written nowhere. Boons at a dynasty's end fell from 15.4 / 11.4 / 11.4 / 10.5 (live, dynasties 1 to 4) to 13.8 / 8.9 / 9.4 / 8.3.

- **The bounty goes by the odds at which the attack began:** Fair ×2, Hard ×3, Deadly ×4. Tried on 8 worlds, four dynasties each, in hours of play:

  | extra pay | bold (takes a Fair fight before any Easy one) | patient |
  |---|---|---|
  | none | 1.26 / 1.39 / 1.52 / 1.57 | 1.05 / 1.13 / 1.18 / 1.18 |
  | ×1.5 / 2.25 / 3 | 1.19 / 1.38 / 1.46 / 1.44 | not measured |
  | ×2 / 3 / 4 | 1.10 / 1.28 / 1.41 / 1.31 | 1.07 / 1.11 / 1.15 / 1.19 |

  So the bold road is about as fast for the harness's hands and faster for better ones, with a close fight every time and more Boons; the patient road is as it was.
- **The card says so, beside the risk:** under "Chance to win" stands "Fair odds: bounty doubled, and a Boon". It was first put with the other rewards, and there it lay below the fold on a phone once a region was scouted. "Income" and "Bounty" now come
  before the line of the par time, so that they are seen without scrolling.
- **The victory card** names it again, and the in-game guide has the numbers and says which battles bring a Boon.
- **Sabotage can cost pay:** where a step would change the card's word, its button says the new one ("Then Easy: about 5 in 6", "Then it surrenders").
- A region that yields: "Fight" names the Boon too, where one is to be had.

Nothing of this changes a battle, a world or an old save. Checked by `meta.oddsBounty.test.js` (every rule undone once on a copy: 18 of 18 caught) and in the browser by `--only=marks` (`MARKS_STEPS=9`: the card's words, the victory card and the treasury agree).

## 24G. What the critics stumbled over
Two players of mine (the live version on a phone in short visits; the late first to third dynasty) wrote down what bothered them. What could be reproduced:

- **A continent ended in silence.** The last region fell, by surrender or in battle, and a notice said "X is yours". The hint for Found a Dynasty never came either: any earlier look at the Realm counted as having seen it. Now the map draws back, the land
  glitters, and a card says what was won, what founding gives and whether a Dragon is left (Stay a while, Watch your conquest, Found a Dynasty). Once per continent; a dot on the Realm button stays.
- **A lost fight did not end.** 623 attacks by the bot, each played on for ten minutes at most: 455 came to a point where the player had under 4 % of the enemy's men. 12 of them were won all the same, 99 had no end. Two causes:
  - *The enemy sent two or three men at a time* from the nearest settlement, itself nearly empty, into a last tower's arrows or a camp that grew faster. Now it finishes what it has won (DESIGN 4.6). Written without any delay it took nearly every
    comeback away (12 to 2), and waiting longer hardly helped; what counts is whether the army grows back at all. As built: 139 fights without an end became 122, 123 won became 120, 9 of 12 comebacks are still there.
  - *The enemy had no road* to a settlement of the player's own behind the border. That is no fault of the enemy's, and the player can still march out, so the fight is not ended for them: hint V7 says how it stands.
- **The founding ceremony** said "Bought X. It is yours for every dynasty to come", and its close button takes the choice back. It says "Chosen: X. It is yours for every dynasty to come once you found this one."
- **The report after an absence** named one region as having repelled an attack and as occupied. It is named once: "Kilgard threw back 2 attacks, then fell to ...".
- **The region card did not fit a phone any more** once a region with worse odds was scouted: 24F's new line pushed the commander half out of sight (26 px). On small screens the word for the odds now stands between the two numbers, on one line.

Checked by `app.continent.test.js`, `battle.endings.test.js`, `meta.frontier.test.js`, `ui.hints.test.js`, and in the browser by `--only=whole`, `panels` (`PANELS_ONLY=lessons`: the last settlement), `phase5` and `textaudit`.
29 mutations of the rules were undone one at a time, each seen by its own test. Two stages of `--only=marks` had been stale since 24B: the Marshal, who leads a young realm, is rightly worth nothing against the Free Folk, and the stage's realm bordered
nobody else. It now grows until a rival borders it.

## 24H. Coming back to the game
A phone game is played in short visits. Six things stood in the way of the next one:

- **A battle went on, or went on at once.** Back from another app after a minute, the fight ran from the first frame, before anybody could see where the squads were; a saved battle opened by Continue did the same under a notice "Battle resumed".
  Now it waits: "Paused while you were away", with a Resume button. From 5 s without a picture (`BATTLE_SCENE.awaySec`); a shorter look elsewhere costs nothing. No hint is shown while it waits.
- **An unfinished Daily was easily thrown away.** In the hub "Play" was the gold button and "Resume" a grey one, and Play ended the run without a word. Resume is the gold button and comes first, Play is called "Start over", and it asks.
  The title says it too: "Your Daily waits at 3:12".
- **The gold of an absence had nowhere to go.** The Welcome card said "buys 14 upgrades" and its only button was Collect. From five upgrades on the gold button opens the War Council; Collect stands beside it. (The gold is paid either way.)
- **Nothing on the map said how far the continent is.** The Regions button reads "18/28". The Dragon's Lair does not count, as it does not for founding.
- **The map opened where nothing could be done.** On a wide realm the easiest next region was out of view on Continue: in 287 realms of 12 worlds it was in view 88 % of the time on an upright phone, 74 % sideways, 98 % on a desktop. Now always.
- **The Regions list began with what a player can not choose.** On a phone the regions that can be attacked began 328 px down, under the rivals' leaders. They begin at 124 px now; leaders and your own regions follow.

Checked by `meta.phase9.test.js`, `meta.phase11.test.js`, `ui.lowscreen.test.js` and a section of its own in the browser, `--only=back` (`tools/backChecks.mjs`, `BACK_ONLY=battle|low|desk|daily|scenario|welcome|map`).
Left out on purpose: "1 region to your next dynasty" on the Welcome card, since the bar says it now.
Also mended: Muster's longer words (24A) took a second line, and the War Council of a phone held sideways showed one upgrade fewer; "camp and militia" fits.

## 24I. Choices in the middle game
The second critic's word for dynasties 2 to 4 was "no choice matters": the card always names Levy, the Marshal always leads. Both were measured in whole campaigns before anything was touched.

**"Best value" is honest as it is: nothing changed.** It names Levy in 57 to 66 % of the purchases of dynasties 1 to 3, but by a hair: the other Army cards are worth 82 to 90 % as much for the same gold. The price of a card rises as
it is bought, so the tag moves on by itself. A player who buys something else loses next to nothing.

**The Marshal led 80 to 86 % of the attacks of dynasties 2 to 4, and two things were to blame.** Whoever joined came at level 1, beside a Marshal of level 8 who got all the experience: no champion ever caught up. And all Generals were good at
the same thing. So now:

- **Nobody is more than two levels behind the best** (`GENERALS.joinBelow`): who joins comes at that level with the skills still to pick, and the others learn with the best. What experience they have stays theirs.
- **A rival's former leader knows that rival** (`GENERALS.knows`): +35 % attack for all troops against them, in every dynasty. The card says "Knows them: +35% attack" above the picker, the Generals panel and the recruit's card name the rival.
- **The Oracle is not proposed where no power can be used** (Holy Ground, Iron Will): what they do is make powers come sooner, and there they won no more than the Captain while the card credited them in full.

Whom the card proposes for the regions that can be attacked (14 campaigns of a patient player; a bold one's are alike):

| dynasty | Marshal | Champion | Oracle | Outrider | Gravewarden | Admiral |
|---|---|---|---|---|---|---|
| 2, before | 81 % | 19 % | | | | |
| 2 | 33 % | 32 % | 13 % | 22 % | 1 % | |
| 3, before | 87 % | 11 % | | | 1 % | |
| 3 | | 27 % | 8 % | 12 % | 52 % | |
| 4, before | 83 % | 17 % | | | | |
| 4 | | 34 % | 13 % | 14 % | 27 % | 12 % |

Once the Gravewarden is there (dynasty 3), the Marshal is a close second in every attack: the card proposes him when the others are busy or wounded, and he and the Gravewarden hold a region best.

**What knowing a rival is worth** was fitted like the rest of the card (1,745 fights): Army Power x1.4. With it the card's word holds: patient campaigns were told 97 in a hundred and won 98, bold ones 86 and 87.

**The rivals grew to match.** With a whole roster of use, dynasties 2 to 4 would have been 10 to 18 % shorter, and they are the game's best part. Their garrisons are x2.1 from dynasty 2 on instead of x1.7 (`DYNASTY.enemyMultFirst`).
A dynasty takes as long as before (medians in hours, dynasties 1 to 7):

| | 1 | 2 | 3 | 4 | 5 | 6 | 7 |
|---|---|---|---|---|---|---|---|
| a patient player, before | 1.02 | 1.20 | 1.11 | 1.14 | 1.14 | 0.74 | 0.99 |
| now | 0.98 | 1.17 | 1.04 | 1.11 | 1.11 | 0.70 | 0.99 |
| a bold one, before | 1.14 | 1.27 | 1.42 | 1.35 | 1.32 | 1.26 | 1.51 |
| now | 1.04 | 1.35 | 1.41 | 1.37 | 1.26 | 1.15 | 1.67 |

Also mended: after another commander was chosen on the card, the old one's chance stood there for up to a second.

Checked by `meta.generals.test.js`, `balance.calibration.test.js`, `meta.phase9.test.js` and the browser section `--only=generals`; 2,858 random battles kept every rule.

## 24J. The big moments and the contracts
The same critic wrote that the later dynasties "have no peaks", and that the Bounty Board "is a list nobody looks at". Measured in 20 whole campaigns (dynasties 1 to 4, a patient and a bold player) before anything was touched:

- Of 12 Dragon's Lairs left until the rest of the continent was won, 9 surrendered. So did up to 10 of 30 rival capitals in dynasty 4. The best fight of a continent was one press of a button.
- A capital's Boon was dealt like any other region's.
- In the last third of a dynasty, 6 to 21 % of the contracts on the board could no longer be done: the last Gold Mine was taken, everything was scouted. They lay there until somebody paid to change them. And nothing on the map said which region would fulfil one.
- Sabotage was sold at Easy regions for 2,500 to 54,000 gold, and in 88 to 99 % of them it changed nothing in the words of the card.

Now:

- **Capitals, Bandit Holds and the Dragon have to be beaten** (`PEAKS`, `isPeak`). However great your army, they never surrender. One that was yours and that the enemy took does: that is no new fight.
- **The Boon of a capital and of the Dragon is Rare or better**, as the Champion's is, and the card says so before the battle ("Deadly odds: bounty quadrupled, a Rare Boon"). Where too few rare ones are left the card promises none.
- **A contract that can no longer be done makes room for another**, at no cost. Not while a battle is fought, which may be the one that does it, and not one that is done and waits to be paid. What is left impossible are 1 in 100.
- **The region that fulfils a contract wears a gold dot** on its map label, a line on its card with the pay ("Contract: Conquer this Gold Mine"), a sign in the Regions list. Only contracts that name a kind of region do: one that any win would do marks
  nothing, and the swift win against the odds is marked at Hard regions, not at Deadly ones.
- **Sabotage is not sold where it changes no word of an Easy card.** One that was paid for stays on the card.

A dynasty takes as long as before (medians in hours, 14 worlds, dynasties 1 to 7):

| | 1 | 2 | 3 | 4 | 5 | 6 | 7 |
|---|---|---|---|---|---|---|---|
| a patient player, before | 0.98 | 1.17 | 1.04 | 1.11 | 1.11 | 0.70 | 0.99 |
| now | 1.00 | 1.14 | 1.09 | 1.15 | 1.09 | 0.72 | 1.01 |
| a bold one, before | 1.04 | 1.35 | 1.41 | 1.37 | 1.26 | 1.15 | 1.67 |
| now | 1.01 | 1.23 | 1.47 | 1.53 | 1.35 | 1.03 | 1.58 |

Looked at and left as it is: a capital pays about as much bounty as its neighbours (its income is double for ever, `capitalIncomeMult`), and Holy Ground is harder than its neighbours in dynasty 1 (47 % Deadly against 27 %) but evens out by dynasty 4.

Checked by `meta.progression.test.js`, `meta.phase4.test.js`, `meta.phase7.test.js`, `meta.oddsBounty.test.js`, `ui.regions.test.js`, `render.labels.test.js`, `app.codexTruth.test.js` (48 rules undone one by one, all noticed) and the browser sections
`goals`, `phase7`, `panels`, `desktop`, `presses`. The section `phase7` had not been run since 24H: after a reload its battle waited for a player who never came. The check now presses on.

## 24K. The second reading
Two readers went through everything Phase 24 had changed, one through the rules and one through the screens. Fifteen points held when they were tried in the game, most of them in parts this phase had added.

The rules:

- **Another General sent into a running battle** took the place of the old one by the strength the old one has *now*. A General who learnt something while the battle ran, or one from a save of the live version, left a part of the bonus behind or took too much away.
  A battle now keeps what its commander brought (`p.led`), and exactly that is taken out.
- **A fight begun under the Militia Captain and handed to the best General** paid for the Captain's odds: Hard at the start and so triple pay, Easy a second later. An attack that is easier with the new commander now pays as such. What is bought meanwhile does not count.
- A Gold Mine of yours that the enemy holds counted as one still to be conquered, so the contract stayed although winning it back does not fulfil it; and the swift win against the odds had no sign there, where it does count.
- The card of the last Dragon promised no Rare Boon, because the pool still held Dragonbane, which is out once the Dragon is yours.
- A defeat in a battle saved by the live version was remembered on the old scale of Army Power. The field has a new name; the old one is not read.
- Four sentences: what the Crown of the Reeve does, when a General who knows a rival is stronger (only in an attack), which wins bring a Boon from Ascension 5 on, and the advice after a lost defense, which named a General under the Lone Banner and things to buy where nothing can be bought.

The screens:

- **"Watch your conquest" could start over a battle.** The card of the finished continent closed at the press, and on a slow line the map was free until the story had loaded; begun meanwhile, a battle lay frozen under it. The card now stays, its button says "Unrolling the map...", and a
  card closed meanwhile plays nothing. Offline it says so itself; before, that notice lay unseen under the card that came back.
- **"The continent is yours" came a second time** after a reload in the middle of the fight for the Dragon.
- **Sabotage was sold while the region's battle ran**, with "Then it surrenders": paid, and nothing changed.
- In an Age of Dragons the card named one of the two Dragons that were left.
- The gold dot and the sign in the list stood at regions behind mountains, where no battle can be begun; the card was silent there. All three now ask the same function.

Checked by `meta.generals.test.js`, `meta.phase4.test.js`, `meta.phase7.test.js`, `app.continent.test.js`, `app.defeatTip.test.js`, `app.codexTruth.test.js` (23 rules undone one by one, 22 noticed; the last only saves computing) and the browser sections `whole` (a new page `dragon`), `panels`, `generals`, `replay`,
`goals`. Each new browser check fails on the version before.

## 24L. What a defeat says, measured again
"It beat you. The same way again: about 1 in 6" (18D) rests on a measurement made with the old Army Power. With the new one (24B) it had to be made again: 28 worlds, 12,316 attackable regions, each fought four times with an army up to 4 % better or worse.

- The same army that has just lost wins **43 %** of what the card says, not a third (after two defeats 26 %, after three 19 %). The card's own chance is closer to the truth than it was, so a defeat tells less.
- The rule is set to that: weight 1.3, fade 36 (`INTEL.defeat`). The line goes once the army is 8 % stronger, after two defeats 19 %. Before, it was said for longer than it was true.
- `tools/defeatAudit.mjs` had read the defeats under a name they no longer have and so compared with a rule that always said "no change". It stops with an error now when the game does not see them.

## 24M. "Try again when you are online" is true in Safari
Five things are loaded on first use: the Codex, the Challenges, Quick Conquest's rules, "Watch your conquest", the ending of the Crown. Each has something to say, or asks again later, when that fails. Chrome does fetch a module again after that; Safari's engine
does not: what once failed to load there stays failed until the page is opened anew (tried with a page of four lines in both). So on an iPhone one lost connection took the feature away until the next reload, whatever the game said. It can only happen
before the service worker has stored everything, on a first visit, or in a browser that lets no site store anything.

`game/app/later.js` (`importLater`) now asks the network with ordinary requests first, for the module and for what it needs that the page does not have yet, and imports only when all of it is there. Checked by `app.lazyModules.test.js` (every file of every one
of the five missing in turn; five rules undone one by one, all noticed) and by the section `whole`, in Chrome and in Safari's engine: offline the card says so, and the next press plays the story. Before, in Safari's engine, it did not.

The gate could not see this: the driver of Safari's engine (`tools/webkit.js`) could neither refuse a request nor hold one back. It can now.

## Checked at the end
On frozen copies of 24L (913debd) and 24M (11e4487, the phase's last commit); nothing was changed on them while they were tested.

- **Unit tests** on 24M: 1796 pass. `checkpure`, `modulepreload` and `iconcheck` hold.
- **The whole gate in Chrome** on 24L: all 57 parts pass. On 24M again what it touched: `whole` (phone, Dragon), `replay`, `update`, `challenges` (phone).
- **Safari's engine:** on 24L `panels`, `dialogs`, `phone`, `frontier`, `battleline`, `sideways`, `variety` (phone), two low screens of `toplane`, `textaudit` (cards), `powers`, `playtest`, `generals`; on 24M `whole` (phone, Dragon), `goals`, `marks`. Nothing fails.
- **3000 random battles** to the end, a third of them saved and loaded in the middle: every rule held.
- **The random player** on 24M: 9 games, 3429 actions on 299 controls in 47 places, 732 panels read. One finding, and it was the tool's own (a battle called off before anybody marched is no lost battle).
- **Speed** (24L, a mobile connection and a processor slowed to a quarter): title after 3.2 s, map after 5.2 s; no difference to the live version.
- Not tried on a real iPhone or Mac.

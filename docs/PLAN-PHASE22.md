# Phase 22: Two rules put right, and what could not end

Status: **built and checked 2026-12-30, live since 2026-12-31 14:01 UTC** together with Phase 23 (`main` dc262d5; branch `claude/phase22-next`, on top of Phase 21). Lead: the Claude session.

**Why this phase.** The user said yes to two rule changes that earlier rounds had found and left for them to decide: squads without troops leave the field at once, and Sabotage is worth its price on the deep regions too.
Both change how battles go, so both were measured on the same fights with and without the change before they were built.

## 22A. A squad with no troops is gone
A tower's arrows, the War Camp's volley or a Firestorm can leave a squad with nothing. Any Boon in the battle took such a squad off the field in the same step, and without one it marched on at "0": other squads stopped to
fight it, enemy squads near it waited, and one that reached a settlement put it under assault. Now `step` takes it away whatever did it (`clearFallen`, battle/casualties.js).

**Phase 17 had built this and taken it back**: a small sweep left its band, and two scripted battles went otherwise. Measured this time on enough of them:

| The same fights, before and after | before | after |
|---|---|---|
| 11,291 attacks out of 48 campaigns (24 worlds, the bot and a patient player, three dynasties) | 64.8 % won | 64.8 % won (24 turned into losses, 16 into wins) |
| 3,654 raids out of 24 campaigns | 2,992 held | 3,003 held |
| the synthetic sweep on 24 worlds: Easy / Fair / Hard / Deadly | 96.9 / 64.5 / 41.0 / 3.0 % | 96.9 / 63.9 / 41.0 / 3.0 % |
| Dragon Hunt, 21 armies a little apart: three stars | 12 | 11 |
| the Gatekeeper, the same | 11 | 15 |

- **What had failed was the size of the sample.** The label test plays half of six worlds, 89 Hard fights, and those are won 26 % of the time where 24 worlds say 32 %: one point above its floor by the luck of the draw. It plays a third
  of twelve worlds now, with the same bands.
- **Two more tests had judged one battle.** The scenarios' "the bot earns all three stars" was one run each, and Dragon Hunt's three stars come up in about half of them, before and after: it plays five armies within 2 % now, must meet the
  goal every time and earn the stars in at least two. The saved realm of December (`realms-2026-12.json`) still wins its battle in Hawkbrook, 24 s sooner; the number in the file is the new one, as its test says.
- Tests: battle.casualties (arrows, a Firestorm, a settlement that is not stormed, a clash that ends), and a rule of its own in the random battles (tools/battleFuzz.mjs: 12 of 300 broke it before).

## 22B. Sabotage is worth something far out too
Sabotage cut what a region's garrisons start with. On the deeper regions they start at several times what their settlements can hold (three to thirty times from the fourth ring on) and bleed down to that by themselves, so most
of what was paid for was gone within seconds. Now it cuts what the settlements can hold as well, by the same 15 % a step, as Unrest has always done. Near the start, where garrisons begin far below their caps, nothing changes.

Win chance added by two steps, on the same 3,475 attacks out of 24 campaigns (four dynasties, the bot and a patient player, chances of 10 to 97 %):

| Garrisons start at (times the cap, region) | without | two steps before | two steps now |
|---|---|---|---|
| up to 4 (the first two rings) | 62.2 % | 73.1 % | 73.1 % |
| 4 to 9 | 60.1 % | 67.1 % | 75.6 % |
| 9 to 20 | 65.5 % | 69.6 % | 74.7 % |
| 20 to 50 | 72.8 % | 76.9 % | 79.8 % |
| over 50 | 74.9 % | 79.1 % | 81.0 % |

- **The card stays honest.** Counted in full, as the formula would have it, the card promised about twice what came of it on those regions. Measured on 19 more campaigns on worlds of their own: `DIFFICULTY.sabotageCredit` 0.6 (one step moved
  the odds by .21 and two by .39, in log-odds; the card says .19 and .39). A Plague, a fallen capital and Kingslayer cut the start alone and keep their 0.4.
- **It is still a finisher, at the same price.** On 36 worlds a player who sabotages whatever it can make Fair is 9 % slower to the whole continent than one who buys upgrades (7 % before); one who does it only when it is cheap is as
  fast. Over four dynasties the same: 296 minutes against 284.
- Also tried: cutting the regrowth as well. Stronger everywhere (+17 points near the start, where nobody asked for it), so not taken.
- The guide's page "Choosing a fight" says it. Tests: balance.structure (what is cut, what is not, and what the card counts, for every kind of cut on eight worlds).
- **Unrest was looked at for the same thing and left.** It thins a region the way Sabotage does now, and the card counts it in full. In 120 more campaigns only 84 of 13,584 fights were fought in a thinned region; the card had promised 65 %
  on average and 83 % were won (five battles each), so nobody is promised too much there.

## 22C. Two war bands never count on the same General
A Vendetta marches for 90 s and a raid for 45, so a band announced second can arrive first. The General sent when the Vendetta was announced was kept for it in the announcement only: the second band's card counted the same General
(66 % where the Militia Captain has 48 %, in the test's realm), and if it came first it took them, with another General free farther off. Now each band on the march has a General of its own: the one it was given while that one
is free, else the free one nearest its region that no other band has, else the Militia Captain; the card and the battle ask the same function (`defenders`, app/frontierLoop.js).
Tests: app.raidNotice (another General free; none; the game closed in between; a promised General wounded meanwhile); five ways of breaking it, each caught.

## 22D. The victory card's figures stand on one line
On a phone "+1.16K crown bonus" broke into two lines beside "+2.32K bounty": two equal columns, each as wide as the longer of all the words. The columns are as wide as their own words now and share out what is left. Two lines remain
only at 320 px and at the "Larger" text size. The text audit looks at it (`textaudit`, 360 px and wider).
The whole gate found what that did to a folded phone (280 px) at Larger text: a column could become narrower than its longest word, and "Timberland" was cut. There a column is never narrower than a word now.
Safari's engine found one more, live too: "Brambleborough" in the map's list of battles lacked 0.6 px beside the longest General's name (360 px, Larger) and ended in dots. Its letters are 4 % of the screen's width now instead of 4.1.

## 22E. What a battle holds is not raided in an absence
A battle stands still while the game is closed. The raids of the absence did not know of it: a region whose defense was running, or won with its card not yet closed, could be "occupied while you were away", and the defense went on in a
region the player no longer held. In 240 absences of eight hours from such a battle 85 regions fell so; now none does. The same for a region whose keep stands in another battle's arena.
A band that such a battle holds up (22F) goes on waiting through the absence. The first version of this sent it to another region or lost it: found by the second reading, before anything was deployed.

## 22F. A war band never vanishes without a word
Announced with a countdown and a "Go", 92 of 409 bands in the measurement never came, and nobody was told: the attack the player was fighting next door held the land they would have come from (46 of 215), or the player had taken it
(46 of 194), and the defense could not be built.
- The way in is being fought over: the band waits at the border, as it always did for a battle in the region itself, and the notice says "waits outside X until a battle ends". So far it said "arrives in 5 s" over and over.
- The way in is the player's: the band turns back at once, "The Amber Horde turns back from Lowshire: Fenwall, the way in, is yours." The realm's gentle first raid is still to come, the region is not at rest, a band thinned by Deserters is
  still owed. A Vendetta ends the same way: a player who sees the way in can take it in 90 s, and that is a fair answer.

## 22G. A clock put back
Wounds and the militia's refill are kept as moments of the device's clock. Written while it ran a day ahead, they lay a day in the future once it was right again, and a General "wounded for ten minutes" was gone for a day.
`mendClock` (meta/clockGuard.js) brings back whatever lies further ahead than it can. A region's tenure and a Harvest Festival, kept the same way, are left alone: the game cannot know which of two clocks was the wrong one, and one that is
behind for a moment would have given every region the Prosperity of years, for good (the second reading again). Those two only start later by themselves.

## 22H. Fights that could not end
- **Cut off.** With the War Camp lost, a hamlet behind mountains can be all that is left: no road out, none in, no troops lost, no end. The battle ran for ever, held one of the three places, and only Retreat ended it. It is lost now after 10 s
  (`BATTLE.cutOffSec`), and the card says why.
- **Siege.** When no attack is possible the player's squads may take the plain shortest way, so that a battle can always be won. A road to the keep counted as an attack although its Gate forbids it, so the rule never came in, and the Gate
  could not be reached. In the two random battles that showed it the player now attacks 8 and 6 times instead of never.
- **Rally on nothing.** Half of one troop is none: with the other settlements just emptied the horn was blown, nobody marched and 30 s were gone. It is refused now, as with no other settlement at all.
- The same 1,953 attacks out of 24 campaigns with and without the three: not one ends otherwise. (The test player knows them all; a stuck fight ran into its patience.)
- **Looked at and left: the enemy's last strike.** A losing enemy throws everything at the player's weakest settlement (Phase 0's `counterpunch`), but often picks one no road leads to, and then does nothing: in a third of the fights it loses.
  Put right it turned one of 1,952 attacks of the first two dynasties, but in the third a strong army won Penhold 2 times of 5 instead of 5, and "Hold the Line" lost its third star. The odds on the cards are measured without it. Not without a new
  calibration of them.

## 22I. A Welcome-back card under another one
Found by the random player (seed 206): the phone wakes while a Relic's or a Duo Boon's moment plays, and the Welcome card opened under it, its words and the moment's on one another for four seconds. It waits now, as it does for the replay and the ending.

## 22J. A General finishes the attack you leave to them
A player who goes back to the map leaves the battle to its General. In an attack they asked for 2 : 1 odds, and a full keep behind its walls never gives those: with all else taken they stood before it for ever, and the battle held its place in the tray
until the player came back. Now an attack that has stood still for 20 s, with nothing of its own threatened, is pressed: the reserves come too, the odds asked for fall to 1.1 : 1 in 30 s, and below that when the General's settlements bring up
more strength than the enemy's. A defense is led as before.

The same 446 fights of 24 campaigns (two dynasties, a patient player's choice of regions), led alone from the first second for up to 15 minutes:

| | won | lost | never decided |
|---|---|---|---|
| a General, before | 44.2 % | 15.0 % | 40.8 % |
| a General, now | 74.0 % | 16.6 % | 9.4 % |
| the Militia Captain, before | 24.4 % | 32.2 % | 43.4 % |
| the Militia Captain, now | 45.1 % | 35.9 % | 19.1 % |

- The card promises 89 % for the player's own hand, so leading it oneself is still better. The guide's page on the Steward says so.
- What stays undecided is still being fought over, or hopeless with one hamlet left; a General never retreats (only the player can).
- Tried and dropped: gathering everything in the settlement nearest the target first (73.8 % without it, 74.0 % with it); more haste (10 s and 20 s) wins no more and loses Fair fights.
- The count starts when the General takes over, and again when the player has led in between: whoever leaves with a plan does not find the reserves gone a second later (the second reading).
- The gentlest rule that works, because the user asked for Generals who keep their troops alive: nothing changes while a clear chance is there, or while anything is threatened.

Tests: battle.endings, battle.steward, meta.frontier, app.raidNotice, meta.clockGuard, app.defeatTip; 53 ways of breaking 22E to 22J, each caught by its own check.

## What was measured besides
- **The checks at the end:** 1720 unit tests; the whole gate on a frozen copy (60 parts, 10020 checks): 59 passed, and the one that did not had found the cut "Timberland" above. With that mended, the ten parts that this and the next point touch and the unit tests again: all passed.
  Of 22E to 22J every rule was undone on a copy, 53 ways, and its own check noticed each time.
- **Safari's engine:** `textaudit` (the cards, and the narrow phones), `robust`, `frontier`, `generals`, `battleline`, `codex`, `powers` and `playtest` pass, after "Brambleborough" above. One check of a desktop battle failed once of four runs
  ("Forced March" in dots): the names under the powers refit two or three frames after a change of text size, and without a graphics card this engine draws no more in the 320 ms the audit waited. It waits for four frames as well now.
- **The random player**, interrupted in one action of five: twelve games on the final code, 1568 actions, 356 panels read, nothing to look at; twelve more (1993 actions) just before the second reading's corrections, nothing either. The twelve
  before those had found 22I.
- **Random battles:** 671 on the final code, every rule held.
- **Speed against the live version:** 5 KB more to load; title and map are up as fast (3.4 and 3.7 s against 3.3 and 3.7; 5.9 and 6.2 s against 5.5 and 6.1). A step of a battle's rules costs the same (4 to 5 µs), and nothing of what draws was
  changed. The big battle came out 20 % slower in two runs of `tools/perf.mjs`, so it was measured by itself, twelve times each by turns: 183 ms a frame against 179, single runs from 164 to 198. No difference that this machine, without a
  graphics card, can show.

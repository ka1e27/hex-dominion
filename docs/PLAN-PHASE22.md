# Phase 22: Two rules put right

Status: **in work** (branch `claude/phase22-next`, on top of Phase 21, which is live). Lead: the Claude session.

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

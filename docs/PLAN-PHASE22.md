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
- Tests: battle.casualties (arrows, a Firestorm, a settlement that is not stormed, a clash that ends), and a rule of its own in the random battles (tools/battleFuzz.mjs: 12 of 300 broke it before).

# Phase 27: What two critics found

Status: **complete 2027-01-02, not deployed** (branch `claude/phase27`, on top of Phase 26). Lead: the Claude session.

Two fresh critics played the finished Phase 26: one as a new player on a phone, one as somebody who looks in twice a day for a month. Each finding was checked before anything was built.

## 27A. The far map says what to attack
Where the whole continent fits on the screen, the names of the regions stood side by side and over each other, most of them names of regions that are yours already, and a Relic's chest was as large as a region.

**Now**, so far out, only regions that can be attacked are marked, with their odds alone ("Easy", "Hard"), the easiest first where two have no room beside each other. The chosen region keeps its name. A chest is a small sign there. Closer in nothing changed (`render/labels.js fromFar`, `relicMarks.js chestSizePx`).

## 27B. Contracts that are something else each time
A contract that was paid could be followed by one of the same kind, and with a single General "win with this General" was fulfilled by any win. Now the next one is of another kind, if there is one, and a General is asked for by name only when there are two (`meta/bounties.js`).

## 27C. "Stuck?" comes again
The hint came once in a battle. Who did not see it in its nine seconds was alone for the rest. Now it comes up to three times, a minute apart, while nothing is taken. Closing it ends it for that battle (`STUCK_HINT`, `scenes/stuckHint.js`).

## 27D. The crowns line says what to do next
"Win without losing a settlement for all three crowns" stood on the card of a region just won, which nobody fights for again. It names the next region now (`ui/crownRow.js`).

## 27E. Lead a smaller army
**What was there.** Who comes back after hours finds no fight in doubt: of 970 region cards at the start of a visit, 8 said anything but "Easy" or "Surrenders", and the battles stood at 16 to 31 to 1. The pay for worse odds, the choice of a General and Sabotage
all need doubt to mean anything (measured by the critic, 8 worlds, four dynasties in visits of five minutes; seen again in my own runs: 0 fights in doubt a visit).

**Now** the card of an Easy region that is outmatched 4 to 1 or more has a switch, "Lead a smaller army". The card then tells that fight: Fair, about 4 in 5, the bounty doubled and a Boon. Most of the army's levels stay at home. After a defeat the card says what the whole army
could do, and its button brings it. The switch is off again when another card is opened. The rule: `smallerArmy` and `withShare` in `meta/progression.js`, `SMALLER_ARMY` in `config/meta.js`; the share rides in the saved battle, so that a General sent in later finds no more of the army there.

**What was measured.**
- *Are the odds true for such an army?* The critic thought not, from fights repeated against regions that had already won. In single fights they are: 2,125 of them in 16 worlds; at the strength chosen, 327 fights, 80 % won, 81 % said.
- *Could they be shorter?* They take three to five minutes, because a small army marches and grows slowly. With marching left whole, 55 % were won of 83 said; with growth left whole too, as bad, and most regions could not be brought down at all. So all levels are reduced alike.
- *The Fallen:* 60 % won of 77 said (their dead rise through a long fight). No switch there.
- *Is it a shortcut?* No. Used at every chance, a dynasty played without a break takes 0.92, 1.00 and 1.26 h instead of 0.84, 0.85 and 0.85; in two visits a day 8 to 11 visits instead of 6 to 8, with one to four Boons more at the end.

## 27F. Two numbers on one tile
In one battle of 40 the War Camp stands on a village of yours. On a very low screen (740 x 310) their two numbers had no room beside each other, and all numbers of that battle shrank to 6 px. Two on one tile may part by a whole hex now (`BADGES.shiftShared`): 10 px there.
It had been so since the new coasts of Phase 26 in the world the check looks at; its own gate had run before the last of them.

## Looked at and left
- **"A Quick Conquest should not count as the battle that lets more regions surrender"** (the critic's third point). Nothing would be fought for it: who owns Quick Conquest can take every Easy region with it anyway. The numbers come from a test player that always uses it.
- **Works, Edicts and purchases hardly change a dynasty's length.** True in the numbers, but each remedy is a new system. For the user to decide.

## Checked at the end (code of 7101bb6; after it only a sharper test and a new start for the random player)
- 1881 tests. Those of 27A to 27D and 27F fail on the code before. 20 rules, most of them of 27E, undone one by one: 19 noticed; the last is a safety net (the smaller fight must read Fair) that 24 worlds never needed.
- `winChance in the fights a campaign picks` is judged on 24 worlds instead of 12: the new contracts shifted which fights are picked, and 67 fights were too few. On 48 other worlds the odds stand as before (lowest bin 60 % won, 66 % said; 12 points are allowed).
- The whole gate in Chrome. At 740 x 310 two hints of world 7 are reported as in Phase 26; with world 27 all hints are placed, at both text sizes. `toplane` failed once at three sections at a time and passed alone.
- Safari's engine: goals, panels, numbers, playtest, phone; marks failed with two at once and passed alone.
- 1,000 random battles: every rule held. The random player: 21 games, 8,056 actions, no error of the game; what it reports are notices that lie over a card for their few seconds on the smallest phones.

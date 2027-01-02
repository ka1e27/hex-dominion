# Phase 27: What two critics found

Status: **in progress** (branch `claude/phase27`, on top of Phase 26). Lead: the Claude session.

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

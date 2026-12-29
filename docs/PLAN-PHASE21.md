# Phase 21: Coming back, and being interrupted

Status: **in progress, begun 2026-12-29** (branch `claude/phase21-next`, on top of Phase 20). Lead: the Claude session.

**Why this phase.** The checks and the first-hour runs play a game that nobody disturbs. A phone is turned, locked, put away for eight hours and taken out again, and two fingers land wherever there is room. This round looks at the game
from there: what a returning player sees, and what happens when something comes in between.

## 21A. The random player is interrupted
`tools/randomPlayer.mjs --upset=0.2`: one action in five is something that comes in between, at any moment: a minute or hours away, the phone turned, a Reset, an import, a founding, a challenge begun or left, the replay, an offer, a raid
(`UPSETS`). What only the player can start is left out while the replay or the ending plays: its button is out of reach there. Two new rules: `UNSEEN` (a dialog holds the game and cannot be seen or reached) and `LEFT` (a notice of
the realm that was left stands in the next one), and one more thing under `RULE`: the page itself is zoomed. What it found is 21D.

## 21B. What the gold is good for
**Measured first.** A mark on the War Council whenever something can be bought is no news: for a player at a human pace it would be lit 96 to 99 % of the time (three realms, one to two hours each), and one for "10 % more army power" still 80
to 92 %. What is news is gold that came in while nobody was there. A player who came back after eight hours found 122K gold, pressed Collect, and stood before a map of deadly regions; nothing on it said what the gold can do.

- The Welcome-back card says it: **"Your gold buys up to 23 upgrades in the War Council."** The most that it can: always the cheapest next. No powers under Iron Will, and nothing said once the continent is whole.
- After Collect the War Council's button wears the dot that Generals and Regions have for their news ("War Council: gold to spend" to a screen reader), until it is opened. Not in another realm.
- Tests: meta.upgrades (`levelsWithin`), meta.phase11 (`levelsInReach`), sections `playtest` and `robust` 12.

## 21C. "Save the map" on an iPhone
The picture was downloaded, which on an iPhone puts it into Files, where nobody looks for a picture. An iPhone or iPad now opens its own share sheet with it: Save Image, a message, whatever the phone offers. Where that is refused it is
the download as before; every other device downloads as before.

- The button does not wait for the sheet to be closed, and nothing is said beside it: the sheet says what became of the picture. The picture takes about half a second to draw; a browser lets a press count for a while, and the check looks
  that it still does.
- Tests: render.tapestry (3), section `keepsakes` (a phone with a sheet of our own making). **Not seen on a real iPhone.**

## 21D. Two fingers beside a card zoomed the page
Found by 21A, in the live game too. The game forbids the browser's own zoom on its panels, and the map has a zoom of its own. But under an open card (Welcome back, any panel that leaves room beside it) the map takes no touches and the fingers
land on the page behind; and "Watch your conquest", the ending, the Challenges and the guide are layers that the list had missed. Two fingers there zoomed the whole page to nearly four times its size, and it stayed so when the card was
closed, with the buttons off the screen. The rule holds for the whole page now (styles/base.css). Panels still scroll, and the text sizes in Settings remain the way to larger letters.

- Tests: section `replay`, phone (on the replay's map, and beside the Welcome-back card) and `phone` (nothing on the page lets it through).

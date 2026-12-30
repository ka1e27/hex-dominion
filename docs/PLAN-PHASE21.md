# Phase 21: Coming back, and being interrupted

Status: **done and checked 2026-12-29, live since 2026-12-30 01:20 UTC** (`main` ffa4211; branch `claude/phase21-next`, on top of Phase 20). Lead: the Claude session.

**Why this phase.** The checks and the first-hour runs play a game that nobody disturbs. A phone is turned, locked, put away for eight hours and taken out again, and two fingers land wherever there is room. This round looks at the game
from there: what a returning player sees, and what happens when something comes in between.

## 21A. The random player is interrupted
`tools/randomPlayer.mjs --upset=0.2`: one action in five is something that comes in between, at any moment: a minute or hours away, the phone turned, a Reset, an import, a founding, a challenge begun or left, the replay, an offer, a raid
(`UPSETS`). What only the player can start is left out while the replay or the ending plays: its button is out of reach there. Two new rules: `UNSEEN` (a dialog holds the game and cannot be seen or reached) and `LEFT` (a notice of
the realm that was left stands in the next one), and one more thing under `RULE`: the page itself is zoomed. What it found is 21D.

A second run on the finished change (nine games, 1647 actions, 363 panels read) found one thing: the map saved twice said so in two notices, one under the other, over the hint below. Notices that wait never held the same words twice; those on
the screen did. Now a notice without a name of its own takes the place of one that says the same, and starts its time again (ui/toasts.js; test ui.toasts).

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

## 21E. "Buy all" in the War Council
21B tells a returning player that the gold buys a hundred upgrades. Buying them took a hundred presses.

**Measured first.** Three realms at a human pace, away for 15, 30 and 60 minutes and two hours of income after that: the gold buys 118 to 181 levels.

| What the player does with it | Army power | Presses |
|---|---|---|
| "Buy Max" on one card | ×1.14 to 1.97 | 1 to 3 |
| the card marked Best value, again and again | ×2.2 to 5.4 | 57 to 104 |
| the cheapest of all cards, until nothing is in reach | ×1.7 to 4.1, and income ×1.11 to 1.23 | 118 to 181 |

So the one shortcut there was bought the least. The council now offers at the top of its list, on every tab: "Your gold buys up to 142 upgrades, the cheapest first." with **Buy all**.

- Only when the council is opened with 50 upgrades or more in reach (`BUY_ALL.from`). At a human pace three of four visits have 45 or fewer: there each purchase stays a choice. With such a button at every visit the first realm was whole after 38
  to 50 minutes; without one none of the three was after an hour.
- The row is there when the council opens or it is not, and stays until it closes: no card moves under a finger, on the narrowest phone with Larger text neither (its longest words keep their room).
- It buys what that council sells: no powers under Iron Will, no Treasury in a challenge, nothing where no gold is paid. The ▲ marks and their one notice come as with any purchase.
- The guide's page on the War Council says what Buy Max and Buy all do.
- Tests: meta.upgrades (`buyAll`), meta.phase11 (`forSale`, `offersBuyAll`), ui.challengePanels, sections `playtest` and `challenges` (`panels`, `nogold`).
- Looked at and left: a button that accepts every surrender at once. After "Buy all" one to three regions yield (once, of nine cases, twelve one after the other), and each is a choice between one crown and three.

## 21F. The change read once more
A fresh reader went through the whole change. All five findings were right by the code; each is mended with a check of its own.

- **The War Council left open while the phone was locked.** The Welcome-back card came over it, Collect led back into it, and "Buy all" was not there: it was decided when the council was opened, before the gold came. Now it is decided
  again when the card comes. The button's dot is not lit then: the player stands in the council.
- **The dot came back for ordinary income.** With the gold spent on something else it went out, and lit again as soon as one cheap upgrade was in reach: the very mark that 21B had measured and turned down. Once nothing is in reach the news is over.
- **A picture that could not be made** (a phone short of memory) went to the share sheet as a file that said "null". It is the download now, which has another way.
- **The replay's bar** had lost its hold on a finger that sets off steeply: the page's new rule for sliders was stronger than its own.
- **An iPhone zooms the page by itself** to a field whose letters are under 16 px, when it is touched, and leaves it so. The commander's list on a region's card and in the battle tray, the merchant's lists and the save code's fields were
  smaller, in the live game too, and the game lets no two fingers zoom it back. They are 16 px on a touch screen now. **Not seen on a real iPhone**; the 16 px are what several projects report
  ([Bootstrap](https://github.com/twbs/bootstrap/issues/2159), [West Wind](https://weblog.west-wind.com/posts/2023/Apr/17/Preventing-iOS-Textbox-Auto-Zooming-and-ViewPort-Sizing)).

The gate found one more. **"Buy all" took a whole line of upgrades off a phone held sideways**: it lay across both columns, and of four upgrades two were left (740x310; one of two at 592x280). It stands in one upgrade's place now, hardly taller
than its button. The check looks twice: with gold for hundreds the row and at most one upgrade fewer, with little gold as many as before.

And with the 16 px **the longest General's name was cut** in the list of battles ("Keelhook" needs 97 px, the list had 88 to 96) and on a region's card at 320 px. The list is 98 px wide now and the region's name beside it a trace smaller
on the narrowest phones, so that "Brambleborough" stays whole; the card's list is 16 px and no more where there is no room. A folded phone (280 px) keeps its small letters: it is no iPhone and does not zoom.
Left: on the oldest small iPhone held sideways (568 px) the card's list has 235 px, and the one longest name of all loses its "(Lv 10)"; the phone's own list of choices shows it whole.

## What was measured besides
- **The checks at the end:** 1694 unit tests; the whole gate on a frozen copy (60 parts, 10004 checks): 58 passed, and the two that did not had found the cut names above. With those mended, the 18 parts they touch and the unit tests again: all passed.
  55 rules of this phase were each undone on a copy (27 before the unit tests, 28 before the browser's), and its own check noticed every time; where one had not at first, the check was made stronger or the rule, being needless, went.
- **The random player** on the final code, interrupted in one action of five: three games (upright, sideways, desktop), 574 actions, 127 panels read, nothing to look at.
- **Safari's engine:** `phone`, `playtest`, the replay on a phone, the challenges' panels, `robust` 12, `sideways` 740, `keepsakes` and the narrow `textaudit` pass.
- **Speed against the live version:** 3 KB more to load; title and map are up as fast (3.33 and 3.36 s against 3.50 and 3.52; 5.6 and 5.7 s against 5.8 and 6.0). Two runs showed slower battles, so the big battle was measured by itself, five times each by
  turns: 176.7 ms a frame against 180.4, single runs from 154 to 188. No difference: with no graphics card here one run of `tools/perf.mjs` is good to about a tenth, and two do not settle a tenth.

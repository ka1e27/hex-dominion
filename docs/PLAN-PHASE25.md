# Phase 25: The map at your hour, and rivals with a move of their own

Status: **in work, started 2027-01-02** (branch `claude/phase24-next`, on top of Phase 24). Lead: the Claude session.

**Why this phase.** Phase 24 was about numbers. This one is about what a player sees and feels who opens the game for five minutes, several times a day.

## 25A. The light of the day
The map looked the same at every hour. It now takes the light of the player's own clock: as painted by day, golden in the evening, rose at dusk, moonlit at night, and from dusk on every settlement is lit (DESIGN 7.3a).

- **How dark a night may be** was measured, not chosen. The first one (every colour times 112, 130, 190) looked best and halved how far the factions' colours are apart: the nearest pair 11 where the game's own bar is 15 (24 by day). People play in the
  evening, so that would have been the game's usual face. The night is now as dark as that bar allows (160, 174, 220), and a test holds every quarter of an hour to it.
- **Battles are fought by day.** The night lifts while the field lights up and the rest of the map dims, and comes back in the 300 ms in which a battle is left.
- What is written and what sparkles is drawn after the light: names, odds, garrisons, coins. For that the fog is now drawn before them, not after.
- Cost: 17.4 ms a frame at night, 17.1 by day (phone at three times the pixels, painted without a graphics card, in alternating blocks).
- The clock is read every 20 s, and at once when the page comes back: a phone put away at noon wakes to the evening.
- A page opened with `?dev=1` is at noon whatever the clock says, or at `?hour=`: no other check depends on when it runs.

Checked by `render.daylight.test.js`, `ui.options.test.js` (12 rules undone one by one, all noticed) and the browser section `daylight` (the real clock on the title, waking at another hour, the switch by real presses and after a reload, High contrast and a colour preset, the way into
and out of a battle), in Chrome and in Safari's engine.

Beside it in Settings: **"Effects" stood at the far left for "Full"**, where every other slider has its least. It is turned round: Minimal, Reduced, Full.

## 25B. What a phone shows: the win, the edge, the news
A critic played seven battles on a phone (390 x 844) and wrote down what looked wrong. Each finding was reproduced before anything was changed.

- **A won region had a hole.** The strip the army marched over (the border-march corridor) belongs to nobody during the battle, and nobody gave it to the winner: three hexes of green with a dashed edge in the middle
  of a blue region, in the very picture that says "yours". It now turns with the rest and stays yours.
- **The win was over in a second.** The card covered the field 1.1 s after the keep fell, before the last hexes had turned. A small region now takes at least 0.9 s to turn, the fanfare and the confetti come with the last
  hex, and the card 0.8 s later: about 2.5 s after the win. Skip and Reduce Motion bring it at once, as before. The confetti grows with the zoom (on a phone it was 2 px).
- **Settlements were cut by the screen's edge.** In 188 battles at 360 and at 390 px, 111 of 376 opening views had a settlement within 30 px of the side, its number half outside. The camera now leaves 0.8 of a hex beside
  every settlement: 3 of 376, at nearly the same size (median 20.8 to 19.9 px a unit at 360, 22.7 as before at 390).
- **The realm is bluer.** Azure over grass came out teal, beside neighbours in green. The flat part of the tint went from 0.17 to 0.28; from 0.38 on the land goes under in the sea beside it.
- **Rewards on a line each.** What a battle's end brings (Renown, a General's level, a Deed) was one run-on sentence. Merging it into one notice stays, each piece now has a line and its own icon.
- **A region you are fighting for is left out of the news.** It could fall into Unrest in the middle of its own battle ("with nothing else to fight"), and was told to be "easier now". Neither happens any more; once the
  battle is lost it can fall into Unrest like any other.
- **A first Boon draft offers nothing about things not met.** Last Stand waits for the first raid and Oathkeeper for the first Vendetta of a first dynasty; the count of Vendettas is now kept in the save for that.
  "It lasts the dynasty" stands there once, not twice.
- **A purchase answers.** The upgrade's picture and its new level jump, its new worth glows for a second. Nothing moves that could be pressed, and nothing at all under Reduce Motion.
- Small: "Corworth and 1 more region **are** easier now"; the War Council on a phone stood 8 px from the left edge and 16 from the right.

Left as it is: a raid's notice keeps its Go after it was pressed. Its words say "You will be taken there." at once, and a second press flies back to the region when the map was moved meanwhile.

Checked by `ui.supply.test.js`, `integration.app.test.js`, `meta.unrest.test.js`, `meta.phase8.test.js`, `ui.toasts.test.js` and the browser section `victory` (phone, small phone, desktop: on the version before, six of its checks fail).

## 25C. Each rival has a move of its own
**What was there.** The three rivals of a first dynasty differed on paper. Measured on real campaign states (six seeds, two dynasties, the fights a player would pick): the Crimson Legion and the Amber Horde fought alike, 37 to 55 small raids a fight, the largest
a seventh of their men; the Violet Covenant sent 20 and was otherwise nothing but thicker walls. The Ashen Host, the Sea Kings and the Usurper each have a trick one plays against. These three now have one too: the **Charge**, the **Eye**, the **Riders** (DESIGN 4.6).

**Held to:** played well, a fight is won as often as before and takes no longer. The same states with and without the move:

| | won before | won now | seconds before | now | raids a fight before | now |
|---|---|---|---|---|---|---|
| Legion, regions | 96 | 96 | 103 | 114 | 44 | 23 |
| Legion, capitals | 93 | 100 | 187 | 184 | 84 | 37 |
| Covenant, regions | 92 | 93 | 176 | 170 | 23 | 24 |
| Covenant, capitals | 86 | 95 | 222 | 225 | 32 | 34 |
| Horde, regions | 89 | 89 | 110 | 98 | 53 | 25 |
| Horde, capitals | 85 | 78 | 162 | 151 | 108 | 48 |

(In 100 fights; 71, 14, 61, 21, 106 and 27 fights.)

**What had to be corrected on the way.**
- The Riders on top of the Horde's old raids were far too much (90 won became 57). Between two moves the Legion and the Horde now raid one at a time.
- The Eye made every siege 20 to 50 s longer. All their other walls are now weaker than before (×0.8), it is blind after the settlement under it falls, and it closes over the last one.
- **A General left alone with an attack did not hear the horn.** A Militia Captain's fights against the Legion fell from 65 won in 100 to 24. Three things mend it: the Steward looks at once when a move is called, counts the called men, and sends the men of a settlement
  that nothing can save out to strike; the Charge never falls on a War Camp; and the first one comes after 20 s. Now 46 to 51; against the Horde a Captain wins more than before (32 to 40), against the Covenant the same. A General of level 4: 56 to 65, 25 to 26, 31 to 42.
  Three further rules for the Steward changed nothing in 200 fights each and were taken out again.
- Two scenarios had to be set again for it. *Many Fronts* begins with one more level of each army upgrade and asks 90 s for its third star: three battles at once take 69 to 76 s, two 76 to 88, one after the other 99 to 111. *The Gatekeeper*'s third star asks 145 s (150):
  a weaker army now just made it.

Checked by `battle.rivalMoves.test.js` (13 tests; 33 rules undone one by one, all noticed) and `meta.intel.test.js`; the hints by `tools/hints.mjs`.

## 25D. A short visit is worth it
A critic played the late game as most people play an idle game: a few minutes, hours apart. The measuring tools had only ever played on without a break, and never bought Plunder. `tools/campaign.mjs --visits` now plays such a game
(five minutes after 5, 2, 5 and 12 hours away, in turn; 8 worlds, five dynasties), and both of its players buy Plunder (`--plunder=off`: as before).

**What was there.** After hours away the army is 10 to 30 times what stands against it. From the second dynasty on 76 of 100 regions were taken by a tap on Accept Surrender; a visit had 1.1 battles, and 23 visits in 100 none at all. A capital stood 25 to 1 and fell in 39 s.

**Two rules** (DESIGN 5.3):
- **Two regions yield for each battle won**, then the others wait to see the next one. Measured against it: thresholds twice as high (10 and 30 to 1 instead of 5 and 15) changed less (65 of 100 by a tap) and slowed the play without a break; one for each battle won made a visit
  twice as long as it was; three were hardly felt.
- **Capitals, Bandit Holds and the Dragon gather** in proportion to an army beyond 3 to 1, four times at the most. Troops only: attack and defence in proportion tipped from a walkover straight into a fight nobody wins.

| From the second dynasty on | before | now |
|---|---|---|
| regions taken by a surrender | 76 % | 59 % |
| battles in a visit | 1.1 | 1.5 |
| visits without a battle | 23 % | 6 % |
| a capital, a Hold, the Dragon falls in | 39 s | 72 s |
| and is won | 98 % | 99 % |
| a dynasty takes | 6 visits, 34 min | 7.5 visits, 44 min |

Play without a break is as before, within a few minutes a dynasty: 0.73 to 0.84 hours each.

**The odds hold.** With Plunder a campaign meets half as many fights in doubt; over 40 worlds 70 in 100 were won where the card says 67, 81 where it says 80, 94 where it says 92. The two tests that judge the card on twelve worlds play without Plunder for that reason.

Checked by `meta.yield.test.js` and `meta.gather.test.js` (33 rules undone one by one, all noticed) and the browser section `marks`, step 11 (phone and desktop: two surrenders by real presses, the notice, the card, the battle, the offers that come back, a capital's card).

**The critic's other findings.**
- **Contracts paid next to nothing.** They went by the income alone, and a conquest's bounty also by Plunder, perks, stars and Deeds: with Plunder a visit had 1 to 2 % of its gold from them. They are priced like a conquest now, 0.7 to 2.4 bounties each: 13 %. The pace is the same.
- **Half of every dynasty was without raids and events.** They began after 20 and 25 minutes of play, in a dynasty of 50. From the second dynasty on it is 10 and 12: the first raid comes in about the 13th minute (23rd before), events are three instead of two, and nothing takes longer.
  A first realm keeps its long calm. Under Restless Borders (Ascension 2) the calm is half of that, and the plan the first hints are timed by knows it (it did not).
- **"Buy all" was missing where it is wanted.** 4 of 10 returns bring gold for 10 to 49 upgrades; the button came from 50. While the gold of an absence is unspent it comes from 10: 8 presses a visit instead of 21, and the same pace. At an ordinary visit it is 50 as before.
- **Nobody said what founding brings.** The card of a won continent and the Realm panel end with it: the Ashen Host (dynasty 2), the islands and the Sea Kings (3), the Crown of Ages (from 5, and one dynasty before). Only what is certain; the test asks the founding itself.
- Left as they are: the council opens on Army though the Best value is among the Powers (its pointer says so), and Plunder itself. It makes a dynasty a third shorter for who buys it, and is meant to; the design text had the hours of a player who never does.

Checked by `meta.phase4.test.js`, `meta.laterCalm.test.js`, `meta.phase11.test.js`, `app.continent.test.js` (28 rules undone one by one, all noticed) and the browser sections `playtest` (Buy all by both ways into the council) and `whole` (four screens).

## 25E. What a second reading found
Someone who had not written it read the whole change. Five points, each shown to be real before it was touched, each with a check that fails without its fix:
- **The last battle of the game had become a grind.** The Throne of Ages is a capital, so it gathered too, and its Usurper is sized by the keep's cap. Against a great army the same battle (world 8, dynasty 5) took 1,915 s instead of 520. The Throne does not
  gather: its battle has the size it was made with. The other capitals of the Crown's continent do.
- **On the Crown's own continent the Realm panel said "This founding can seek the Crown of Ages".** Nobody founds there before the Throne has fallen, and then the Crown is won: it says nothing. Where a founding brings the islands for certain and offers the
  Crown as well (an older save), both are said.
- **A Charge could strike a settlement it was not called for** (9 of 168): when the one that was told had fallen in those 5 s, the men went for another at once. Now nobody marches untold: 4 s later the horn sounds again. The same for the Riders.
- **The guide said "most of its men"** and "each sends 75 %": the keep, the largest garrison, sends 30 %. Both are said now; the line read aloud no longer says "every settlement".
- **A region being fought for said it waits for another battle.** It waits for none; its card says "Watch the battle" alone.

And two that the checks found:
- On a folded phone (280 px) at Larger text the "Best value" mark ran under a price in the trillions: it takes two lines there.
- **The odds of a raid you meet yourself were too low**: on 54 worlds it said 76 of raids that were held 80 times in 100. In person the curve is now 82 of 81 on the worlds it was not fitted to, 86 of 87 in the third to fifth dynasty.

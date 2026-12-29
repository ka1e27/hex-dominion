# Phase 20: A realm worth looking back on

Status: **done and checked 2026-12-29, live since 10:02 UTC that day** (`main` 5dfefa1; branch `claude/phase20-next`, on top of Phase 19). Lead: the Claude session.

**Why this phase.** A continent takes an hour or more to win, and all that was left of the way there was a list of lines. And 19H had shown that the design text and the game disagree in places: this time every
paragraph of it was held against the running game, to find what was promised and not kept.

## 20A. Watch your conquest
The Realm panel and the Found a Dynasty screen have a new button beside "Save the map": **the continent as it was on the first day, then every region in turn as it changed hands**, on the map itself, with the
Year, what happened ("Fenwall, taken from the Amber Horde", "Dunspire falls, the seat of Khan Gashrok", "Brindle is lost to the Crimson Legion") and how much of the continent was held. The clouds part and the view
widens as the realm grows. It takes 8 to 30 s, however long the realm took. Hold it and go on with its button, Space, or a press on the picture; look at any moment on its bar; at the end it can be watched again.

- **The realm remembers** who held which region when (`state.timeline`, some 13 bytes a change, 240 at most). A realm begun before this (every realm of today) is not left out: the order is put together from the dates at which
  its regions were won, and only what was lost and won back in between is missing. A save that went through an older version and back is put together anew, so that the last picture is always the realm as it stands.
- Nothing in the realm changes by it. With Reduce Motion the colours change at once and the view stays where it is.
- It is loaded when it is asked for; without a connection it says so and can be asked again.
- Found while testing it, all fixed: Space did nothing after a press with the mouse; the picture was up to 9 px off its place on a phone held sideways; and in the old "Save the map" button, live too: it lost the
  focus while it was busy, so that somebody with a keyboard began again at the top of the panel, and an old failure stayed beside a new try. A card opened from a panel and closed again gives the focus back to the
  button that opened it.
- The guide has a page, "The Chronicle", that names both buttons.
- Tests: meta.timeline (11), a section `replay` with seven pages (desktop, phone, sideways, a narrow phone at Larger text, Reduce Motion, the founding screen, no connection), app.codexTruth.

## 20B. What the design promised
Two readers held DESIGN.md against the code, paragraph by paragraph. Where the game was right on purpose the text is corrected now (some thirty places). Where the text was right, the game keeps it now; all of these are live too:

- **Reduce Motion stopped at the battle's edge.** The setting promises that the pulses stand still; in a battle the flags waved, the rings round threatened settlements, the "falls" signs, routes and glows went on
  pulsing, and on the map the banners waved. All of it stands still now. Squads still march: that is the game itself. A new section, `still`, compares pictures of a held battle and of the map dot for dot, and the same pictures without the
  setting, which must differ.
- **A retreat did not count as a lost battle** in the Realm panel, while it wounds a General and breaks a streak like one.
- **Free scouting did not help against Night.** With the Legacy that scouts every region for free, the odds of a Night region were still those of an unscouted one.
- **A Vendetta fell on a region that had just been raided,** within the 15 minutes of rest that every region has after a raid. And the raids of an absence knew nothing of that rest on either side of it: a region raided as the game was
  closed could be raided again a minute later, and one raided just before the return again at once.
- **A Raid promises three Shrines, and eight of 114 had two** (seeds 1 to 100): "take all three" was then won with two. The third stands where there is room for it. Continents are the same as before; 234 raids of 220 continents
  have three.
- **Captured Works do not fight for the occupier,** and the text at "Abandon" said they do. Its fortifications do; its Works stand idle until it is won back.
- **Forced March** gains half a second a level, and its card rounded it off: every other level seemed to give nothing ("6s to 7s", "7s to 7s"). It says 6.5s now.
- The welcome-back card of two absences in a row said "While you were away:" twice in one line.
- The Chronicle's record is one of conquests, and says so: it called a conquest "faster than any battle before it" when a raid had been beaten back faster.
- Tests: `still`; app.battles, meta.intel, meta.phase4, meta.frontier, meta.upgrades, world.features, robust.
- Mutations of 20A and 20B together: 77, each caught, seven of them only after the checks had been made stronger; two rules whose fault nothing showed were dropped.

What was looked at and left: the first victory's line about crowns goes with the Hints setting (it is one); a Mercenary whose gift is a bigger camp gives nothing in a defense, where there is no camp, and says "camp troops"; settlements taken in
a battle that was lost are not counted (they are not kept).

## 20C. The Chronicle tells the losses too
The time-lapse shows a region lost and won back; the Chronicle beside it had never said a word about either. It does now, with the name of who took it, also for what fell while the game was closed (dated when it fell). A Vendetta keeps the
line it had. Tests: meta.chronicle, app.battles, meta.frontier, and the section `frontier`, where a region is really lost and won back. 7 mutations, each caught; two lines that nothing needed were dropped.

## 20D. What a second pair of eyes and the whole gate found
The finished change was read once more by somebody who had not written it. Two faults, both seen in the running game before they were mended:
- **An absence while the replay played locked the game.** A phone that lay locked for a minute, and the Welcome-back card came up in the layer that the replay hides: nobody could see it, and it held everything else back, the replay's ✕
  included. Only loading the page again helped. **The ending of the Crown of Ages has the same fault in the live game** (its scroll stands there until it is read). The card now waits until the map is back.
- **"Won back" was dated by the region's old tenure**, so it stood before the loss, in the wrong Year. All three ways to win a region now say when it was; that also puts right the date of a conquest under Spoils of War, live too.
- From the gate, on a folded phone (280 px) at Larger text: "Watch your conquest" stood 1 px out of its button, and the victory card could slide sideways for the 0.2 s in which a crown lands (the ring round it, no word).
- From the deploy of Phases 18 and 19, whose first attempt failed on it (one check of some 9000): the wax seal of a notice is stamped down from 2.6 times its size, and for a few hundredths of a second its picture, still nearly
  invisible, took a press meant for the ✕ beside it. The seal itself let presses through, its picture did not (base.css turns every descendant of `#ui` back on). Nobody could have met it with a finger; it lets them through now.

- Two more pairs of eyes read Phases 18 and 19 as a whole, one the rules and saves, one the screen and input. What they found, each seen in the running game or a test first, and all older than Phase 18:
  - **After a Reset the new realm had no hints** until it had been played for as long as the old one: when the last hint came is kept in play time, which begins anew. A lesson that ran out in the old realm's battle also kept the new
    realm's battle of the same number quiet. Another realm now begins from nothing (`tutorial.reset()`, with the other resets of `applyWorld`).
  - **A lost Quick Conquest left the region in Unrest thinning on**, as if nobody had attacked. It calms now, as after a battle fought by hand.
  - **The "▲ easier now" marks go by the regions' numbers**, so for 20 s they could stand in a realm begun by a Reset, an import or a founding, on regions that nothing had happened to.
  - **What was said of the old realm went on standing in the new one.** Found while looking for more of the same kind: a merchant's or a rival's offer stayed on the screen after a Reset (over the title too), an import, a founding and in
    a challenge, for as long as it had left, and its buttons did nothing; so did the lines that waited behind it. Every notice of the old realm goes now, shown, waiting or still being gathered. The player's own news stays (a new
    banner style, "Couldn't save your progress"), and the Deeds come along to a new continent. Home from a challenge, the envelope brings the offer back.
  - Looked at and left: a leader's line that waits for room is measured in every frame. With one notice up there is room even on 667x375, and with two it does not ask.

Tests: app.battles (the order and the date; every caller says when), the sections `replay` and `phase13` (an absence in the middle of each; the old code fails both), `goals` (the seal held still at its largest), and the text audit, which had found the two on the folded phone. Another realm: `ROBUST_ONLY=12` (a challenge and home again, a Reset; the old code fails six of its checks), `phase5` (the founding), app.pacer, app.challengeMode; the lost Quick Conquest: meta.phase5; thirteen mutations, all caught.

From the whole gate (60 parts, 59 passed, 9948 checks): `powers` looked for "Power cancelled: sending troops instead" once, 0.4 s after the drag; on a busy machine the notice, which stands for 1.6 s, had come and gone. Looking 1.5 s later
fails in the same words. The check now writes down what is said meanwhile.

## What was measured besides
- **The pace of a campaign** is the same with the new rules (three continents, the first hour of a human-paced player: 30 battles instead of 29, first raid after 22.4 min instead of 22.5).
- **The time-lapse on a slowed-down phone** (four times slower, no graphics card): half of its pictures in 33 ms, nine of ten in 83 ms, where the map that is only moved takes 17 and 33. Most of it is the drawing of clouds and ground at a zoom
  that changes all the time, which a graphics card does for next to nothing; the game's own work is a sixth of it.
- **The checks at the end:** 1684 unit tests; the whole gate on a frozen copy (60 parts, 9948 checks, one failed for the reason above); then, with the last changes in, the sixteen sections they touch, `presses` and `powers`: all passed.
- **Speed against the live version** (two runs each, by turns): no difference beyond the scatter of the runs (title 3.37 and 3.55 s against 3.43 and 3.55, map 5.7 and 5.9 s against 5.7 and 6.0, the frames of map and battles alike).
  10 KB more to load; a late save is 0.2 KB larger.
- **Safari's engine:** `replay` (all but the part without a connection), `still` and `keepsakes` pass. `still` had judged once while the ground was still being painted sharper; it looks again now.
  With the last changes in: another realm (`robust` 12), the emptied canvases (`robust` 9 and 4), `replay`, `phase5` and `goals` on a phone and `phase13` on a desktop pass there too.

# Phase 19: What could not be read

Status: **in progress, begun 2026-12-28** (branch `claude/phase19-next`, on top of Phase 18). Lead: the Claude session.

**Why this phase.** Phase 17 and 18 made what the game says true, and made it say what it kept to itself. This one began with a phone in the hand: the numbers a battle is decided by were too small to read.

## 19A. The numbers of the map can be read on a phone
A battle is decided by its troop numbers, and they were drawn in the size of their settlement alone. **Measured** over 323 battles: on a phone of 390x844 83 % of them had numbers under 11 px (the least there is on the map,
DESIGN §7.5a), half at 8 px or less; held sideways 6 to 7 px; at 320x568 98 %. Everything else on the map kept the rule. Live too, since the first version.

- **A settlement's number is 11 px high at least,** larger at Text size Large and Larger (13.75 px). It grows downward, so the roofs stay in sight; two that would touch move apart by a few pixels, each at its own settlement
  still. Where a screen is too low for that (740x310: one battle in ten) all of the battle's numbers are smaller again, as large as there is room for and never under what they were. Over the same battles: upright every one at 11 px or
  more and none touching another; at 740x310 11 px in the middle, where it was 6.
- The numbers of a battle have one size, and a number keeps its place while its digits go: it is as wide as the widest it has shown in this battle.
- **At the edge of the screen it is whole.** The outermost settlement of a battle stands a few pixels from it on an upright phone: in 538 battles 33 numbers were cut there, on a tablet 43. Framing the battle wider would
  have made four battles in ten smaller; the number moves inward instead. When the view is moved by hand and the settlement goes off the screen, its number goes with it.
- **The count under a squad on the march** is 10 px at least.
- **What is said beside a number** ("holds", "falls, 9 short", "War Camp", "Gate", the padlock) looks for free ground now: under it, over it, or beside it, off every number and off the other words, and on the screen. "falls, 2 short" was
  cut at the edge, "War Camp" lay over the next settlement's number (both live too).
- **On the world map** the garrisons of scouted regions have the same least size (they were 6 to 8 px), and the names of regions keep off them. Far out, where a region is a few of them wide, the numbers of the region that is looked at
  come first: a neighbour's name that finds no other place is left out, its own goes further up. They show there on a tablet and a desktop too; so far only a phone did that, and the ring of the weak point went round nothing.
- Tests: render.badges (every battle of three worlds on six screens; the edge; the words; what is drawn). A new section, `numbers` (tools/numbersChecks.mjs), reads what stands on the canvas itself (tools/canvasWords.mjs notes every word
  that is drawn, also in a picture made in advance, and where it lands): a phone upright and sideways, a tablet, a desktop; the first battle, five later ones at both ends of Text size, squads and chips, the edge, the map far out and near.
  44 mutations, each caught.

## 19B. Words over the field stand where they belong
Found with 19A's reading of the canvas; all live too.

- **The strength of a war band on the map** stood outside its own pill as soon as the pill had moved beside the band to keep off a region's name.
- And the pill kept off names only: in 32 of 110 places along their way over scouted land it lay on a garrison's number. It keeps off both now (none of 110); where every place is taken in part, it stands where it hides least.
- **"Captured!"** at a settlement by the edge of the screen was cut, and so were the icon and words of a Boon. Both are whole; the Boon's words go to the left of its icon there.
- Tests: render.warBands, render.edgeWords; the way of five war bands in the section `numbers`. 13 mutations, each caught (three after the checks had been made stronger).

## 19C. One number for what storms a settlement
Several squads that storm a settlement stand on one spot, and the simulation has always fought them as one. On the screen each had a number of its own, over one another and half under the settlement's: how many are left there could not be read.
Now they share one, their sum, in their colour, beside the settlement's own and before the words about it ("holds", "falls, 9 short"). A squad on its way there keeps its count until it has arrived; boats too.

- Tests: render.storms (3), two squads in a storm on all four screens of `numbers`. 14 mutations, each caught.

## 19D. A notice with a button does not move by itself
A check failed once on a busy machine: a real press on a Duel's "Decline" did nothing. Repeated 176 times on slowed-down pages it was lost twice: a rival had begun to speak in the third of a second between the finger's way to the button and the
page's hearing of it, his words pushed the offer down, and the finger met the map (or the offer's words). The game held everything still *while* a finger was down, not on its way. Measured in every frame on four screens, live too:

- a rival's words pushed an offer's buttons down by 76 to 134 px,
- an offer that came while a raid's "Go" was up went in above it: 113 to 134 px,
- news that ran out above a "Go" drew it up by 46 px,
- and on a wide screen an offer made the column wider, and "Go" went 80 px to the side.

All of them are 0 now. What comes goes under the button, what leaves above it leaves its room; the player's own press on a notice closes up as ever, and a column that no longer fits on the screen gives the room up. A rival who finds no
room waits up to 8 s, as he does while a card is open. Where a low phone has no room for a "Go" and an offer (592x280: half of the offer was off its column), the offer leads as before. One thing does push
notices down still: a battle that begins elsewhere, whose row belongs at the top. Rule: DESIGN §7.5; contract: INTEGRATION-NOTES, "The top lane".

- The two checks that had failed: `variety` waits for the press to be heard (it gave it half a second); `controls` measures a battle's speed again where a busy moment has slowed it (2.6 for 3x).
- Tests: `still` in the section `toplane` (`TOPLANE_ONLY=still`, `still-390`): four screens, the button's place read in every frame; the version before fails 26 of its 62 checks. 17 mutations, each caught (four after the checks had been made stronger).

## 19E. A wall that opens stays open, and says so
When nothing on the frontier reads Easy or Fair for a minute and a half, the weakest region there falls into Unrest and its garrisons thin until it can be fought (Phase 11b). **Measured** on 40 worlds, a player at such a wall, half an hour of
play: the region read Fair after about two minutes, began to recover in the same moment, and read Hard again after 10 to 50 seconds; then nothing happened for a minute and a half, it thinned a step, read Fair for 10 to 50 seconds, and so on in
a circle. **It could be fought for 10 to 37 % of the time, and nobody was told when.** Whoever waited for it looked at "Hard". Live too, since the first version of the rule.

- **It stays as thin as it took,** until it is attacked or another region reads Easy or Fair; then it recovers as before. On the same 40 worlds it can be fought all of the time. A region whose General has gone elsewhere reads Hard meanwhile: it waits,
  and thins on only after the whole minute and a half.
- **It is told:** "▲ Corworth is easier now: Unrest has thinned its garrisons.", with the ▲ on the map that a purchase gives. News that comes in a battle has its mark on the map after the battle.
- Its card says "have thinned", no longer "are recovering" at the moment it opened (or "are thinning" at the most that it thins). The guide says the same.
- **Found on the way:** the Unrest's line went into an open card at once, also under a press: "Attack" slid 45 px away under the held mouse button. The card follows within a second now, never under a press; the same for Quick Conquest's button.
- The pace is the same (`tools/campaign.mjs --policy=human`, 32 worlds, the first hour: 28 battles, 1.6 to 1.8 minutes of longest idling before and after): the simulated player attacks in the second a region turns Fair. People do not.
- Tests: `meta.unrest.test.js` (7; five of them fail on the version before), step 7 of the section `marks` (`MARKS_STEPS=7`; 14 of its checks fail there). 17 mutations, each caught (two after the tests had been made stronger).

## QA
- `npm test`, `node tools/checkpure.js`, `node tools/modulepreload.mjs --check`
- `node tools/check.mjs --only=numbers` (19A; `NUMBERS_ONLY=390x844|740x310|768x1024|1280x720` runs one of its four screens)
- `node tools/check.mjs --only=toplane` (19D; `TOPLANE_ONLY=still`), `variety`, `controls`
- `node tools/check.mjs --only=marks` (19E; `MARKS_STEPS=7`)
- the full `node tools/check.mjs`

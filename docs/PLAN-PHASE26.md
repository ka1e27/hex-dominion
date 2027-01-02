# Phase 26: A continent that looks like one

Status: **complete 2027-01-02, not deployed** (branch `claude/phase26`, on top of Phases 24 and 25). Lead: the Claude session.

**Why this phase.** The map is the game: it is what a player looks at most of the time. A critic of Phase 25 wrote that the north coast looked cut with a ruler. It was, in every world.

## 26A. Coasts that no edge cuts off
**What was there.** The grid is 48 x 36 and the land is pushed under toward the edges by an ellipse. That ellipse often reaches past the top and the bottom of the grid, and there a ring of water two tiles wide cut the land off along one row. In 30 worlds out of 30
there was a dead straight coast, 21 to 23 tiles long in the middle case: half the width of the continent.

**Now** the land sinks before it gets there, some tiles sooner or later by turns (`SHORE` in `config/world.js`), so that the edge has bays and headlands like every other coast.

| | before | now |
|---|---|---|
| longest straight coast, middle case | 21 to 23 tiles | 6 |
| longest of all, 200 worlds | 29 | 7 |
| land | 49 % | 49 % |
| regions | 25 to 31 | 25 to 31 |

At first the longest was 14: one world in seven still had a straight coast of nine tiles and more (seen in a picture of world 31). Where a coast runs straight for more than seven tiles the sea now takes a bay out of it,
where the land lies lowest (`bendLongCoasts` in `world/terrain.js`); never a tile that holds two pieces of land together.

Looked at and left the same: how green the first region is, how fair the three rivals' shares are, islands, harbours and sea lanes, how often something Hard stands beside the start (12 worlds in 60, 14 before).

## 26B. Rivers that reach the water
**What was there.** About three rivers in ten ended in a dip on dry land, and some met themselves in a ring. Even those that reached the sea stopped one tile before it.

**Now** every river falls by the steepest way, leaves a dip by its lowest gap, and ends in the sea, in a lake or in another river, running out over the shore (`riversToTheWater` in `world/rivers.js`). A river that a strait cuts runs out into the strait. There are as many
as before (regions with a river: 11.6 a world, 11.8 before; Flooded battles: as many), because rivers count in battles: crossing one costs time.

## 26C. Rivers and roads without joints
Seen in the pictures of 26B: every tile drew its own piece of a river or a road with round ends, and each end cut a dark ring into the piece before it. Close up, a river looked like a pipe with a joint on every hex. Where three roads met, a dot lay beside them.

**Now** a piece ends square at the edge, a hair beyond it, and the next one goes on without a mark (`ribbonLayer` in `render/tiles.js`; paved roads too). What crosses a step down toward the viewer goes down the tile's side. A river begins thin, opens out at the water and runs
into it over the realm's outline; on a southern shore it falls, with foam where it lands. This is drawing only, so **every realm gets it, those in play too**.

Beside it: a village in the snow no longer has wheat fields on the snow round it (about one tile in a world).

Checked by `render.ribbons.test.js` (what is drawn is read back from a recording canvas; 14 rules undone one by one, all noticed) and by pictures of every kind of tile, at five times their size.

## 26D. Mountains that are a range
In the same pictures: every mountain tile carried the same one to three tents of nearly the same height, and a long range looked like a camp in rows.

**Now** a range has summits, ridges and foothills (`render/mountains.js`). A summit is the tile whose number is the highest among its mountain neighbours, so that none stand side by side and no rows form; it also needs mountains behind it, or it would hide a road or a settlement.
Every peak has uneven flanks, a broken ridge and a ragged edge of snow. Drawing only, for every realm. Each part of the map is now painted with the land 1.5 tiles beside it (1.3 before), for the broader feet of the summits.

Checked by `render.mountains.test.js` (11 rules undone one by one, all noticed) and by pictures near and far.

## 26E. What stands on a tile stands beside its road
Trees, hills, pools, reeds, palms and cacti were drawn over the road and the river of their tile: a road through a forest was a row of dashes, and a river vanished under the trees. And a hill was a light half-disc over a dark one, which hung in the air.

**Now** everything that stands on a tile keeps clear of what runs through it (`render/clearings.js`): it moves straight across the lane to the side it is on, by as much as it needs, and is left out where there is no room. A hill is one rounded back from foot to foot, lit from the
upper left, and grows out of the ground. Drawing only, for every realm. Nothing about the cost of a march changed.

Checked by `render.clearings.test.js` (17 rules undone one by one, all noticed; the first version of this check let pools and palms through) and by pictures of forests, marshes and hills with roads.

## 26F. Fields are fields
Farmland beside a village was laid over whatever was there: patches of wheat lay under trees, pools and the road, and in a prosperous region haystacks stood on the road and hedges and orchards grew through the forest.

**Now** (`render/fields.js`)
- a field lies on open ground, cut back to one side of the road and the river, never under them, and a scrap of a field is not drawn;
- in woods, on a marsh and in the desert there is at most one narrow field, at the edge of the tile, and none beside a road: at least three trees stay, so that a wood still looks like ground that is slow to cross;
- what grows wild keeps off the fields, and off a cottage, a windmill and a market stall;
- haystacks and the scarecrow stand on a field, a hedge runs along one, and an orchard takes the place of the fields, and in a wood that of the wild trees. Orchards go to open land first. Nothing is farmed in the snow.

## 26G. Trees that look like trees
A round tree was one flat green, the same green as the ground it stood on, with a dark half-disc across it: an umbrella. A pine was dark on dark. **Now** a crown is a clump in three tones with a dark rim and light on its upper left, shared by the forest and the orchards (`render/trees.js`), and a pine has a
lit and a shaded side, both darker than its floor. Blades of grass fan out from one root (three alike side by side were a comb).

## 26H. Snow country
Snow lay on every higher tile of the cold north: about four tiles a world, most of them alone, white between green meadows. **Now** it lies where it is coldest (`SNOW` in `config/world.js`), in fields of at least four tiles: about 15 tiles a world, in the worlds 1 to 20 between none and 58, and never beside a meadow.
Its drifts differ from tile to tile and keep off the road, and here and there a pine or two stands under snow. The desert's three lines straight across every tile became low dunes.
Only for new worlds, like the coasts. Measured over 40 worlds: the same number of regions, the mean cost of a tile 1.018 (1.020 before), shrines 2.48 a world (2.40): nothing that a player would notice in a march or in the income.

Checked (26F to 26H) by `render.fields.test.js` and `render.clearings.test.js` (24 rules undone one by one, all noticed) and by pictures of woods, marshes, snow and a region at prosperity III.

## 26I. What the new maps' gate found
**A Vendetta's Champion never came (old fault, also in the live game).** "The leader comes in person", says the banner; but in 111 of 187 Vendettas on old maps
and 99 of 171 on new ones the Champion stood in the camp for the whole battle, and his men never counted. He asked for the keep alone, and no army passes a settlement
of yours that stands before it. **Now** he marches on the keep where the road is open, else on your settlement nearest to it that he can reach (`battle/champion.js`).
A Vendetta became harder by it (held 30 of 100 instead of 36), so its war band is x1.5 instead of x1.8: 37 of 100, with a General 53 (54 before); and what the card
says is now what happens (with a General said 55, held 53). 1,500 Vendettas in real campaigns of four dynasties, six worlds.

**A scouted region's card on a phone** had to be scrolled in 40 of 52 cases, mostly by 22 px, which hid the General. Now 19 of 52 (those with a Relic, a twist or a
kind of their own): what "Weak point" means stands beside it, and the Grudge has a line only once there is one.

**Names over numbers** on the zoomed-out map: a name could only move up and down to keep off the garrisons. Now it steps aside too (`render/labels.js`): at the zoom
where battles are chosen 10 of 213 names lay on a number, now 1 at most. A war band's strength has six more places to go to.

**"Deadly"** in the Regions list: see PLAN-PHASE25.

**A hint that never came.** "Some regions hold a treasure or a twist" points at the lowest-tier one at the border. Where that one lay under the top bar or off the screen,
the hint waited for it, though others stood in full view. Now it names one in view (`hintTargets.pickHintRegion`), and keeps to it while it is; so do the hints about the
Ashen, the fords and a Relic's region.

**Looked at and left:** the tide catches squads in 46 of 60 battles on the new maps (49 on the old). On a screen of 592 x 280 a notice may lie over settlements; it goes by itself and can be closed.

**The checks** had grown up on the old map of world 7: some looked for a scene (a region with a settlement on the coast, a battle with several settlements of yours, a
region that does not yield) where it happened to be. They now look for it, or use world 27.

## Who gets it
The coasts, the rivers and the snow: every realm and every dynasty begun from now on. The drawing (rivers, roads, mountains, hills, trees, fields): every realm. **A realm in play keeps its map**: its save does not hold the map, only the number it grows from, so the older way of making it has to stay (`state.shore`, INTEGRATION-NOTES). Challenges and the Daily keep theirs: their Medals
were measured on them.

## Checked at the end
On frozen copies: the whole gate on fa6b959, then on 3509f3a (the bays of 26A, which change 44 of 200 new worlds and no old one) every part that touches a changed world.
- 1870 tests; 60 parts of the gate in Chrome; 16 in Safari's engine (three failed while two ran at once, and passed alone).
- 3,000 random battles with every kind of thing that can come up: every rule held. 3,665 regions after a defeat and 1,060 raids: what the cards say is what happens.
- The random player: 12 games, 5,127 actions, no error of the game. It could not leave a battle twice: it had switched on "hold to confirm" and only tapped. It holds now.
- A campaign on six of the changed worlds, before and after the bays: first raid at 22 to 24 minutes, longest wait 2.5 to 5 minutes, both times.
- Speed against the live version, in turns on one machine: title 3.2 s, map 5.5 s on a slow phone line (5.3 live); frames equally fast. The script's time for a slow pan reads 26 ms instead of 13, all of it in `drawImage`:
  this machine has no graphics card and paints in the script. The game's own functions cost the same.

**Known, and left.** At 740 x 310 two hints of world 7 are reported: "Stuck?" lies 3 px over a keep at the larger text, and the Festival's words stay for the rest of their 1.5 s of reading time after another region's card has been opened
(world 27: all placed). On a low screen with two battles a notice may lie over the battles' rows for its 9 s: it does not move under a finger (19D). `defeatAudit` marks three defeats in a row with an army 30 % stronger: there the card says nothing any more.

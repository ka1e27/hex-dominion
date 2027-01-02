# Phase 26: A continent that looks like one

Status: **in work, started 2027-01-02** (branch `claude/phase24-next`, on top of Phase 25). Lead: the Claude session.

**Why this phase.** The map is the game: it is what a player looks at most of the time. A critic of Phase 25 wrote that the north coast looked cut with a ruler. It was, in every world.

## 26A. Coasts that no edge cuts off
**What was there.** The grid is 48 x 36 and the land is pushed under toward the edges by an ellipse. That ellipse often reaches past the top and the bottom of the grid, and there a ring of water two tiles wide cut the land off along one row. In 30 worlds out of 30
there was a dead straight coast, 21 to 23 tiles long in the middle case: half the width of the continent.

**Now** the land sinks before it gets there, some tiles sooner or later by turns (`SHORE` in `config/world.js`), so that the edge has bays and headlands like every other coast.

| | before | now |
|---|---|---|
| longest straight coast, middle case | 21 to 23 tiles | 6 |
| longest of all | | 9 to 10 |
| land | 49 % | 49 % |
| regions | 25 to 31 | 25 to 31 |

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

## Who gets it
Every realm and every dynasty begun from now on. **A realm in play keeps its map**: its save does not hold the map, only the number it grows from, so the older way of making it has to stay (`state.shore`, INTEGRATION-NOTES). Challenges and the Daily keep theirs: their Medals
were measured on them.

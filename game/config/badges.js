// The troop numbers on the map: a battle's settlements and squads, a scouted region's garrisons (DESIGN §7.5a). render/badgeLayout.js uses them.
export const BADGES = Object.freeze({
  minFontPx: 11,      // a number is at least this high at Text size Normal, however small a hex is on this screen
  squadMinFontPx: 10, // the count under a marching squad: there may be many on one road
  heightPerHex: 0.62, // a badge's height, in the size of what it belongs to (px per hex)
  minHeightPx: 10,
  fontShare: 0.6,     // of a badge's height
  digitEm: 0.6,       // the width of a digit; a dot takes half of one
  padShare: 0.85,     // round the number, of the height
  gapPx: 1,           // between two badges that had to be parted
  shiftPerHex: 0.5,   // how far one may leave its place for that, in hexes: it still stands at its settlement
  shiftShared: 1,     // ... and where two stand on one tile (a War Camp on a village of yours: one battle in 40; PLAN-PHASE27 27F)
  edgePx: 3,          // from the screen's edge: the outermost settlements stand a few pixels from it on a phone held upright
  wordGapPx: 3,       // between a badge and what is said beside it ("holds", "Gate")
});

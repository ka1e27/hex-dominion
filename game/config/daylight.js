// The light of the day (PLAN-PHASE25 25A; DESIGN 7.3a): the map and the title take the light of the player's own clock. Battles are fought by day: nothing on the field is dimmed, and a
// battle under Night is a thing of its own (DESIGN 10.13).
export const DAYLIGHT = Object.freeze({
  // `tint`: what the finished picture is multiplied by (white: as painted). `lamps`: how bright the settlements are lit, 0 to 1. In between the two run evenly from one line to the next.
  // No darker than this: colour says whose land it is, and a night of [112, 130, 190] halved how far the factions' colours are apart (the nearest pair 11, CIEDE2000, where the
  // game asks for 15; by day 24). The bars are in render.daylight.test.js.
  hours: Object.freeze([
    { at: 0, tint: [160, 174, 220], lamps: 1 },
    { at: 4.75, tint: [160, 174, 220], lamps: 1 },
    { at: 6, tint: [226, 196, 206], lamps: 0.5 },     // the first light
    { at: 7, tint: [255, 230, 214], lamps: 0.1 },
    { at: 8.5, tint: [255, 255, 255], lamps: 0 },
    { at: 16.5, tint: [255, 255, 255], lamps: 0 },
    { at: 18.5, tint: [255, 222, 200], lamps: 0.15 }, // the golden hour
    { at: 19.75, tint: [234, 190, 190], lamps: 0.55 },
    { at: 21, tint: [172, 176, 216], lamps: 0.95 },
    { at: 22, tint: [160, 174, 220], lamps: 1 },
    { at: 24, tint: [160, 174, 220], lamps: 1 },
  ].map(Object.freeze)),
  // How far a settlement's light reaches, in hexes, by its kind.
  reach: Object.freeze({ hamlet: 1.1, village: 1.45, town: 1.9, keep: 2.1, fort: 1.6, tower: 1.3 }),
  glow: Object.freeze([255, 158, 66]),
  strength: 0.62,     // of the light itself, at its heart
  flicker: 0.05,      // it breathes by this much (not under Reduce Motion)
  minReachPx: 5,      // seen from far above a light is still a point
  lookEveryMs: 20000, // how often the clock is read
});

// The moves of the three rivals of a first dynasty (PLAN-PHASE25 25C; battle/rivalMoves.js). Each is told before it comes, and each has an answer. Before, the Legion and the
// Horde fought alike (37 small raids a fight, the largest a seventh of their men) and nothing of the Covenant could be seen: the later rivals each have a trick of their own.
// Free Folk: STRIKE_BACK (config/battle.js); Ashen Host: config/ashen.js; Sea Kings: config/sea.js; the Usurper: config/crown.js.

export const RIVAL_MOVES = Object.freeze({
  fromTier: 2,            // a rival's first regions already show it (not the Dragon's Lair: there the Dragon is what comes, told and dodged)
  byPersonality: Object.freeze({ aggressive: 'charge', defensive: 'eye', swarm: 'riders' }),
  capitalEvery: 0.75,     // at their capital the move comes this much sooner each time

  // Crimson Legion, the Charge: the horn calls, and every settlement sends its men at ONE of yours, never at a War Camp. (A Militia Captain left alone with a small army
  // won 65 such battles in 100 before it, 24 with a first Charge after 8 s that could fall on the camp, and 46 with these two rules; fought by hand it is 96 and 96.)
  charge: Object.freeze({
    firstSec: 20,         // seconds after the opening grace
    lookSec: 4,           // nobody to send or nobody to send them at: it looks again after this long
    everySec: 26,         // ... and between a Charge and the next horn
    warnSec: 5,           // from the horn to the march
    share: 0.75,          // of each garrison
    keepShare: 0.3,       // of the keep's
    minTroops: 8,         // all of them together: with fewer no horn sounds
    between: Object.freeze({ waves: 1 }), // how its AI plays meanwhile (battle/ai.js PERSONALITY)
  }),

  // Violet Covenant, the Eye: it rests on one of their settlements and makes its walls hold more. It turns to where most of your men are marching.
  eye: Object.freeze({
    def: 1.75,            // the settlement's defence under the Eye
    away: 0.8,            // ... and of all their others: they trust in it
    lookSec: 10,          // it looks round this often
    glideSec: 2.5,        // and while it is on its way it guards nothing
    blindSec: 10,         // the settlement under it falls: it sees nothing for this long
  }),

  // Amber Horde, the Riders: every settlement sends a few at a gallop, each to another of yours, the weakest first.
  riders: Object.freeze({
    firstSec: 6,
    lookSec: 4,
    everySec: 24,
    warnSec: 3,
    share: 0.3,
    speed: 1.7,           // x the march speed
    targets: 3,           // settlements of yours they ride at, at most
    minTroops: 4,         // of one settlement: fewer stay at home
    between: Object.freeze({ waves: 1 }),
  }),
});

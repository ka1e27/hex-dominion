# Phase 25: The map at your hour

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

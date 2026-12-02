# Phase 17: Honest numbers, a defeat that explains itself

Status: **built, 2026-10-29; further rounds 2026-11-26 and 2026-12-01** (17A's kill rule, 17C to 17G). Lead: the Claude
session (small enough to do without engineers).

**Why this phase.** A first-session playtest (tools/playtest.mjs, desktop, seed 7) won its third battle by sending 244
troops into a keep that had grown to 98, and the results card read **"3 killed · 0 lost"**. The card's two battle numbers
were wrong in every fight, and the one tip a losing player gets never said what actually beat them.

## 17A. Every casualty counted
- **The bug.** `battle.stats.lost/killed` were only credited when a squad died in a field clash (its troops at the start of
  that tick) or a site was captured (its last garrison). Nothing ground down in an assault was counted, on either side;
  squads that died assaulting a site, tower arrows, Firestorm, scorch and burn, Blood Price, the Dragon's breath, the
  Tide and Broadside were never counted at all.
- **The fix.** `battle/casualties.js` `casualty(battle, owner, amount, by, at?)` is called wherever troops die: the clash
  and assault trades tick by tick (both sides), the few left under the death threshold, arrows, Firestorm, scorch/burn,
  Blood Price, Dragon breath, the Tide (sea and the Throne's borrowed one) and Broadside.
- **Whose kills (second round).** `by` is the owner whose troops, towers or powers did the killing.
  - `killed` counts only `by` = the player. Aggressive, swarm, raider and Usurper factions also storm Free Folk sites in
    the same arena, and the first round counted both sides of those fights as the player's kills: 39 of 330 bot battles
    over-counted, by up to 39.
  - `lost` still counts every troop of the player's, whatever killed it.
- **Bookkeeping only.** No rule reads these numbers. A/B against `main`: byte-identical final battle state apart from
  `stats`, over nine fixture battles ("0 lost · 2 killed" became "82 lost · 54 killed"), over 330 full bot-vs-AI
  battles on four real worlds (aggressive, defensive, swarm and passive rivals), and over 432 on special worlds:
  - 9 Tide Fortress battles
  - 18 Dragon lairs
  - 3 Throne of Ages battles
  - 54 against the Ashen Host, 63 against the Sea Kings, 15 against the Usurper

  None crashed, and no count went negative or non-finite. Broadside, a General's ability, is not exercised: the harness
  fights without Generals.
- **Tests.** battle.casualties.test.js: with zero growth, troops are conserved exactly (a failed assault loses all it
  sent; a capture kills the whole garrison, and lost + new garrison = sent). A faction taking a Free Folk hamlet adds
  nothing to `killed` (this test fails on the first round's rule).
- **The card.** "killed" and "lost" now sit side by side on the victory card whatever else it shows. The clock fills an
  odd row of gains before them, or follows them (checked in a real browser for all 8 combinations of crown bonus, perk
  and the Tide, at 390 and 1440 px).

## 17B. The defeat names the settlement that broke you (BACKLOG "small polish")
- **What gets recorded.** `stats.fellAt { [siteId]: troops }` holds the player's losses against each site (assaulting it,
  or under its arrows).
- **When a site is named.** `costliestSite` names one when it holds at least `AFTER_ACTION.minLost` (10) troops and
  `minShare` (40 %) of everything lost.
- **What the card says.** app/defeatTip.js turns that into the tip: where, how many, and the advice for its kind.
  - keep: regrows, so take the settlements around it and hit it at once (with Rally)
  - fort: soften it with Firestorm, or take its neighbours first
  - tower: arrows, so march around it or take it early
  - Gate
  - your War Camp: retaken after the enemy took it
  - anything else: squads arriving one at a time feed a garrison

  Example: "64 of the 98 troops you lost fell at the hamlet of Kilwick. Squads that arrive one at a time just feed a
  garrison: send from several settlements at once, or use Rally."
- **Powers.** A tip never names a power the player can't use (Iron Will, Holy Ground, not unlocked).
- **The Retreat card too.** A battle is only lost when you hold nothing, so most failed attacks end in a Retreat. That
  card now reads "No harm done." and then the same line.
- **On the map.** A red ring pulses on the named settlement behind the card (`DEFEAT.markPulseMs`; none under Reduce
  Motion).
- **Fallbacks.** With no site standing out, the old situational tips stay. "You are trading troops badly" was tuned on
  the broken counts and would have fired on most defeats: it now needs lost > 2 × killed (`AFTER_ACTION.badTrade`).
  Measured over 126 bot defeats and 77 wins: wins run 1.22 at the median, defeats 0.85, the worst tenth of defeats 1.9.
- **How often a site is named.** 39 of 126 bot defeats named a site in the first round. 17F measured where the rest fell:
  mostly not "all over the field", but defending the player's own settlements.

## 17C. More of the loop made visible (extends 16C)
- **The gap.** 16C's green ▲ followed only a War Council purchase. Other choices also make a frontier region easier, and
  nothing on the map said so:
  - a Work, which helps the battles next door
  - a General's skill (the card credits its default commander)
  - a mercenary hired
  - a Boon (some change attack or the War Camp, like Blood Price; Kingslayer thins a keep's starting garrison)
- **Now.** All of these mark the region ▲ for 20 s, as the council does.
  - **One toast, not two.** A Work's own toast carries the news: "Barracks built in Lowshire · ▲ Corworth is easier now".
  - **Generals.** A skill or a hire posts "▲ Corworth is easier now", which waits until the Generals panel closes.
  - **Boons.** app/boons.js takes the labels just before a pick (`services.labelMarks`, the world scene's own
    frontierRanks / noteEasier) and posts the news once the draft, and a Duo's reveal, have closed.
- **Not covered.** A Relic, claimed in the conquest's own moment (the Seer's Lens, for one, scouts every region).
  The map is busy with that conquest just then.
- **A check at last.** 16C had none (probes and screenshots only). `node tools/check.mjs --only=marks` (tools/labelMarkChecks.mjs)
  covers desktop and phone. A search finds each stage, so a retune never breaks it:
  - a Work that changes nothing: no ▲ in its toast, no mark
  - a Work that flips a neighbour: one toast with the ▲, and the mark
  - the marks gone 20 s later
  - a council purchase: the ▲ toast once the council closes, and the mark
  - a Boon picked through the HUD's chip and the draft: the ▲ toast once the draft closes, the mark, and no stale toast
  - `window.__hd.improvedRegions()` (dev) lists the marked regions.

## 17D. Small fixes
- **Plurals.** The keyboard cursor's "1 troops", the streak chip's screen-reader "1 seconds" and the Chronicle's "Best Daily
  · 1 crowns" now read singular. A scan of ui/, app/, scenes/ and meta/ for a number printed before a common noun (regions,
  troops, crowns, seconds, stars, ...) found no others that can reach 1.
- **tools/playtest.mjs** reached the founding again. After `conquerRegions(999)` the claimed Relics played their moments
  one after another over the HUD, so the Realm press only skipped one claim. It now taps each moment away (Relic, duo
  reveal, Boon draft) like a player. The phone run plays through Found a Dynasty and the first Dynasty II battle, with no
  console errors.
- **tools/firstHourBot.mjs** never attacked on a phone: its on-screen test kept 420 px clear for the desktop region card,
  which is below zero at 390 px wide. It now uses the phone's own margins (the card is a bottom sheet there).

## 17E. What the audits outside the gate found (third round)
- **tools/hints.mjs:** ALL HINTS PLACED at all seven viewports, measured after every frame (worst pointer 6.8 px, inside the
  8 px rule).
- **tools/iconcheck.mjs:** every icon centred, every icon button's touch target at least 44 px.
- **tools/a11ycheck.mjs** found one real miss. On a phone, Settings' Text size choices (Normal / Large / Larger) were 36 px
  tall, under the 44 px touch target DESIGN §7.5a requires. a11y.css raises them to 44 px on a finger, like the council's
  tabs. Now ALL ACCESSIBILITY CHECKS PASSED; the options and textaudit sections are green (618 checks).
- **A stale toast,** found by the new Boon step. "A Boon awaits: tap the Boon chip" is posted when an offer appears. Tapping
  the chip while it showed parked it in the dialog's toast queue, and closing the draft brought it back out, after the
  Boon was chosen. Opening the draft now withdraws it (`toasts.dismissId('boon-pending')`), and the check asserts it.
- **Measured, not changed:** how long Easy and Fair Dynasty I fights take. Six worlds, the closest-to-the-line rung that
  reads Easy or Fair in each region:

  | Policy | Label | Won | Median | Over 150 s | Long fights: only the keep left |
  |---|---|---|---|---|---|
  | Optimiser bot | Fair | 72 of 117 | 141 s | 50 | 15% of their time |
  | First-timer (balance.mjs decideHuman) | Fair | 45 of 117 | 189 s | 64 | 35% of their time |

  Near-even fights run long for both policies, and most of that time is spent before the keep stands alone. This is not
  a keep-specific wall; it is a lead for a future pacing pass.

## 17F. The defeats the card could not explain (fourth round)
- **Measured.** An instrumented copy of the sim tagged two kinds of loss: field clashes, and the player's own garrisons worn
  down by an assault. It ran over 185 bot defeats and 276 first-timer defeats on six worlds (harness timeouts count as
  defeats: a stuck player retreats, and the retreat card says the same).
  - **Bot, no site named (121).** On average 75 % of the losses were garrisons a counterattack overran; 105 were over
    half. Field clashes were only 6 %.
  - **First-timer, no site named (72).** The losses were spread over the sites it attacked (62 %), and 27 % were its own
    settlements.
  - **The forts' line was often wrong.** "Forts defend at 1.8×" showed whenever the region had a fort. In 25 of the bot's 30
    such cards the forts had taken under 10 % of the losses.
- **Now.**
  - **`stats.lostHome`** (battle/casualties.js `garrisonCasualty`): the player's troops lost defending their own
    settlements.
  - **A new line.** It shows when no site is named, the player sent troops, and at least `minShare` of the losses (and
    `minLost`) were lostHome: "62 of the 69 troops you lost fell defending your own settlements. Leave troops behind when you
    send: a settlement you empty is the first the enemy takes back." The retreat card says it too.
  - **No send, no line.** A player who never sent anything is told how to send instead ("Drag from your War Camp...").
    The bot never sent in 9 of its defeats.
  - **Forts.** The forts' line now needs the forts to have taken `fortShare` (25 %) of the losses.
- **Result** (the same defeats, the shipped code):

  | Policy | Defeats | A specific line before 17F | After |
  |---|---|---|---|
  | Optimiser bot | 185 | 64 | 163 (99 own settlements, 64 a named site) |
  | First-timer | 276 | 204 | 234 (30 own settlements, 204 a named site) |

  The forts' line now shows on 1 bot card (was 30) and 5 first-timer cards (was 13).
- **Checks.**
  - Unit tests: the line; a named site still wins; a garrison of theirs is not "your own"; no line without a send; the
    forts' share.
  - A sim test: a counterattack takes a village of yours. lostHome is the whole garrison; killed is what it cost them.
  - A/B against main: byte-identical battle state over 330 + 432 battles.
  - A real browser at 1440 and 390 px: four lines on a phone.

## 17G. The title's Continue moved under a returning player's press (fifth round)
- **Found** by `npm run shots`. Its welcome-back step failed on main too: "timed out waiting for world after Continue", 2 of 2
  full runs. A diagnostic copy showed the press had opened the Challenges hub.
- **The bug.** The title showed its Challenges button only once the challenge kit had loaded (`challengeMode.unlocked()` read
  the kit). The kit preloads 2.5 s or more after the boot. Then the button appeared, and the centred column moved Continue up
  32 px on a desktop and 28 px on a phone. This hit every returning player with a conquest, at about the moment they reach for
  Continue; the press landed on Challenges, or on nothing.
- **The fix.** `unlocked()` reads the save at once, through a small boot module, `meta/challengeUnlock.js`.
  `meta/challengesState.js` re-exports it.
  - **Why a new module.** Importing challengesState.js itself would have pulled six lazy modules into the boot; this adds one.
    Load time sits close to budget (title 3.3 s of 3.5 s on Fast 4G).
  - **Callers.** Everything that opens the kit (the hub, a play, a resume, Settings) already loaded it first.
- **Checked.**
  - A probe sampling Continue for 6 s from the first title frame: main moves 32 / 28 px; the branch is still, with Challenges
    shown from the first frame.
  - The desktop and phone flows of `tools/check.mjs` gain the same assertion. It fails on main (y 525 -> 493) and passes on
    the branch. clickReal waits for a settled target, which is why the gate never saw the jump.
  - `npm run shots` completes again: 48 screenshots, no page errors.
- **Settings had the same fault.** A probe watched every button of each screen for a few seconds after it appeared, with no
  input. (The gate's guard only watches presses, and clickReal waits for a settled target.) It found one more real case:
  - **The bug.** Settings opened before the kit loaded was rebuilt when the kit arrived: main.js re-opened it. The Challenges
    button came in above the Display rows, and on a phone the banner styles came in above Save and Reset. Rows moved 52 px;
    Export, Copy, Import and Reset Save moved 312 px.
  - **The fix.** Settings no longer rebuilds while open. The kit still loads in the background; its banner styles show from
    the next opening, and the Challenges button is right from the first (it reads the save now).
  - **Checked.** check.mjs opens Settings from the title before the kit, waits for the kit, and asserts its last button has
    not moved. It fails on main (y 1579 -> 1915) and passes on the branch, desktop and phone.
  - **Also flagged, both fine.**
    - The phone region card's slide-in (designed: PLAYFEEL's bottom sheet, about 160 ms).
    - A desktop "move" of the card that was the probe measuring before the card's first painted frame; per-frame sampling from
      the first frame shows it still.
  - **Clean.** The title on a fresh profile, the world map after New Realm and after Continue, the War Council, the battle
    HUD and the victory card were all still.
- **Also this round.**
  - The Codex's War Council page explains the green ▲ and what sets it.
  - `npm run world` and `npm run balance` work.
  - tools/mobile.mjs: no layout problems at 390 and 360 px.
  - Frame times A/B against main on the same machine: equal within noise. Absolute frames are 100-180 ms here: this container
    rasterises on the CPU.
  - `node tools/check.mjs --base=/hex-dominion/`, the deployed shape with the offline reload, passes.
  - tools/offline.mjs is a v1 tool: it waits for v1's `window.__game` and fails at once. It is left as it is (v1 tools are
    reference only); check.mjs --base is v2's offline check.

## 17H. Looked into, and left as it is (sixth round)
- **A no-input probe of the remaining screens:** Realm, Regions, Generals, the War Council, Settings in the world, the Codex's
  first (lazy) open, the Boon draft and an owned region's card.
  - **Still:** all of them except the two below.
  - **The Boon draft's cards deal in, staggered** (3-11 px over 250 ms). Designed.
  - **The region card slides in from the right on desktop** (26 px over 180 ms). This first read like a late scrollbar.
    `scrollbar-gutter: stable` did not change it; it was the dock's slide, and the gutter change was reverted. PLAYFEEL
    designs the slide. Making the most-pressed panel fade-only, like the dialogs in Phase 15, would change how the game
    feels; that is the user's call.
- **An "Unbroken lost" cue in the battle timer, beside "Swift missed": built, then reverted.** On a 360 px phone at Larger text
  the pill's row (it also carries "Siege: take the Gate first") had no room, and the words ran off both edges; without the cue
  the row fits. A lost settlement already flashes and sounds, and the results card says which crowns were earned.
- **Quick Conquest's lazily loaded rule.** It can add its button to an open card the moment `meta/quick.js` arrives. It
  starts loading at the boot, so it is there long before a card can open, and it needs a late Legacy node. Not worth boot
  modules.
- **Cleanup.** The Codex's Daily and Scenarios pages read the shared `meta/challengeUnlock.js` instead of their own copy of
  the rule: 22 states compared, none disagree. A dead `easyAt` line is gone.

## QA
- `npm test`
- `node tools/checkpure.js`
- `node tools/modulepreload.mjs --check`
- a real-browser retreat at 1440×900 and 390×844 (the line fits in four lines on a phone)
- the victory card's rows in a real browser (17A)
- `node tools/check.mjs --only=marks` (17C)
- `node tools/hints.mjs`, `node tools/a11ycheck.mjs`, `node tools/iconcheck.mjs` (17E)
- the full `node tools/check.mjs`

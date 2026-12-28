# Phase 17: Honest numbers, a defeat that explains itself

Status: **built, 2026-10-29; further rounds 2026-11-26 to 2026-12-27** (17A's kill rule, 17C to 17AK). Lead: the Claude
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
  card now reads "No harm done." and then the same line. (17J: a retreat is a lost battle, so the card shows the line
  alone.)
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
  - a General's skill (the card credits its default commander; by level alone, as it turned out: PLAN-PHASE18 18O)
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

## 17I. Four audits, every claim checked (seventh round)
Four independent reviews read the live map, the save and the offline economy, progression, and the challenge modes. Each claim
was reproduced before anything changed (in a real browser, a node probe or an exact code trace). Each fix has a regression test
that fails without it: the fix was undone, the test run and seen to fail, and the file restored and compared byte for byte.
- **The live map.**
  - **A tab hidden for a moment settled every raid as repelled.** Any hide ran the away rules (`resolveAway`). Every war band
    on the march was "repelled", paying nothing and never lost; a marching Vendetta was called back and sworn again (its horn,
    leader line and Chronicle entry once more); a Welcome-back card came up after 2 s. An absence now starts at
    `FRONTIER.away.minAwayMs` (60 s, the card's own minute); a shorter one resolves nothing. Tests: a raid and a Vendetta still
    march after a 2 s hide, and there is no away line.
  - **A battle won on screen before a reload waited in the tray at 0:00.** The battle scene saves the moment the watched run is
    decided, before its results card's Continue applies it. Continue resumed the first run, so the won one held a battle slot,
    its region neither taken nor open to a new battle, until the player happened to open it. The resume now opens the decided
    run (`manager.resumeTarget()`). Unit test; frontier check 5b reloads with the second of two battles won and expects its
    results card.
  - **A raid could vanish.** Arrivals counted only the undecided runs against the cap of three, while the manager counts every
    run: a raid arriving then was refused its defense, and was gone. `processArrivals` counts every run and every run's region.
  - **A commander swap mid-battle left the Admiral's sea-lane passives behind.** `assign()` re-folded every stat but the lane
    shield, the lane speed and a mercenary's camp troops. Test, both ways.
  - **A Duel accepted with three battles running was lost:** the offer was taken before the manager refused. The check comes
    first now, and the offer stays open.
- **The save and the offline economy.**
  - **New Realm or an Import on the title, over a save, stopped all saving.** The autosave learned the save's sequence at its
    first write, from the new realm (0), so the save this very tab had loaded read as another tab's newer one. The "open in
    another tab" banner showed at once, nothing was written, and a reload brought the old realm back. The sequence is taken at
    the boot now, from the save loaded. Unit test; robust 2A (a real New Realm over a save: saved, no conflict).
  - **The region card, the Regions panel and the victory card promised other income than the HUD paid** with a Deed's
    income, an Edict or the Royal Hoard: 17.6 % too high under Age of Iron, 16.7 % too low with a full Hoard.
    `effectiveRegionIncome` applies all three (economy.js `incomeBeforeHoard`). Test: the cards add up to the HUD in each case,
    and in a scenario that pays nothing.
  - **The Welcome-back card was lost when a battle was involved.** Continue over a save with a running battle goes into the
    battle first, and every return from a battle skipped the card. It then waited unseen: the gold, the regions that
    prospered and the away report ("Brindle was occupied: retake it") were never told. A challenge's Leave later showed it,
    holding back gold since spent, and the counter read below zero until Collect.
    - The world scene shows a waiting card once the map is calm: the pull-back flown, the bounty's coins landed, nothing open
      (`showHeldWelcome`, after `WORLD_SCENE.heldWelcomeDelayMs`). It holds no gold back: the counter has shown that gold
      since the map came back.
    - A hold is never more than the treasury.
    - An absence during the battle adds to the waiting card instead of replacing it (`mergeWelcome`; an open card takes the
      next absence the same way).
    - Unit test; robust 2C: a save with a running battle, reloaded 3 h later. The battle comes first, then a 10-minute hide
      during it; after the win the card tells both absences ("3h 10m") and the counter shows the treasury. Another hide while
      the card is up adds to it too. A stale card's counter starts from 0, not "-50.0K". Before the fix the check failed 5 lines;
      undoing the merge, the floor or the late card's no-hold fails its own line, and so does undoing the frame's
      `showHeldWelcome` or the open card's merge.
- **Progression.**
  - **Masons made a free build-and-demolish loop.** A demolish gave back half of today's prices, but Masons' half price is gone
    once the region holds a fortification: building and demolishing a region's first one cost nothing (now and then a gold up,
    from the rounding) and counted for the Builder deed every time. The Merchant's half-price fort was refunded as if bought at
    full price. A fortification records what it cost (`spent`) and a demolish gives back half of that; one from an older save,
    with no record, is refunded at today's prices. Tests: the loop costs gold; the record survives a save, an occupation and a
    retake.
  - **A capital won back from an occupier wrote its throne line again** (its leader deposed once more) and counted as a
    conquest. A retake (`retaken`) is no conquest; its battle still counts for the records.
  - **Kingbreaker gave its +3 % only against the three lowest faction ids.** Deeds outlive the dynasty, and from Dynasty 2 the
    newcomer and the Sea Kings rotate in: a fourth capital toppled gave its faction nothing. Every toppled faction counts now
    (a battle is against one faction, so it still gains one +3 %).
  - **The Last Age (Ascension 10) sped the enemy squads of attacks only;** the war bands of a defense marched at 1.
    `raidEnemyStats` applies it (to Duels too).
  - **The Bounty Hunters card said "4 contract slots"** while the board held 5 with the Scribes. Edict copy can state a gain
    (`{more:k}`): "Contract slots +1".
  - **Three Deeds' goals read "Reach 1"** (Reliquarian, Crown of Ages, Ascendant). They say what their next tier asks; the
    test walks every Deed and tier.
  - **The Codex's Reliquary page closed again in a later dynasty:** it read `state.reliquary`, which does not exist. It reads
    the lifetime record, `state.generals.reliquary`.
  - **A Deed toast's seal** wore the toast type's green (red and green are the pair deuteranopes lose) and sat under the ×.
    It keeps its cream emblem, clear of the ×. Found by this round's browser probe of rare flows; goals check.
- **The challenge modes.**
  - **Kingmaker's gold kept coming in while its clock stood still** (a dialog open, the battles paused): ten minutes with the
    War Council open took a run from 11,927 to 24,959 gold, and Dailies had the same free gold to spend. A challenge earns on
    its own clock now, second for second (`clockRunning()`). Challenges check: with Settings open the clock and the gold
    both stand; closed, both run.
  - **Play from the hub mid-run threw the run away without counting it,** so a bad start could be restarted for free and the
    "first" score faked; Retry and Leave count it, as the Leave dialog says. Play settles it first, as they do.
  - **A scenario, or another day's Daily, could not be resumed after a reload** (the scenario's Resume label was built and
    never drawn; the Daily card offers only today's run), and the next Play counted it as a failed attempt. The scenario card
    and the Calendar draw the Resume, and the hub opens where it is. Challenges checks, desktop and phone.
  - **Two tabs:** an old tab's Leave wrote its stale record over a Daily finished in the other. The record is read afresh
    before every change, unless this tab's own last write failed.
  - **Stars were lit by count, not by which:** a 4:00 Dragon kill with the Unbroken crown ticked "Within 3:00". The result and
    the record keep which conditions held (an older record lights in order, as before).
  - **The hub's best crowns disagreed with the result card:** it counted every crown, not crowns per attack won (9 wins of one
    crown showed 3). One rule now, `crownRatingOf`.
  - **Scenarios locked again after a founding,** stars and all, until the new dynasty met their topic again. A scenario once
    played stays open.
  - **Kingmaker's blurb** said "End with the fullest treasury" while it scores gold earned. It reads "Earn all the gold you
    can: what you spend still counts."
  - The challenge checks were run with the fixes undone in three groups. Each run failed where its undone fix was (6, 9 and 2
    FAIL lines, the later ones knock-on), and passed again once the files were restored.
- **Looked into, and left as it is.**
  - **A Daily finished after midnight** counts for the streak and the reward only on its own day: the documented rule
    (completed today). The result card now says so. A hub left open across midnight shows the old day's card, but Play
    starts today's run, which is the right one.
  - **The Challenges entry locks again after a New Realm** until the first conquest: the documented unlock rule.
  - **Up to 2 s of income is paid twice on each return to the tab:** the frame loop pays its first gap (capped at 2 s) and the
    offline settlement pays the whole absence. At most 2 s of income a return: not worth a change to the frame loop's clock.
  - **`stateContainer.replaceState` lacks the boot's owner-table repair:** only a hand-edited or cross-version code reaches it.

## 17J. Every card says what it pays (eighth round)
Three reviews (the battle scene, the meta rules, the copy against the code) and the same method as 17I: each claim was
reproduced first, and each fix has a regression test that fails with the fix undone (undone, run, seen to fail, the file
restored and compared byte for byte).
- **A retreat is a lost battle.** The rules already treated it as one: it breaks the Conquest Streak, wounds the commanding
  General, takes Fortune Favours' share and counts as lost in a challenge. Yet the card said "No harm done." and DESIGN said a
  retreat "costs nothing but the attempt". The rule stays; the words now say it, and Retry no longer dodges it.
  - The Retreat card drops "No harm done." (17B). The attack's Retreat confirmation names the General's wound and the streak it
    ends. Fortune Favours reads "a battle lost or retreated from costs 15% of your gold", and the Daily goal "Win 8 battles with
    at most 1 lost" adds "(a retreat counts)". DESIGN 4.4 and 10.11, PLAYFEEL 3 and the Codex's Generals page say so.
  - **Retry threw away the battle that had ended, unapplied.** A lost or retreated attack, retried, kept the streak, left its
    General unwounded, skipped Fortune Favours' price, and never counted for the Bounty Board or in a challenge: a player who
    always pressed Retry could not fail "at most 1 lost". Retry applies it first, as Back to Map does. A loss that ends a
    challenge goes back to the map, where its result waits.
  - **Retry handed the Militia Captain a free General's battle** after a reload, or for a battle opened from the tray:
    `lastCommander` was set only for a battle started from the map. Retry takes the run's own commander: the Captain if the
    Captain commanded, else the same General if still free, else the best free General.
  - **Pause, then Map, froze the realm.** The player's pause held every battle, the raids, Unrest, world events and a
    challenge's clock, on a map that neither shows the pause nor can lift it. Leaving the battle view lifts it.
  - **A retreat confirmed while paused** waited, unannounced, for the resume. It goes at once.
  - **Under the Rearguard Boon the confirmation said the streak would end,** though Rearguard keeps it through a retreat. It no
    longer says so (found while checking this round's confirmation copy).
  - Tests: meta.retreatIsLoss; robust 5 (a real Retreat under Pause, Retry, then Pause and Map, after a reload); the challenges
    check (a Retry counts in a Daily).
- **Cards say what is paid.** Each now reads the payout's own function.
  - **The Defended card under Iron Frontier** ("Defenses won pay ×2 gold and Renown") showed half: "+394 reward", 787 paid.
    It reads `defenseGold`; frontier check d compares the card with the toast.
  - **The Duel's offer and its card said 3 Renown.** The Duellist deed adds to the prize, and Peace of the Crowns halves Renown
    (fractions carried). Both show `duelRenown`, from `renownPreview`: it pays nothing and is always what `earnRenown` pays next.
  - **The Merchant's "3 Renown" under Peace of the Crowns** took the full price and gave 1 or 2 (the Edict's ×0.5 on Renown
    earned), and the toast said 3. Renown bought at a stated price is exempt, like a dynasty's starting grant, and the toast says
    what was credited.
  - **The Trophy toast and the Realm's Trophy wall** showed half the attack with the Oathkeeper Boon (×2). They read
    `trophyBonus`, as the battle does.
  - **The founding's Legacy note** left out the Ascension multiplier, so its parts added up to fewer points than it paid. It
    names it: "…, ×2 for Ascension 4".
  - Tests: meta.cardsShowPaid.
- **The Codex said what the code does not.** One test per page, against the rule's own function (app.codexTruth):
  - Bounty: "51 s of that region's income". It is 51 s of the whole realm's income: a cheap and a rich region pay the same.
  - Prosperity's first level "after 1 h": it comes at 30 min ("30 min · 2 h · 8 h").
  - Generals: "XP per level 250". The next level asks 250 × the level. A General who retreats is wounded too.
  - Founding: "Each dynasty adds a star". A founding adds 3 + the level: 4 after Dynasty I, 5 after Dynasty II.
  - Works: "Each helps battles in the regions next to it". The Market raises its own region's income instead.
  - Renown: "earned by deeds, not bought". A merchant sells a little now and then.
  - Bounty Board: "Contracts 3". The Scribes and Bounty Hunters add slots; the row names them.
- **The dynasty's rules, kept.**
  - **The founding ceremony drew a new seed at every opening.** Closing and reopening it, or a reload, offered new Edicts (a
    free reroll) and a different next continent. The seed is drawn from the realm and its dynasty
    (`hash32(seed, 'founding', level)`). Test; the phase5 check reopens the ceremony (the same Edicts) and founds on the
    offered seed.
  - **A Duel under Lone Banner was commanded by a General** (its passive, XP and level-ups), the one battle that missed the
    Challenge. It goes through `commanderFor`, as every other battle does.
  - **The Bounty Board drew contracts the dynasty could not complete:** "Win a battle commanded by …" and "Use …'s ability in
    a won battle" under Lone Banner, and "Hold a defense without losing a settlement" under Peace of the Crowns (no raids; a
    Duel does not count). Test: 150 boards under each rule.
- **Battles.**
  - **A retake of a crowned region awarded crowns that are never credited.** The victory card awarded the battle's crowns,
    each with its "+25%" and chime, though crowns are fixed once won (DESIGN 4.8). It now shows the crowns the region keeps,
    not awarded, and says "Its crowns stay as first won: a retake earns none." Frontier check g loses the region again and
    retakes it.
  - **The victory card's "+X/s income" was read before the conquest.** It left out what the conquest brings: the region's own
    perk (Fertile), and on a retake the Prosperity that comes back with it ("+1.9/s" for a region that then paid 2.1/s).
    `incomeAfterConquest` conquers a copy and reads that. Test; frontier check f.
  - **Last Stand was on from a defense's first second.** "Below 25% of its troops" was measured against the keep's cap, and a
    defending keep starts far below it. It is measured against the troops the keep started with, as PLAN-PHASE8 meant ("+40%
    defence below 25% troops"), and its text says so. Test.
- **The Welcome-back card, once more (17I).** A card can wait for a calm map, for example after a battle with a panel open. A
  return to the tab meanwhile showed its own card, and the waiting one followed after Collect: two cards, the later absence
  first. The waiting card is folded into the one shown. Its gold is not held back, because the counter has shown it since the
  map came back. Robust 2D failed its 2 lines before the fix.
- **Looked into, and left as it is.**
  - **Squads at 0 troops march on without a battle Boon.** A tower, the War Camp's volley or a Firestorm can leave a squad
    empty. Only the Boon step removed such squads, so without one the squad stays on the field until its next clash: other
    squads are paired with it, and enemy squads near it wait. Removing them at once (in battle/sim.js, after the Boon step) was
    built and measured. Only 6 of the balance sweep's 1312 battles changed outcome (4 lost, 2 won), but:
    - the Hard band fell from 23 to 21 wins of 89 (25.8% to 23.6%, below its 25% floor)
    - the Penhold guard won 4 of 6 (it asks 5)
    - the Dragon Hunt scenario was won faster (98 s, not 128 s), but without its Unbroken star

    The empty squads act as decoys the balance was tuned with, so the change waits for a balance pass; it was reverted.
  - **Training resets a General's progress toward the next level.** `levelUp` sets XP to 0 on the Training path only; natural
    level-ups keep theirs. It reads as deliberate (a Festival likewise lands a region on its new level's threshold), and the XP
    bar shows it. Keeping the progress would make Training worth more: a design call for the user.
  - **The realm earns nothing while a challenge is played.** It waits parked and comes back exactly as it was left, as the
    Leave dialog says (INTEGRATION-NOTES, the sandbox).
  - **Renown bought from the Merchant is not logged as a deed.** `renown.log` keeps crowns, defenses, retakes and capitals for
    tools/campaign.mjs, and a purchase is no deed.

## 17K. A deploy never strands a returning player (ninth round)
The game is about 290 modules. One that does not arrive, or that belongs to the version before a deploy, stops all of them
before main.js runs a line, and "Charting the continent…" stayed on screen for ever. Reproduced with the version that is
live: it is cached, this branch is deployed, and one file comes 5 s late or fails once. The late file was answered from the one
cache there was, whatever version it held (`SyntaxError … does not provide an export named 'mergeWelcome'`; about 26 pairs of
old and new modules cannot link). Any connection under about 2.4 Mbit/s was exposed after every deploy.
- **One deploy, one cache** (sw.js). GitHub Pages puts one Last-Modified on every file of a deploy (measured: 57 of 57 files),
  so a deploy's cache is named by it, and a page gets all its files from the deploy its HTML came from.
  - The page is network-first with the 3.5 s limit, else it comes from the newest COMPLETE cache. Files come from the page's own
    cache, else from the network with no limit; another version's file is never given instead.
  - A cache is complete once a page of that deploy has started and every file it uses is stored, the stylesheets main.css
    imports included. Other deploys' caches go at the next visit. A page that came too late brings its deploy for the next one.
  - A return visit with nothing new asks the network for 1 file. It asked for about 290 and got "not modified". A first visit no
    longer asks for the whole game twice.
- **The boot guard** (index.html, inline and classic: it has to work when no module does).
  - The first failure loads the page again by itself, once, with fresh files. The second says what happened ("The game did not
    finish loading", "No connection", "Something went wrong (…)"), that the realm is safe, and offers "Try again" with the focus
    on it. Offline, it starts the last complete version when there is one.
  - After 1.5 s the bar fills with the files that have come. After 20 s: "Still charting the continent…", with the button.
  - A crash while main.js starts goes the same way (it had a box of its own, without a button).
- **Modules loaded later.** One failed request cost the feature for good, or until a reload.
  - The ending was written down as seen when its module did not arrive, so it never played. It is still owed, and asked for again
    after 30 s of calm map. Its module now comes before the ending starts: over a slow connection it could start over a battle.
  - The Codex and Quick Conquest ask again (at the next press; with a card 15 s later).
  - Settings > Reset kept the count of endings seen, so the first Throne of the new reign had none. An import counts the ones
    that save has had: a crowned save on a new device played the ending at once, on whatever continent it was on.
- **The realm itself.** The live version's own code played 11 realms (39 continents, up to Dynasty IX and the Crown of Ages) and
  saved 427 times, 233 of them in the middle of a battle. The new code opens every one on the same continent with nothing lost,
  each of those battles ends to the tick as it would have, and a save code of the live version reads the same. What differs is
  meant to: the card's words (17P) and the Kingbreaker's +3% against every rival it was won from (17I). Four of the saves stay in
  the tests (`tests/fixtures/realms-2026-12.json`).
- Tests: sw (13, all fail on the old worker), bootGuard (8, the real inline script), app.lazyModules (5), all mutation-checked;
  `check.mjs --only=update` (also in the `--base` gate) plays a deploy with a late, a failing and a missing file, and an update
  cut short by the network, in a real browser. With the old page and worker it fails.
- When a deploy brings this worker to a player who has the old one, the page of that visit is already guarded. The new worker
  takes over once the old one has finished its requests, usually within seconds.

## 17L. The map's panels and presses (ninth round)
Reproduced one by one in a real browser, on a phone and on a desktop, before anything was changed.
- **"Found a Dynasty" never showed.** The hint looked for a button named "Realm"; it is "Realm stats". Picked but invisible, it
  also kept every later calm hint waiting. A test now holds each hint to a button that is there.
- **Settings > Copy copied an old save** and said "Copied": it took the code already in the box. It always makes a new one; the
  box is empty when Settings opens.
- **The second building nobody asked for.** From the lower of two empty slots the building goes into the first, and the chooser
  waited for the lower one: it stayed open, and the next press bought another. It closes when the building lands.
- **A surrender during its own battle.** The region was conquered and paid twice, or the battle was lost. While a battle for it
  is fought, a region offers no surrender: its button says "Watch the battle".
- **Settings changed on the title** (or in a challenge) were gone after a reload, because the realm may not be written there.
  Only the settings go into the save now; nothing else in it moves, and a tab that is playing is not disturbed.
- **Touch.** A label tapped inside a dialog says what it means at the finger, over the dialog (its toast came only after the
  dialog closed). A finger held longer than 0.45 s on a region opens its card like any tap: only a battle has a long press.
- **Keyboard.** After Accept Surrender or a Quick Conquest the focus goes back to the map, so the arrows go on working. The x and
  the backdrop close "Keyboard controls" while it waits for a key (on a phone no key ever comes).
- **Smaller.** M twice: the toast's icon goes with its words. The Codex's revisited hints put the player's Hints setting back, and
  the switch forgets a realm that was replaced. "Replay tutorial" during a challenge restarts the realm's hints, not the
  challenge's. A commander picked for a region no longer follows its number to the next continent.
- Tests: 7 new (input, hints, works panel, robust, app), mutation-checked; `check.mjs --only=panels` (three pages side by side,
  25 s): 18 of its checks fail on the code before.

### Presses that did more than was meant (`game/ui/press.js`; the rules are in DESIGN 7.5b)
Found by double-clicking every control of every panel, tapping all over the map, holding every key, and tapping on through the
end of a battle. The figures are the live version's, measured again at the end.
- **A second click chose what the first one had uncovered:** 36 of 393 double clicks pressed something else the second time.
  "Continue" picked a Boon for the whole dynasty, unseen (on a phone), or threw the offer away (on a desktop); "Scout" paid 158
  gold for the scout and 2,140 for the Sabotage that took its place; a skill was taken for good before its question could be
  read; "Build…" bought a Barracks; a row of the Regions list, or a spot on the map, attacked. Now none of 396: a press acts
  only on what was there when it began.
- **One tap on a phone's map did two things.** The tap opens the region's card, and the click a phone sends after it landed on the
  card: 31 of 102 cards opened with one of their own buttons pressed. Now none of 102.
- **Renown went twice.** The next Festival (3, then 8), Training level, mercenary and Reroll wait for a click of their own.
  "Heal" goes once the General is well, and "Respec" slid into its place: a double click near its edge cost 5 more and the skills.
  A power or an ability pressed twice was armed and called off, or spent both its uses.
- **What comes up by itself took a press that was on its way.** A tap still meant for the battle cut the victory scene to about
  0.1 s (7 of 8 battles). As the Relic's moment ran out, a tap or Enter picked a Boon (12 of 12). Enter pressed "Continue" or
  "Retry" as the result card opened (8 of 8), and one tap pressed "Attack it" on the card of a Quick Conquest that had failed.
  Such a card takes no press in its first 0.3 s; the scene can be skipped from 0.7 s after the last blow.
  - Escape was the worst of them: the ending begins by itself once the map is calm, and plays once. An Escape that was meant for
    something else skipped it for good, and one held on the Relic's moment put the Boon off unseen.
- **A slow phone.** While a battle is built the page hears nothing, and the player taps again: a Boon picked unseen in 8 of 8
  tries. All of this goes by when the finger pressed and when the picture changed, not by when the page got round to it. An answer
  counts as seen after 0.3 s.
- **A timer moved a button from under the finger.** The notes of Copy and Save the map, the Demolish question, a battle's chip in
  the tray and a war band's line on the region card wait until the press is over.
- **A held key repeated.** Space flipped the pause 15 times in a second, Enter hired one General after another, and held on the map
  it opened a region's card and attacked. Escape closed Settings and the card behind it. Only the arrows go on.
- **What must stay quick is.** The first version made every dialog deaf for 0.4 s, and three quick clicks on Buy bought one level:
  the older checks caught it. A panel somebody opens answers at once, and gold upgrades and switches count every click. Every
  control was double-clicked once more for the opposite mistake: no click that was meant goes nowhere.
  - Nor does a key's second press. A later version took it for a double click: Enter opened a region's card, and a quick player's
    next Enter no longer attacked. The accessibility check caught it. A key goes on only while it is held, or when it is pressed
    again for want of an answer.
- Left as they are: the Welcome-back card (harmless, and pressed by habit), Firestorm's "tap again to unleash", and the toasts,
  which have a rule of their own.
- Tests: `ui.press.test.js` (21), `input.test.js`, `check.mjs --only=presses` (three pages side by side, 90 s; 57 checks, 36 of
  them fail on the live version). Each rule was undone on a copy: all 44 in press.js are noticed by a unit test, and 31 there and
  in the panels by a browser check. Seven of those slipped through at first, mostly because another rule covered the case, and got
  a check of their own.

## 17M. What the cards say about the late game (ninth round)
Three reviews (the world screen, the late game, effects against the code). Every finding below was reproduced first.
- **The scout report is the battle's own field.** It described a field of its own. Measured on 182 regions of 6 worlds: 10 of
  28 Siege regions promised "a straight fight" behind a Gate that bars the keep; gate, shrine, bandit and harbour stood there
  as code words; 19 regions had towers whose reach is not the 2.6 hexes the notes said (the Ancient Tower 4, at night half).
  - It is built with the fortifications the occupier captured from you, so "your old Walls" and "your old Arrow Tower" are in it.
  - The notes say what decides the fight: the Gate first ("Champions first, then the Gate, then the keep" at the Throne), your
    old Walls with their factor, towers on the way to the keep with their real reach. The weak point counts defence (veterans,
    Walls), not only the garrison, and only the group that holds it is marked.
  - It was remembered by level alone: an upgrade bought with the card open changed the odds but not the report.
- **One name for one thing.** Scout report, spoken cursor and defeat card take a settlement's name from one place
  (battle/features.js `siteKindName`): "Harbour", "the Barrow Knight's post", "your old Arrow Tower".
- **Names inside sentences.** "Occupied by the The Usurper", "held by Crimson Legion": his name brings its own article, the
  others need one. `theFaction` and `leaderOf` (core/format.js) make every such sentence; his fall has Chronicle lines.
- **The late rivals' numbers.** The card and the Codex gave the plain ones: the Fallen's share without Gravebreaker, the
  Rising without the Seal of the Margrave or the 9th Ascension's Quickening, the Tide, the borrowing, the lanes without the
  Astrolabe, and raiders under Peace of the Crowns, who never come. Both ask one function now (meta/edicts.js `lateRivals`).
  - The Usurper's other regions said he borrows every rival's weapon. He does that at the Throne only.
- **The Drowned Crown at the Throne.** "The Tide never floods your squads", but the Tide the Usurper borrows did.
- **The ending's scroll** gave the number of rivals who lost a capital as "Rival capitals toppled". More may have fallen; only
  the rivals are recorded, so it says that.
- Tests: 20 new or extended (core.format, meta.intel, ui.intel, app.defeatTip, app.codexTruth, phase12, phase13), each
  mutation-checked; the new scout tests fail on the code before, each on its own assertion.

## 17N. The forecast plays the battle (ninth round)
What a held drag says about its send ("Send 30 → capture, 12 left", the green or red arrow) and the chip under a settlement of
yours that is attacked ("−14 · holds", "falls, 6 short") were two formulas beside the rules, and knew few of them. Measured
against what then happened when nobody gave another order:

| | Wrong before | Wrong now | "N short": that many more were enough |
|---|---|---|---|
| A send | 3 to 26% by Boon | 0 of about 9,200 | 27% before, 98% now |
| An attack on your settlement | 29% of 14,995 | 0 of about 47,000 | 937 of 939 now (garrisons under their cap) |

- **Both play the battle on** with its own `step()`, on a scratch copy (`trialOf`, battle/sim.js), until the settlement falls or
  the last squad bound for it is gone, for at most `FORECAST.maxSec`. So Boons, an ability, veterans, Champions, the dead who
  rise, arrows and squads on the road, orders given under Pause, supply lines and help already marching count as they will.
  Only new orders are left out, yours and the enemy's.
- **"N short" counts marching troops,** the unit of "Send 30", and is played too: the bigger send's longer fight lets the
  garrison regrow. It was the number of defenders left. A settlement that falls with its keep says "falls": no garrison saves it.
- **It follows the battle under a resting pointer** (every `FORECAST.refreshMs`). It stayed as it was at the last pointer move.
- **Night.** The badge hides a garrison behind "?", but the tooltip, the arrow's colour and the spoken cursor gave its size away.
  They say "garrison unknown", and the arrow stays gold.
- **The Throne's ward.** His keep cannot fall before he has borrowed 3 weapons, whatever you send, and nothing said so: the
  arrow was green, or asked for more troops. It says "Warded until he has borrowed every weapon"; the Codex has a line too.
- **No battle changed.** The sim and the bots never ask a forecast: 43 whole battles end in the same state, byte for byte.
  What a forecast costs in the browser, and how it no longer holds a frame: 17AG.
- Tests: battle.forecast (every rule in a close fight, against the real send or attack on a copy), ui.forecast, app.codexTruth;
  mutation-checked. The old formulas fail 14 of its 18 sends and 11 of its 12 attacks. Two browser checks (desktop: a resting
  pointer; Night: the spoken cursor) fail on the code before.

## 17O. An effect does what its words say (ninth round)
An audit played every Boon, Relic, ability, Edict, Work and fortification against its own words. What it found, each with a
test that fails on the code before:

- **Broadside did nothing on a land continent.** Settlements were marked coastal only on an archipelago (1 dynasty in 3), while
  Generals stay with you for good. Every continent marks its coast now: 58% of regions have a settlement on it.
- **An ability with nothing to do took its one use in silence**: Broadside with no enemy on the coast, Raise the Fallen with
  nobody fallen, Fortify with no camp left. The press is refused, says why, and the use is kept (`abilityBlocked`).
- **The Admiral came first for regions without a coast.** Every skill of theirs needs the sea, so there they come last.
- **Dragonscale made the last upgrade worthless.** A level II fortification already fights as III, and there is no IV. The card
  still sold III, showed the effects without the boon, and the bigger price drew bigger raids. Nobody sells that step now (the
  card, the Merchant, the Fortify contract's count), and the card shows what the fortification really does: a ring among the
  level pips for the level Dragonscale adds.
- **Under Grand Festival the slots opened late.** "Unlocks at Prosperity II · in 59m" counted at the plain rate. The slots,
  the region's Prosperity line and the Codex use one function now (`prosperityAt`), Harvest Festivals included.
- **The region card's Works and Fortifications rows.** The words of the Stables and the Arrow Tower were cut off on every screen.
  On phones the "..." of the Arrow Tower, the Militia Hall and the Watchtower lay under the Upgrade button: a tap meant to
  demolish one bought its next level. The price stands under the word now, and no text is cut at any text size. No check had
  ever looked at this card; the text audit does (desktop and two phones, three text sizes).
- **What you won from a rival did not count when they came to you.** Kingbreaker (+3% attack against a faction whose capital
  fell) and Trophies (+5% each) worked when you attacked, not in that faction's raids and Duels, so a Trophy won by beating a
  Vendetta did nothing against the next one. Both count in every battle against it (`foeAttackMult`), and the odds a raid shows
  count them too, with Nemesis against a Vendetta: before, the odds did not move with that deed though the battle did.
- **Kingslayer, "in every battle", left out defenses.** A raider's keep that stands beside the region starts 20% lower as well
  (about one defense in four has one).
- **In a defense or a Duel the raiders' camp was taken for yours.** Martyr's Crown ("when your camp falls": +30% troops and
  +25% strength for 15 s) went off in the first second of every one. The Lantern kept the dead down around the raiders' camp
  instead of yours, Pay the Bonus paid a captured raiders' camp rather than your keep, and two small pops showed in the corner
  of the map. One place says now which camp is yours, what your headquarters is, and where to show something that has no place
  of its own (`warCamp`, `headquarters`, `homeSite` in battle/owner.js).
- **The Gravewarden slept against the Ashen Host.** Their share of the slain attackers never joined you when the attackers were
  an Ashen war band, the enemy whose dead they are meant for. Both rules apply now, one after the other.
- **Charge replaced the veterans' strength instead of adding to it.** A squad from a captured Bandit Hold hits 1.69 times as
  hard; under Charge it hit 1.3 times as hard, less than without it. It is 1.69 × 1.3 now.
- **On Holy Ground a cut changed nothing.** Its garrisons start at no more than twice their cap, and a Sabotage, a Plague, a
  fallen capital or Kingslayer was taken off before that limit, so a deep garrison started just as large: up to 13.5 Steel
  prices for nothing. What is cut comes off the start now, in the battle and on the card.
- **A paid Sabotage left the card where it was.** On deep regions garrisons start far above their cap, and the card counts them
  to twice the cap, so cutting 15% off six times the cap showed no difference. On middling ones it promised twice what the cut
  brought. Measured over 3,404 regions of 48 campaigns, each fought with and without a 30% cut, by the bot and by a patient
  player: +14 points of win chance while a garrison starts within its cap, +6 beyond it, however far. One rule for every cut
  now (`DIFFICULTY.cutCredit`, `cutCreditFrom`; the misfit over nine sizes fell from 148 to 13).
- **The Sabotage button says what it buys.** "Chance then: about 3 in 4", or "still about 2 in 3", in the card's own words and
  spoken with the button; when gold is short the line says how much is missing, as before. It is the button's second line: under
  it, it made a phone's card 20 px taller and pushed the commander out of sight. In the button it takes no room (a phone's button
  is 44 px tall anyway), nothing moves any more when the gold passes the price, and the card is whole on a 390 x 844 screen.

## 17P. Odds that hold on every world (ninth round)
The label audit that belongs to 17O was run on worlds nobody had tuned the card on. It was off there, in the live version as well: 17
of 157 kinds of region on worlds 13-36, against 1 of 153 on worlds 1-12, the ones Phase 15 had fitted it to. A Fair Usurper region
was won 47% of the time where the card said 74%, a Fair Flooded one 52% for 75%.

- **Holy Ground never read Easy, however strong the army.** Phase 15 had set a limit there ("its fights top out near 70-75% won"). Over
  8,928 fights that is not so: at two to three times its strength it's won 91% of the time, and close to its strength 61%. The card
  said 71% to both. The limit is gone, and Holy Ground has a line of its own: with no powers in the fight, the dynasty makes hardly
  any difference, the depth does.
- **The limit had hidden part of the evidence.** The simulated player waits after a loss until the card reads a quarter better. On Holy
  Ground it never could, so whole campaigns stopped there (world 20 in its first dynasty) and their later dynasties were missing from
  the audit, which said nothing about it. Now it names every campaign that did not finish, and fails.
- **The Free Folk were read like a rival.** At the same strength they're the easier fight up to the fourth dynasty (the second: won 73%,
  read 62%) and not from the fifth on (the seventh: 54% for 69%). On Holy Ground they were won 83% of the time and read 49%. The few that
  sit beyond the second ring start at 4.6 times their caps, more than the card counts: won 45%, read 74%.
- **Two traits together.** The audit looked at one trait at a time, so two rules that pull opposite ways cancelled out: "capital" read
  right. Looking at every pair, on worlds 13-72, 45 of 340 were off by 8 points and more. Behind the widest:
  - **The Fallen's capitals** were won 58% of the time in the fifth ring and 50% beyond it, where the card said 76% and 80%. Every
    Rising is a share of the keep's whole starting garrison, several times its cap that deep, and the card counted that garrison only up
    to a limit. Everybody else's capitals were a little easier than said.
  - **A Raid** is won by holding its three Shrines. The Free Folk never march, so nobody takes one back: won 79%, read 57%. Rivals do:
    68% for 77%.
  - **The first dynasty's deepest rings** were won 66% of the time and read 80%: depth counts for more there than later.
- **A calibration of the same size with other numbers in it,** 45 as before. The factors for each other twist, the Crown, Ascension, Gold
  Mines, Monasteries, Ruins and the steepness of each tier are gone, as they brought nothing on worlds the fit had not seen. A test makes
  sure that every number left is read.
- **How it was chosen.** 108,026 fights on 72 worlds, by the hasty bot and the patient player. Each shape was fitted on five sixths of
  the worlds and judged on the last sixth, in turn. `tools/labelFit.mjs` does it in seconds from the audit's rows (it replaces the Phase
  15 script), and the audit reports the pairs (`pairsOff`).
- **On twelve worlds that no fit has seen** (73-84, 18,588 fights) 4 of 154 kinds of region are off, where the card before had 22 of 155.
  Over all 84 worlds (126,614 fights) none of 158 is, where it had 11, and 2 of 350 pairs are, where it had 48: Ruins from the fifth
  dynasty on (9 points easier than said) and an aggressive rival's second ring (12 harder).

  | On 84 worlds | Easy | Fair | Hard | Deadly |
  |---|---|---|---|---|
  | Won | 95% | 75% | 48% | 15% |
  | The card said | 95% | 74% | 48% | 16% |

- **What a player sees:** one card in four changes its word (those that read easier now were won 76%, those that read harder 55%), on
  Holy Ground two in three (86% and 40%), and every second capital of the Fallen reads harder. About as many cards read Easy, Fair, Hard
  and Deadly as before.
- **What it does to play** (12 worlds, a patient simulated player who picks fights by the card): 13 minutes of a seventh dynasty go into
  lost battles instead of 26, 7 instead of 23 under the Crown, and the longest wait for a conquest is 24 minutes, not 41. Quick Conquest
  wins 98.5% of its battles with a General and 97.8% without (the guard wants 95%). Boons at the end of the first dynasty as before.

## 17Q. A phone held sideways (ninth round)
The checks knew one phone on its side: 844x390, the whole glass. With the browser's own bars it is 310 to 340 px high (280 on a small one),
and an iPhone's notch takes a strip at the side. A desktop window at 200% zoom is 720x450. The game was hard to play there, and the live
version is the same:

| Before → now | 740x310 | 844x340, a notch | 592x280 | 720x450 |
|---|---|---|---|---|
| Height the battle has to itself | 80 → 193 px | 111 → 202 | 47 → 161 | 220 → 333 |
| Of the War Council's first five upgrades, whole at once | 0 → 4 | 1 → 5 | 1 → 2 | 2 → 5 |

- **What stands above and below the map elsewhere stands beside it** (`styles/components/lowscreen.css`; the bounds are `LOW_SCREEN` in
  `ui/screen.js`): 540 px wide or more, 480 high or less. The region card is a column at the right; a rival's words, the notices and the running
  battles run down the left edge (`layoutLowLane` in main.js: it is measured, as everything above it can grow). In a battle its line
  is at the top left, the powers go down the right edge (two columns under 300 px), the send row is at the bottom, and the
  camera frames the settlements between them. The War Council has two columns, a Boon draft its three cards side by side, the founding
  ceremony one line of title, "?" and X (the row of steps is left out: the line over the title says "step 1 of 5").
- **What could not be done at all:**
  - The victory card's Continue lay below the screen, and nothing scrolled to it. A result card's buttons now stand outside the part that
    scrolls, on every screen; sideways the card is wide and there is nothing to scroll.
  - A merchant's offer opened over the region card, its buttons off the screen.
  - A challenge's result had Retry and Back below its fold, a long away report its Collect.
- **The first minutes.** On 35 to 40 of 100 worlds the realm opened without the region that the first hint is about; it is now framed first
  (0 of 100 miss it, at every size). A player who went on moving the map after "Drag to move the map" stopped the view on its way to that
  region, and "Tap a glowing region" never came: now the view sets out once the hand has rested for half a second, and once more
  if it is stopped. The hints at Scout and at Build never showed, as those buttons lay below the card's edge: the card scrolls to them.
- **A phone turned in the middle of things.** The map kept its place and not its subject: with a region card open the chosen region ended up
  under the gold bar or off the screen, and "Tap a glowing region" lost its region (and so the hint) in 5 of 24 turns. A turn now brings
  the region out beside its card, and the hinted region into view (0 of 24).
- **The notch, the round corners and the home bar.** The map runs to the edges of the glass; everything that is read or pressed keeps clear
  (`viewport-fit=cover`, `--safe-*` in tokens.css, `uiEdges()` for what JavaScript places). Panels go by the height that is really
  visible, not by `vh`, which on an iPhone counts what the browser's bars cover: the region card came up 50 px too high there. A unit
  test finds every `vh` in the stylesheets.
- **What hangs under the gold bar** (a challenge's line with its Leave button, the streak's flame, a Boon left for later, an offer that was closed):
  - It had one row. On an upright phone two quick conquests in a challenge and a Boon left for later pushed the line and Leave off the
    screen; at Larger text the flame alone did. What does not fit now goes on a second row, and the challenge's line comes first, so
    Leave stays where it is when a tab comes or goes.
  - A notice lay over the tabs on tablets and small windows, over the third battle's row on phones (44 px of it, 68 at Larger text),
    and over the gold bar's edge at Larger text. The notices and the battles' rows now start under whatever hangs above them, measured
    (`topChrome`, `pushUnder` in main.js).
  - An open region card lay over the ends of the tabs on tablets held upright and small windows: on the live version over the
    challenge's Leave button. On short phones it lay over the third battle's row (49 of its 52 px at 360x640), and at the larger text
    sizes the gold bar lay over the card's top edge. The card now starts under whatever reaches over its place (`--dock-top`, set in
    `layoutTopLane`). It takes that place as it opens; after that it does not move from under a finger or the mouse.
  - On a tablet, and in windows under 1280 px, the notices and a rival's words stood in the middle of the screen, over the card: an offer,
    which stays for 90 s, hid the odds and the Scout button. Beside an open card they now have the middle of what it leaves free (`--lane`).
    They go back once no notice with a button is up, so that no button moves away.
  - **The click rule:** when the flame went out under a finger on a running battle's row, the row slid up 40 px and the press was lost, on
    every screen. The lane had a flag of its own for "a finger is down", over as the finger lifted, before the click had come. It asks
    `clickDue()` (ui/press.js) now: a press that is on, or whose click is still to come. The challenge's line waits for a press too: its
    words grow with the clock and the gold.
  - A battle that opened or closed just as a finger came down on a notice moved it by up to 110 px, and the press was lost: the notices'
    place goes by the scene. It waits for the press (`syncUiFlags`).
  - **The mouse:** as a notice ran out, the one below it slid from under the mouse on its way to its button, and the click went to the map.
    Nothing closes up above a notice that the mouse is on (`mouseOn` in ui/toasts.js).
- **The answer to a press waits behind no news** (`now` in ui/toasts.js). A phone shows two notices at most, one while a rival speaks. With
  those up the answer came when they had gone: 3.5 to 3.8 s after a press on a power that recharges ("ready in 4 s", when it was ready),
  or a tap on the flame or the Renown, which say what they are. Now it comes at once.
  - The answer takes the place of the newest news, which comes back with what is left of its time. Beside nothing but offers it is
    one more for its short while; under a tall offer on the lowest screens the column scrolls to it, so that it is read whole.
  - Words that replace one another share one notice: Auto pressed three times made three, two of them no longer true.
  - The limit can drop as a battle begins. A notice is not taken from under a finger for that.
  - On a low screen there is one notice under the rows of two battles: two covered the rows.
  - The M key switched the sound behind an open dialog and said so once that had closed. It does nothing there now, like every letter key.
- **Found on the way, on every screen:**
  - The battle's "?", map, pause, speed and Retreat, and Skip, had no ground of their own. Over sand and cloud they read at 1.8:1. On the
    live version the speed is under 4.5:1 in 6 of 20 battles on a phone and 10 of 20 on a desktop, Retreat in 12 and 15. Now 6.9:1 at
    worst, over pure white.
  - The powers' key letters and levels were cut by the button's round rim, names in the list of battles by an ellipsis, long Deed names,
    and the challenge line in the HUD by a pixel.
  - A region card and a result card opened where the last one had been left, scrolled down.
  - Words beside a finger near the top edge stood off the screen.
  - The away report ran on under its Collect button.
- **The checks.** `--only=sideways` plays all of it on the four screens by real touches: where things are, that nothing lies over anything,
  that every button can be pressed, at the usual and at Larger text, and a phone turned at seven moments and turned back. `--only=toplane`
  has the tabs, the notices and the card on four phones, a tablet, a desktop and three small windows. The text audit covers two phones held
  sideways too, the usual text size, words split over two lines, and round corners. `tools/hints.mjs` plays the tutorial at 740x310 as
  well. Each of the low screen's rules was undone in turn: a check fails for every one.

## 17R. The top of a battle's screen (ninth round)
What a battle says about itself, and what hangs under that, was laid out for its shortest line. A twist, a Raid or a boss adds one under
the clock (up to "Blizzard: slow marches, fiercer Firestorm"), and other battles that run add their rows.

| Before → now | 360x740 | 390x844 | 768x1024 | 1280x720 |
|---|---|---|---|---|
| Of 19 such lines, not whole or off the screen, usual text / Larger | 8 / 18 → 0 | 5 / 15 → 0 | 0 → 0 | 0 → 0 |
| Battles that begin with a settlement under the controls (of 18) | 2 → 0 | 1 → 0 | 5 → 0 | 9 → 0 |
| The same with two other battles running (of 12) | 11 → 0 | 8 → 0 | 4 → 0 | 0 → 0 |

- **The battle's line.** On an upright phone a long one spread the pill past both edges of the screen: half of the tug-of-war bar and the
  end of the Swift time were gone, for the whole battle. In windows of 841 to 1100 px the pill met the buttons. The twist now has a row
  of its own, over two lines where it must, and the pill drops under the buttons up to 960 px.
- **"Paused", an ability's name, a fallen champion** stood at fixed heights: "Paused" hid the twist on every desktop, and all three lay under
  the battles' rows on a phone. Each now starts under what is there (`--under`), and the notices and a rival's words start under "Paused".
- **Every settlement in view.** The view was framed for a line of one height. It is framed now by where the line and the send bar really are,
  with room for a settlement's roof (`frameRect` in scenes/battle.js), and for the battle at hand: the HUD is filled first.
- **Several battles on a phone.** Three full rows took 170 px, and a tap on a settlement under them switched battles. Over a battle the
  phone now has one line of them: the other battles, each with its bar, and the watched one's own Delegate. Its name and its bar are in the
  line above, and who commands each is chosen on the map. All 2,501 names there can be are whole from 344 px up. Wider screens keep
  the full rows; where a settlement would lie under them the battle is shown below them, or beside them if that leaves it larger.
- **A raid that arrives during a battle** brings its row up over the view. A settlement ended up under it in 4 of 12 battles at 360x740, 11
  of 12 at 375x553 and 4 of 12 on a tablet. The view now makes room (`roomForRows`): not under a press or an armed power, and not once a
  hand has moved it.
- **The powers on a tablet.** The lower controls could use only half of the screen. A battle led by the Militia Captain, whose send row is
  narrower, had its five powers in two rows, and so 95 px less for itself. At Large text on a 390 px phone the send row fits one line again.
- **Found by the stricter text audit** (an ellipsis is told by the exact width now, not by the rounded one): long Deed names broken in the middle
  of a word on phones, "BULWA..." at the larger sizes, and a founding ceremony whose page had 9 to 48% of a low screen, now 41 to 57%.
- **The checks.** `--only=battleline`: a phone, a tablet and a desktop, each at several window sizes and all three text sizes. 42 of its 73
  checks fail on the live version. Each rule was undone in turn, and a check fails for every one; two rules that nothing needed are gone.
- **What it costs.** Nothing to speak of: on a phone slowed four times a frame takes 34.4 ms on the map and 36.1 in a battle beside two
  others (33.5 and 35.3 before), layout and drawing included.

## 17S. The narrowest phones, and words in every box (ninth round)
The phone rules were made to fit 360 px. Older small phones and phones whose whole display is zoomed have 320, folded ones 344 or 280, and a
desktop window at 400% zoom is as narrow. An audit that also asks whether a word stays inside its own button, and whether a tab stays where
it is, found as much on common phones.

| Before → now (usual text / Large / Larger) | 280 px | 320 px | 360 px | 390 px |
|---|---|---|---|---|
| Checks that fail in the audit as it was then (280x653 of 263, 320x568 of 350) | 55 → 0 | 43 → 0 | | |
| Settings' gear off the glass | wholly → 0 | 17 / 22 / 28 px → 0 | 0 | 0 |
| The chosen tab of the Challenges out of its box | 14 / 18 / 22 px → 0 | 9 / 13 / 17 → 0 | 4 / 8 / 12 → 0 | 0.4 / 4 / 8 → 0 |
| The War Council's tabs jump, at most, when one is chosen | 0 | 0 | 131 / 129 / 92 px → 0 | 206 / 204 / 190 → 0 |
| Lines of a battle's send row | 1, off the screen / 2 / 2 → 2 / 2 / 2 | 1, off the screen / 2 / 2 → 1 / 1 / 2 | 1 / 2 / 2 → 1 / 1 / 1 | 1 / 1 / 2 → 1 / 1 / 1 |
| "Welcome back" wider than its place, its gold capped | 23 / 35 / 48 px → 0 | 3 / 15 / 28 → 0 | 0 / 0 / 8 → 0 | 0 |

- **Under 360 px the gold bar has two rows**, the gold over its five buttons (`styles/components/narrowscreen.css`). Settings hung off the glass at
  320 px; there at Larger text, and at 280 px, it could not be opened, nor the Codex and the Challenges in it. The panels and the free part
  of the map start under the second row. Every panel, card, battle control and the title fit 320 px at every text size, and 280 px too, with
  the longest names and numbers a game can have.
- **The War Council, on every upright phone and tablet.** It hangs from the bottom of a phone and was as high as the tab chosen in it, so its
  tabs jumped with every choice: by 206 px on a 390 px phone, by 259 on a 430 px one. It has one height now, that of its highest tab. The hint
  "Best value on Army ›" took a row of its own when it came up and pushed Buy Max and the list down by 52 px, on tablets too: its place is the
  same with words and without. On a phone held sideways the tabs, the hint and Buy Max share one line at every text size: on the smallest the
  list of upgrades has 144 px instead of 92.
- **The Challenges, on every phone.** The word of the chosen tab hung out of its tab, and the other three were pictures without a name, for a
  screen reader too. The four are of one width now, each picture over its word, and none moves. With a daily streak at Larger text the
  window's X was pushed half off a 360 px screen: the streak has a line of its own.
- **A battle at the larger text sizes** gets 60 px back on phones up to 400 px: the send row keeps to one line there.
- **Words under other things:** "10 / 26" lay over "Regions held" in the Realm panel and the founding ceremony (360 px, Larger); "Demolish
  Watchtower?" lay partly under its own Keep button (360 px at Larger, 740x310 at Large and Larger, 320 px and less always). What does not
  fit beside goes under.
- **Nothing slides sideways.** "Welcome back" did, on phones up to 360 px, when its gold was capped: the coin lay on one edge of the card, "(capped at
  26.4 h)" was cut by the other. The note goes under the gold where it has no room beside it. On a phone held sideways at Larger text the
  column of notices slid by 7 px: it scrolls up and down only. At 280 px "garrisons", in the line of the Scout, lost its last letter.
- **The region card could be pushed up under its own dock** by a control that got the focus, its title out of sight: words that only a
  screen reader gets hung on the dock instead of the row they belong to. They scroll with it now.
- **Names:** in the list of battles a General goes by the name ("Bator"), not by the last word of it ("Grass"). In a line of the list the name
  has a row of its own under 360 px.
- **The first hint's pointer** crossed the War Council's button on a 320 px phone. It passes between two buttons where there is a way.
- **Small targets:** the tabs of the Legacy page were 36 px high on touch screens, 44 now.
- **Left as it is:** region names that repeat a part ("Stonestone", 26 regions in 25 of 600 worlds): a world is made again from its seed at every
  load, and three tests keep existing worlds as they are, byte for byte. A day of the Challenges' calendar is 31 to 42 px wide (a week is
  seven days wide) and 60 high. On a folded phone the first hint's pointer still crosses a button. The steps of the founding ceremony keep
  Next in its place on phones, not on a desktop, where the panel is as high as its page.
- **The checks.** The text audit plays 320x568 and 280x653 as well (`TEXTAUDIT_ONLY=narrow`). It has new lists: a list's chosen words, two texts over one
  another or under a button, a word out of its button or at the side of its box, a control cut at a side, too small for a finger or without a name, a
  close button outside its corner, a box pushed by focus, a panel wider than its place. It also chooses every tab of every panel in turn and
  measures that nothing moves. `tools/hints.mjs` plays the tutorial at 320x568 too. Every rule was undone in turn, and a check fails for each;
  eleven that nothing needed are gone.

## 17T. Numbers that grow, dialogs that are rare, words that stand out (ninth round)
The audit of 17S played a realm's first hours. Three things it could not see: numbers grow for months, some windows open once in a while, and
a word may be whole and still hard to read against what is behind it.

| Before → now | |
|---|---|
| Settings out of the gold bar, phones of 421 to 480 px, from Dynasty II on | up to 58 px (87 at Larger text) → 0 |
| The gold bar's buttons moved as the numbers grew | up to 134 px → 0 |
| Lines of a battle's longest banner, phones held upright | 4 to 9 → 1 to 3 (on a folded one 4 to 5) |
| A banner can be read with Reduce Motion on | never → 2.5 s (a champion's), 1.5 s (an ability's) |
| The words of a Duo's reveal and a Relic's claim against the map behind them | 2.3 to 3.5 to 1, over snow 1.5 → 6.3 and more |
| The powers' names on the map | 3.0 to 4.4 to 1, over snow 1.5 to 1.9 → 5.6 to 8.1 |
| Their key letters and levels over snow, on a desktop | 2.9 to 4.2 to 1 → 6.8 and more |
| Kinds of words smaller than 12 px on a phone | about 15 → 0 |

- **The gold bar.** Its five buttons are the way to every panel, and they had to share the bar with numbers that grow. Now each has a fixed place, the
  same with 90 gold and with 98M, and the numbers fit themselves into what is left: the income and the Renown on one line under the gold, in
  letters as large as there is room for, never under 12 px. The buttons show their words from 720 px and the stars from 521 px (the Realm
  panel has them too); below that the words were cut.
- **A late realm.** Every Boon and Relic, every Deed, nine Generals, 988M gold and 2500 Renown. On phones the price of a Sabotage ran out of its
  button by 15 to 74 px, the X of the Generals hung outside its panel (280 px, and 320 at Larger text), words were broken in the middle
  ("settlem-ent"), and a Boon's chip and the War Council's hint were smaller than a finger.
- **Dialogs that open rarely.** On a folded phone "Leave the challenge?" had its third button 24 px off the screen, and the X of a lost Quick Conquest was
  out of reach. The two help windows held a list that scrolled inside a page that scrolled: on a phone a dialog has one scroller now.
- **A battle's banners.** A box centred with `left: 50%` gets half of the screen for its words, so "Tharohelm's Barrow Knight has fallen!" stood in a
  column of up to nine lines over the battle. With Reduce Motion nobody ever saw one: it jumps every animation to its last frame, and there
  the banner has faded.
- **Notices.** Two long ones at Larger text ran off the smallest phones (793 px of a screen of 653): their column scrolls now. None lies over a
  Relic's claim or a Duo's reveal; on a phone held sideways one hid half of the Duo's name. They come out after it.
- **Words against what is behind them.** `tools/contrast.mjs` takes two pictures of a page, with its words and without, and compares each line with the
  pixels at its letters. 14,861 lines in 996 panels: 16 kinds were too weak, and two more once the map was painted white, for a panel lets a tenth of it
  through (the region card's "Deadly", the last line of the credits). The words of both reveals stand on a dark ground with a soft edge, a
  power's name has an outline, and what was greyed as a whole (a price that cannot be paid, a locked Legacy, a locked power, a power's
  empty level pips) is greyed less. What cannot be pressed is read at 3 to 1, everything else at 4.5.
- **No words under 12 px on a phone, whichever way it is held.** That was in the design, but the rule only knew phones held upright, and about 15 kinds of
  words had a size of their own. The floor is a token now (`--fs-floor`), and a unit test works out every font size of every stylesheet on
  ten phone screens.
- **The deploy's checks** had one time limit for all of them, 60 minutes, and have grown to about 50. Each section has its own now (20 minutes),
  so that a slow machine cannot stop a good deploy.
- **Saving and loading** loses nothing, and a test watches over it now. A loaded realm is built field by field, so a field that is forgotten there would
  be gone after the next reload without a word. Over 2,100 saves out of simulated campaigns (five worlds, up to eight dynasties) came back whole, and
  so did a late realm with two battles running in the real game. `save.campaign.test.js` plays two dynasties and compares every save with what is
  loaded from it, in under 5 seconds; it fails when any one of the state's 37 fields is dropped.
- **The checks.** `goldbar`: the real bar on 31 screens at three text sizes, with the numbers of a new realm and of a whole life. `dialogs`: the four
  rare questions, the help windows, Quick Conquest, every Duo and a Relic, two long notices and the banners, on six screens. `textaudit` plays the
  late realm (`TEXTAUDIT_ONLY=late`) and knows two more faults, words too small and words too weak. Every new rule was undone in turn on
  a copy: a check fails for each. The ones no check missed were either not needed, and are gone, or got a check of their own.
- **Left as it is:** two long notices still cover most of a folded phone at the largest text, while they are up. At 280 px one General's name in 250 is
  cut in the list of battles while a battle is on.

## 17U. The game on an iPhone (ninth round)
Every check so far had one witness, Chrome. Practically every browser on an iPhone has Safari's engine, whatever it is called, and does some things to a page by
itself that no game wants. The game was opened, played and measured in that engine (WebKitGTK, tools/webkit.js), and read against what Apple's own browser is known to do.

| Before → now | |
|---|---|
| The sound after a phone took it away (a call, Siri, a locked screen) | could stay silent until the page was reloaded → back with the next press |
| Places where a double click, or a finger held, marked the game's own words | 6 of 7 tried → 0 |
| Choosing a commander, or the box of a save code, on an iPhone | the page zoomed in and stayed there → it stays as it is |
| Letters with an iPhone held sideways | enlarged by the browser → the game's own sizes |
| A panel pulled down at its top | could reload the page → nothing |
| The first lesson of a battle, on a phone of 320 px | over the enemy's keep → two lines, clear of it |
| Deeds whose words pushed out of their card, Larger text, held sideways | 7 of 15, by up to 18 px → 0 |
| "Play" in the list of challenges, in Safari | 1.5 to 1 against its button → 14 to 1 |
| "FORCED MARCH" under its button in Safari, Large text on a desktop or an iPad | "FORCED MA..." → "MARCH" |
| A Siege on an iPhone 7 | the clock and the buttons stood still, the signs on the map missing → as on any other |

- **What a browser does by itself.** Those are defaults for documents: words can be marked, a held finger opens a menu, wide text is enlarged, a box to write in is zoomed at.
  Each is off where the game cannot use it and on where somebody can: a save code and the line to share can be copied, the Codex and the Chronicle marked, and a visitor's own
  zoom and text size work as before. The rule against zooming goes to iPhones and iPads only, for any other browser would forbid the visitor's own zoom with it.
- **The sound.** The page asked for it until it played once, and then never again. A phone that takes it away puts the page's sound into a state of its own, which nothing in the
  game looked for. Every press offers it now, and so does the page when it comes back into view.
- **A realm can be deleted.** Safari, and every browser of an iPhone, deletes what a page has stored when a week of use has gone by without a visit to it
  ([WebKit's own account](https://webkit.org/blog/14403/updates-to-storage-policy/)). A game added to the Home Screen has a store and a count of its own. The game cannot change that, but it
  never said so either. Settings does now, beside the save code, in those browsers only, and names the way out: copy the code, add the game to the Home Screen, import it there. That way is
  played by a check, from the button to the same realm in an empty copy.
- **Safari lays out some things differently.** It does not break a line before a small box that follows a word, so a Deed's row of pips pushed its column out of the card; and on a Mac it
  kept the height of the banner styles in Settings from before the scrollbar came, a line too low for their words.
- **What was left to the browser.** The Play buttons in the list of challenges had no ground of the game's, so each browser gave them its own grey: a dull one in Chrome, one as light as the
  letters in Safari. They have the look of the game's other second buttons now, and the text audit reports any button that only the browser paints. The four drop-down lists had each browser's own
  arrow with each browser's own room for it, taken from the names; they draw one of their own.
- **Whether a name fits** was asked of a number (`scrollWidth`) that counts the padding in Chrome and leaves it out in Safari. It is asked of the words' own boxes now.
- **Old iPhones.** An iPhone 6s or 7 gets no newer Safari than 15. Of all the game uses, one thing without a way around it is missing there: a canvas that draws a rectangle with round corners.
  The first padlock on a battle's map asked for one, the frame ended there with an error, and everything after it stood still: the clock, the powers' buttons, the names of the places. The canvas
  is taught it at the start. (Tried in Chrome with the function taken away, not on such a phone.)
- **The checks run in Safari's engine too:** `node tools/check.mjs --engine=webkit --only=<sections>`, on Linux and by hand (it needs two packages, and takes several times as long).
  It is a desktop build of the engine: what only a real iPhone does (the enlarged letters, the zoom, the sound's state, the week) is taken from its documentation, and the rules for it are held
  by unit tests (`ui.safari.test.js`, `audio.sfx.test.js`).
- **Left as it is:** the grey flash of a tapped control, where the control has no pressed look of its own.

## 17V. What lies over the map lets a finger through (ninth round)
The check of a deployed page failed once, on a busy machine: it clicked a region and nothing opened. The click had landed on the words of a hint that had just come up.

| Before → now | |
|---|---|
| A drag that begins on the words "Drag to move the map" | moved nothing → moves the map (an 87 px drag: 0 px → 106 to 110 px) |
| A click on a region, under the words of a hint | lost → opens the region |
| "Paused", an ability's banner, a fallen champion's banner: how much of each took the presses meant for the field | 47 to 52% → nothing |
| A press on the reason of a refused send ("No route: take a closer settlement first", 2.6 s under its target) | lost → reaches the field |
| "Attack! Battles take a minute or two." on a phone of 320 or 360 px, Larger text | over the income and the bounty of the card → right above its button |
| The room the card opens for that hint | opened in two steps, moving the buttons twice → once |

- **How it came.** What lies over the map lets presses through, and one line of the base style turns them on again for whatever stands in the interface: words too. A hint's bubble, "Paused", the
  battle's banners and the reason of a refused send were meant to be passed through, and the padding round their words was; the words were not. They say so themselves now. Only what is made to be pressed takes a press, such as a hint's ×.
  The live version has the same fault. The very first lesson of the game asks for a drag, stands in the middle of the map, and stopped every drag that began on it.
- **Looked for everywhere:** a grid of presses over the map, a battle, the hints and the challenges on three screens. What still takes one without being seen is left on purpose: the gaps between the battle's
  own buttons (a finger that misses a button should not send troops), and a card or a notice in the moment it comes up.
- **A hint keeps off what can be seen.** Under a small phone's card the list of commanders was scrolled out of sight, below the edge of the card's list. The hint made way for it all the same, 30 px up, and lay on the
  rows the player was to read. It makes way for the part of a control that shows.
- **The room for it is measured before it shows,** with its own words. The card had assumed 84 px, and opened more a frame later.
- **A hint may stand further off,** when every place near by, at every width, would cover something: at Larger text a phone of 320 px has three rows of buttons over the powers, and "Stuck? Rally everything at once." lay on
  a commander's ability. It looks at every place that just fits then, not at a few steps. A notice in the way counts for little (it goes by itself): a hint waits under one rather than move onto a control or the enemy's keep.
  Before it goes further off it tries to be flatter: as wide as the screen lets it be, with fewer lines.
- **What is left:** at Larger text on the smallest phones the first lesson of a battle still touches the enemy's keep (320x568 and 375x553), and "Tap pause to stop the battle" does at 320 px: the field is 240 px high
  there. On a page of 320x460 three hints lie over something, at any text size. A press on the words reaches what is under them, so nothing is out of reach.
- **The hint tour** (`tools/hints.mjs`) goes on at Larger text and at any size now (`--text=larger`, `--only=390x664`): 390x664 is what Safari leaves a page on a common iPhone, with its bars.

## 17W. What the last fresh read found (ninth round)
Two readers who had not seen the round's code went through all of it, one the interface, one the scenes and the rules. No crash, no lost save, no battle that depends on the machine, no bonus counted
twice. Four small faults, the first of this round's own making, the others in the live version too:

| Before → now | |
|---|---|
| A battle opened by a press on Attack, with others running | framed without its own row in the list of battles: a settlement could lie under that row, and the view moved once more after landing (58 px on a tablet, 8 px on a desktop) → framed for every row at once |
| A settlement of yours falls while it is selected, or while a send is drawn from it | the forecast went on for its new owner ("Reinforce +73" on the enemy's fort) and letting go did nothing → it is selected no more, and such a send ends (one drawn from several goes on with the others) |
| The Admiral's Broadside on a land continent | took its troops with nothing to see or hear → the cannon, the shake, the flashes and the number each settlement lost, as among islands |
| A browser that cannot mix colours (an iPhone 6s or 7: no Safari after 15) | the words of a rival's banner on the bare map, chips without a ground, white frames → plain colours |

- **The rows wait for a press, except here.** The list of battles does not change while a finger or the mouse button is down (17L). The press that opens a battle is still down when that battle is framed, so its own row was not
  there to be counted. `services.battleRows` lays the rows out at once now (`now`); nothing under the finger is the list's.
- **Broadside had asked for the sea.** Its damage needs a settlement by the coast, which every continent has; its picture and its sound asked for an arena with lanes and a Tide.
- **`styles/components/nomix.css`** says every mixed ground and frame once more in plain colours, for a browser that has no `color-mix()` and no other. Gold, green and orange are the same as before; a faction's own colour
  is a full frame on a grey ground. A mix with a variable in it is not skipped by such a browser: the whole line counts as not said, so no earlier line helps. A unit test keeps the sheet and the others
  together in both directions. Tried in Chrome with the function's name taken away in every sheet, not on such a phone.

## 17X. The words under a click (ninth round)
The old checks, run in Safari's engine, found it: of three clicks on a price in the War Council all three bought nothing, in a second run one. Safari sends no click when the text under the mouse has been REPLACED since
the press, not even by the same words. Chrome and the others mind only an element, which is why nobody had seen it (the live version has it too).

| Real clicks in Safari's engine | Before → now |
|---|---|
| on a price, the button held longer than the council's refresh (320 to 730 ms) | 0 of 24 arrived → 12 of 12 |
| on a price or on Sabotage, short ones (84 to 275 ms) | 116 of 120 arrived; in the other 4 the words had been written again meanwhile → 60 of 60 |
| the three taps of the check `phone` | 0 and 2 bought a level in two runs → all 3 |

- **Where:** the council wrote every price again four times a second, whether it had changed or not, and its "Best value on Army ›" too; the card of a scouted region did it to Sabotage about once a second; the list of
  battles changes its clocks every second, a cooling power its number.
- **The rule:** what a refresh changes in a control goes INTO the text that is there (`setText` in `ui/dom.js`). It takes the place of 17 copies of "write only what has changed", which left the same words alone and
  replaced the others.
- **How it stays so:** the guard that watches every press of every check now reports the words of a control that are replaced, under a press and while it simply stands there, and a picture in it that every refresh builds
  again (that loses clicks in every browser; there is none). On the code before it fails with
  seven reports on the desktop page alone, one of them a press of the check's own. A unit test holds the helper, and forbids another copy of its own.
- **On an iPhone** the click is made at the end of the tap, for the control and not for its text, so this was probably a fault of Safari on a Mac only (tried on neither, only in the engine).
- `tools/webkit.js` also gives a pressed button no focus now, as Safari does on a Mac and an iPhone and its Linux build does not.

## 17Y. A notice does what its buttons say (ninth round)
The sections `goals` and `keepsakes`, run in Safari's engine, failed at seven places. Six were the checks' own doing, one was not, and the look at it showed three more like it. All four are in the live version.

| what the player does | before | now |
|---|---|---|
| closes a raid's notice with its ✕ | it is back within a second, as often as it is closed: 45 s long, 90 s for a Vendetta | it stays closed |
| on a phone, taps the envelope of an offer closed for later while a rival is speaking | nothing for up to 3.7 s (3.69 s measured) | the offer is there at once (2 to 12 ms) |
| on a phone, accepts such an offer (a festival, what deserters offer) while the rival who grumbles about it is speaking | what it brought is said 3.3 s later | after 0.3 s |
| holds the phone sideways: a raid's notice, a rival's words, then an offer | the raid's "Go" lies below the screen (338 to 400 px of 310) until the offer is gone | both are on the screen (234 to 296) |

- **The countdown of a raid** is written once a second by posting the notice again, and nobody told the one who posts it that it had been closed. A notice can say so now (`onClose`). What is closed stays closed until the
  band arrives, which is news of its own. Nothing is lost by it: the band marches on the map, and the region's card says who comes and when and has a Go of its own, which brings the notice back ("You will be taken there").
- **The envelope is a press like any other** and is answered as one (17L's `now`). The offer it brings is still an offer: it steps back while a dialog is open and is there again after it.
  What an accepted offer brought is an answer, too: a rival grumbles about nearly every offer the moment it comes, so on a phone the player's quick answer always met his words. (The merchant's deal was in time: his
  window ends them.)
- **The gap a rival's words leave** above a notice with a button stays, so that the button does not slide from under a finger. It goes once the column no longer fits with it, unless a press is under way.
- **What the checks had wrong:** they pressed a notice that stood still and was not to be seen yet (its entrance begins with the page's next frame, up to a second in that engine on a busy machine), and they pressed 120 px too
  low after the first saved picture, as the test browser opens a bar for downloads. They aim at what can be seen now, and the window grows with its bars.

## 17Z. Every control, pressed once (ninth round)
No check had noticed the ✕ of a raid's notice in months (17Y), as each was content that the notice went. So `tools/pressall.mjs` (new, by hand) presses every control of 48 screens once, on a desktop and on a phone,
and asks what is left of the press 1.7 s later. The same was done with every key the game knows. On the live version the tool names the ✕ of a raid and of a Vendetta, on both devices; here 742 presses
leave nothing that a person should look at. What it found on the way, all of it in the live version:

| what the player does | before | now |
|---|---|---|
| owns nearly every Boon of a dynasty, and two are left to offer | a third card is left over from the offer before (after a reload: an empty one); pressing it says "That Boon is no longer on offer." and closes the draft | two cards, and "These are the last ones left." |
| presses Reroll then | it takes 1 Renown and deals the same two | it is greyed: "it could only deal these again" |
| presses the key of a power that is not unlocked yet (R and T in a young realm) | nothing | "Unlock this power in the War Council", as a press on its button says |
| presses a power that is not unlocked in a dynasty founded under Iron Will (all but Rally) | "Unlock this power in the War Council", which sells none until the next founding | "Iron Will, your founding Challenge: no powers until your next founding." |
| presses a power there, or on Holy Ground, with the Militia Captain in command | "Your General's ability still works." (he has none) | that is left out |
| opens the `?` card on a phone (390x844) | the touch controls begin under 19 rows of mouse and keys, 898 px down of 676 to be seen | they come first, all of them in view |
| looks there for the General's ability (G), the key for the battle's speed (F), Tab on the map of a battle | not named, though the card promises every control | all three |
| sends a commander out in a Quick Conquest, who loses it | "Nothing else is lost.", while the streak has ended, the commander is wounded and, with Fortune Favours, 15 % of the gold is gone; none of it is said | the card claims nothing of the kind, and what it cost is said as after any lost battle |
| wins one with Plunderers or Privateers; loses one that fulfils a contract | the gold is in the treasury without a word; the contract is paid without a word | both are said |
| founds a dynasty | 15 to 21 pages of the Codex that were open (the raids, the rivals, the Boons, the Bounty Board...) are "Not yet discovered" again | they stay open |
| presses the `?` of the Generals panel in a new realm, or of the Bounty Board before there is one | the Codex opens on "Not yet discovered" | on the page it names, open |
| owns the Quick Conquest Legacy, its hint not seen | its page stays closed: it asked for a node that no save has | open |
| wins two battles that bring a Boon soon after each other, early in a realm or in any later dynasty | the first offer is kept back ("one new thing at a time": no card, no chip, no word), and the second takes its place: a Boon less, and nobody says so | later dynasties keep nothing back; in the first, the offer kept back comes once the newer one is taken: "Another Boon awaits" |

- **How a dynasty runs out of Boons:** a continent has 25 to 38 regions to take, and 29 to 34 of the 35 Boons can do something on it. Every win at Fair or harder offers one, a region taken back too, so only a long dynasty that
  is fought through gets there. The rules had thought of it (fewer than three are dealt, and none when none is left), the card had not.
- **Whose list comes first** in the `?` card is decided by what the player used last, a finger or the mouse (the same question that words the hints). On a desktop the card is 760 px wide instead of 400: both lists side by side,
  most rows on one line.
- **The card's test goes by the key map itself**, so that no new key can be forgotten.
- **What a player has met stays met.** The Codex and the pacing of new systems (PLAN-PHASE10) both read what the save shows of a system, and a founding starts those traces over. Whoever has founded a dynasty has finished a
  continent, and every continent has the raids, the rivals, the Board, the Boons, the streak, Unrest and the events: from the second dynasty on they count as known (`later()` in `app/codexTopics.js`, `EVERY_CONTINENT` in
  `app/pacer.js`). A rival that only some continents have (the Ashen Host, the Sea Kings) counts as met once its capital has fallen in any dynasty (the Deeds are lifetime).
- **An offer the game keeps back is owed.** The first Boon of a realm waits behind the system that was introduced last, 152 seconds or more (the streak, the Deeds and the Board may have their turn first); a quick player has won
  again by then. `holdOffer` marks the offer nobody has seen, `offerBoons` notes it in `boons2.waiting` instead of dropping it, and `dealWaiting` deals it on the map once the newer one is taken: three fresh cards, as nobody
  had seen the old ones. An offer that was shown and put off is replaced by the next one as ever, and the card says so.
- **A Quick Conquest has no battle in the battle manager**, so nothing that listens for a finished battle hears of it: `scenes/world.js quickDone` says what `finishQuickConquest` returns, a win and a loss alike.

## 17AA. The hours away (ninth round)
The game promises gold "even while you are away", and paid it only when the browser had said in time that the page was hidden, and when it was opened again before it was closed. All four cases are in the live version too, seen in
real tabs with the clock moved on (a realm of seven regions, 11.6 gold a second, a cap of two hours):

| what the player does | before | now |
|---|---|---|
| leaves the game in a background tab, closes it three hours later, opens it again a minute after that | "You were away for 1m 2s", 832 gold | "You were away for 3h 1m", two hours' gold (the cap), 92.6K |
| lets the laptop sleep for three hours with the game in front (not every browser tells the page) | nothing, and no word | the card, two hours' gold |
| locks a phone that says "hidden" only once it wakes ([WebKit bug 207256](https://bugs.webkit.org/show_bug.cgi?id=207256)) | nothing, and no word | the same |
| has the browser open its old tabs, looks at this one three hours later and presses Continue | paid up to the moment the tab was opened | the same |

- **Why:** a save was stamped with the moment of saving (`lastSeen`), and every way of leaving saves once more. A tab that nobody had looked at for three hours was "seen" as it closed, and a phone's late "hidden" stamped the
  moment it woke. The return itself was noticed only by the page's `visibilitychange`.
- **The rule now:** the game knows up to when the realm is paid (`createPaidClock` in `input/clock.js`). Every frame takes the time since the one before; no frame comes while a page is hidden or a machine sleeps. A save is stamped
  with that moment, whenever it is made, and the first frame after a gap of more than two seconds settles it (`settleAbsence` in `main.js`) as any absence: pay up to the cap, Prosperity, the raids, one card. What the browser says is
  not asked any more. It is the wall clock, because `performance.now()` stands still on most machines while they sleep ([Firefox bug 1709767](https://bugzilla.mozilla.org/show_bug.cgi?id=1709767),
  [WebKit bug 225610](https://bugs.webkit.org/show_bug.cgi?id=225610)).
- **On the title** a saved realm is paid for its absence as well. The realm behind the title of a first visit is not, as before; nor is a challenge, nor the realm that waits for its end (17I).
- **Paid once:** two seconds came on top of every return, and up to five that the frames had paid already; both are gone.

## 17AB. The pictures the map keeps (ninth round)
The map is baked into pictures (canvases) that are kept and drawn again. An iPhone or iPad up to iOS 16 allows all canvases of a page together 224 to 384 MB, depending on the device: 224 MB
([Apple forum](https://developer.apple.com/forums/thread/112218)), 256 MB ([WebKit bug 190280](https://bugs.webkit.org/show_bug.cgi?id=190280)), 384 MB ([pqina](https://www.pqina.nl/blog/total-canvas-memory-use-exceeds-the-maximum-limit/));
past that `getContext('2d')` answers null for every new one ([WebKit bug 195325](https://bugs.webkit.org/show_bug.cgi?id=195325)). Since June 2023 WebKit has no such limit any more, only the memory of the page as a whole.
The game held more than that, in the live version too. Seen in Safari's engine with the limit put back by hand (not on a real iPhone):

| what the player does | before | now |
|---|---|---|
| phone (390x844): looks around the whole map near, far and half way | 224 MB, and from there on 232 pictures refused: the map stood still or was gone until the page was loaded again | 142 MB, nothing refused |
| the same and a battle, with no limit | 389 MB held (170 in use) | 148 MB; 162 while the map is saved as a picture |
| one pinch of two fingers in a battle | 36 MB more each time | the same as before the pinch |
| tablet (768x1024): one look around the map | 370 MB; the next look around was refused, also at 384 MB | 195 MB, two battles and a new continent included; 201 while the map is saved as a picture |

- **Why:** a picture that was dropped kept its memory until Safari's garbage collector came by, minutes later. Every cache had the budget of a desktop. A pinch baked the squads' flags at fifty sizes. On the way out of a battle, land that came into
  view was baked at the battle's size, five times as large as it was seen. And one refused picture ended every following frame with an error.
- **The rule now** (`render/canvas.js`, and every cache of `render/`):
  - what a cache lets go of gives its memory back at once;
  - on a phone or tablet (more than one touch point) the caches keep less, and all of them together stay within 48 million pixels (183 MB, beside the screen itself): before a new picture is made, the land seen longest ago gives way. What is in
    view never does. A desktop keeps what it kept;
  - a picture that is refused all the same is left out for one frame, never the frame with it. Before the next frame everything that is not in view gives its memory back, and the page stays 15 % below what it was refused at from then on. A page
    that may hold no more than 60 MB plays on this way, without an error;
  - a saved picture of the map has no holes: when there is no room for it, the game says that it could not be saved, and the next try finds the room;
  - land that comes into view while the map zooms out is baked as large as it is seen; the squads' flags have the sizes of a ladder (steps of a fifth, never smaller than they are drawn).

## 17AC. The pictures the browser loses (ninth round)
A browser can lose what was painted on the canvases of a page while it runs: its graphics process was started again (a driver that failed, a laptop that woke up), or a phone let go of it while the page was in the
background. The canvases stay, and are blank for good. Chrome and Edge (from 99) and Firefox (from 125) then say so with an event ([MDN](https://developer.mozilla.org/docs/Web/API/HTMLCanvasElement/contextlost_event)); Safari
has none, up to 26.3 at least ([caniuse](https://caniuse.com/mdn-api_offscreencanvas_contextlost_event)). The game painted each part of the map once, kept it, and never noticed. In the live version too:

| Chrome's graphics process killed while the map is shown | before | now |
|---|---|---|
| canvases of the page itself, as in a browser without `OffscreenCanvas` (Safari up to 16.3, Firefox up to 104) | none of the map's 158 pictures left (live version): an empty sea until the page was loaded again | the map is back at the first look 1.5 s later, and looks as it did |
| `OffscreenCanvas`, which this machine without a graphics card keeps in ordinary memory | the map stays, the rival's seal is gone | the seal is there again |

- **How the game knows** (`render/canvas.js`): every canvas tells it by that event. Where the browser has no such event the game looks for itself every five seconds: it draws one pixel of each part of the map side by side and reads them. A part
  is opaque all over, so a blank pixel is a lost picture. Every browser is looked at this way after five seconds without a frame, by the wall clock, because a phone's own clock stands still while it sleeps. One look takes 0.4 ms in Chrome and 7 to
  18 ms in Safari's engine on this machine.
- **What it does then:** everything baked is dropped before the next frame, which paints what it needs again. The rival's seal and the icons of the region card, painted once each, are painted again as well. (The icons waited until something else on
  the card had changed, which a slow page may not bring for seconds, and a challenge that pays no gold never. The checks on a slowed page found that, 17AI: they are painted at the card's next look, once a second.)
- **Tried** with a real kill of Chrome's graphics process, by hand, and by emptying every canvas of the running page in Chrome and in Safari's engine, with the browser's word and without it (a permanent check: 82 % of the map looked different on
  the code before, 0 % now). Not on a real iPhone.
- **A slip of 17AB, never live:** a battle's shade was built in the first frame and no longer when the battle opened. A saved battle whose land is broken was therefore no longer refused when it was opened ("you are back on the map"): it ended
  every frame with an error. It is built on opening again, and a unit test holds that now, not only the browser check that found it.

## 17AD. A save code takes everything along (ninth round)
Settings tells an iPhone's player, whose browser may delete the realm after a week without a visit, to put the game on the Home Screen and to bring the realm over with the save code (17U). The code held the realm only. What is won in the
challenges is stored beside it, so whoever moved left every scenario star, the days in a row and the banners behind, without a word. In the live version too.

- **The code takes the challenges' record along** (`exportCode(state, record)`, `recordOfCode(code)`). Codes work both ways between the live version and this one: the live version leaves the record out, and a code without one changes nothing of
  the record that is here.
- **An import loses nothing that is there** (`joinRecords`, pure): every day, star, best result, banner and claimed reward of both. Of a day or a scenario played in both copies the first try stays the one that is here, and a streak that the days
  of both make together counts. The same code again changes nothing, no Daily pays twice, and the banner chosen in the other copy flies at once.
- **Without a connection** the challenges' part of the game may not load at that moment. The realm is in, and a notice says that the results could not be read and to import the code again.
- **Not in the code:** the device's own options (text size and the like), and a challenge that is being played.
- **How long a code gets:** 427 saves made by the live version give 15,180 characters in the middle and 38,572 at most (a realm in a battle). All stars add 2,351, a month of Dailies 8,790, 400 days of them 84,138. The limit is 262,144.

**A hint under its own notice**, found by the same checks in Safari's engine: on a phone the hint about a world event points at the offer's button. With a long notice below the offer there was no room there, and the hint went up, 29 px of it under the
offer, which lies over it. All notices counted for next to nothing in its way, because they go by themselves; the one a hint points into stays until it is answered, and counts like a panel now. The hint stands below, clear of the offer.

**Checks that judged wrong**, found by running all of them on this code:
- The deploy's own run would have failed every time since 17X: the guard against replaced words also watched the old game's page (`classic.html`), which stays as it was. It leaves that page alone now.
- On a crowded machine three checks of the panels section pressed or looked after the few seconds they are about, and the sideways tour had used up the two flights of its hint. Now the page itself notes what a notice shows and what was there when a
  press began, a press that came too late is made again, and the tour begins the hint anew. Each still fails when the rule it guards is undone.
- The region card's icons carry their name again (`data-glyph`), with 17AC's count beside it: a check reads the name.
- The envelope's check (section `goals`) pressed the offer's ✕ within 0.3 s of the offer's coming, which the game takes for a press that was on its way to something else. It looks first now, as a player does.
- What drives Safari's engine (`tools/webkit.js`) kept a list of its own in the page under a name the M key's check used too, and emptied it at every call: that check saw nothing there. The list has a name of its own now.

## 17AE. Read again by somebody else (ninth round)
Two readers who had written none of it went through everything since the last complete gate (17X to 17AD) and tried to break it. Nothing they found loses a realm, gold or hours. Six things were wrong; three of them came with those chapters.

- **A notice that was done with came back.** On a phone all news waits while a rival speaks. An offer made meanwhile is brought at once by its envelope (17Y), and the copy that had waited came out after him all the same: answered or closed by then,
  with buttons that did nothing, for up to a minute and a half. In the live version too, "A Boon awaits: tap the Boon chip" came after the Boon had been taken. The shell's list forgets a notice now when it is taken away (`dismissId`) or said
  anew (`postToast`).
- **"The festival costs ... gold" took the offer with it** (live too). The Harvest's offer was to be back once its price had been said, but by then the game took it for closed by its player. It is back after 2.7 s, unless the player asked for it by
  its envelope and closed it meanwhile.
- **A banner that only both records together earn** (17AD: a streak of which each copy holds a part) stayed locked until the next challenge was played. The import gives it, and says so.
- **One broken value in a pasted code** (`battles: [null]`) lost the whole record of the challenges, without a word. A test breaks every value of a full record in turn, and the rest arrives each time.
- **One refused canvas could cost the frame** (17AB: a page at its limit). A wisp of smoke is put together from eight puffs, and it took for granted that there is no room for the wisp either when there was none for a puff. It is left out for that
  frame now. A test refuses single canvases all over a frame while the others fit.
- **Lost pictures were looked for five seconds late** (17AC) when the look itself found no room. What is not in view goes first, and the same frame looks again.

**On big screens** (2560x1440 and 3440x1440, which nobody had looked at) the title, the map, its cards and panels, a battle and its end hold together. One line was wrong on every screen (live too): the first victory's card promised "Win faster, or
without losing a settlement, for more crowns" also to whoever had just won all three. It names what this win missed, and only that (`crownTip`).

**Checks that judged wrong:** two pressed an offer before it had come in, seen on a busy machine in Safari's engine. In `variety` it still waited behind a rival's banner; in `toplane` it was invisible, 17 px above its place, and slid down under the
press. Both wait for it and look first.

## 17AF. A challenge speaks for itself alone (ninth round)
Found by reading every panel and card inside a challenge, word by word, against what holds there. All of it is live too.

- **The first contracts came without a word.** When the Bounty Board opens, "Regions" is to show a dot until somebody has looked. In play it never did: the board waits for its turn among the new systems (Phase 10), and its first sight after that
  wait counted as "open since before". The dot and the "new" marks come now, however long it waits, and not after a reload.
- **The panels of a challenge promised what only the realm can keep.** A Daily or a scenario has a realm of its own, which ends with it. There "Regions" opened a Bounty Board whose contracts no battle counted for. The Realm panel said "kept forever",
  "kept across every dynasty" and "Found a Dynasty" of a story a few minutes long; the War Council sold a Treasury for the hours away, which a challenge does not pay; every region counted down to a Prosperity hours off; a Relic was "new to your
  Reliquary". Now the Realm panel says that it is a challenge's and tells of that alone, there is no board and no Treasury, and time brings no Prosperity (a Festival still does).
- **Five of the six scenarios pay no gold, and everything in them spoke of it:** "Income +0.0/s forever", "Bounty 0 gold", "Crowns: +25% bounty each", "+0 bounty", "+0 reward"; Scout, Sabotage, Works, Fortifications and every upgrade were for sale to
  a purse that stays at 0, one of them marked as the best value; "+11" rose over the regions, coins flew to the counter after a win, and a retreat was told to "spend gold in the War Council". `paysGold` (meta/economy.js) is false there, and what costs
  gold or brings it is left out. The War Council says why: "This challenge pays no gold: your army fights as it stands."
- **A loss that ended the challenge did not say so.** Where every region must hold (Hold the Line, some Dailies), or no loss is left (others), giving up a region asked only whether it should be "occupied until you retake it", and the card after it
  said "Retake it from the map" or offered Retry, a moment before the challenge's own result. The question and the card say "That loss ends the challenge." now, and the card's one button leads to the map (`lossEnds`, `afterLoss`).
- **A coin over a region says what that region pays** in three seconds, as its card has it. It was the income the region would have without prosperity, upgrades or perks: in a late realm a fraction of its pay.
- **The Codex** says what rests in a challenge, and how many scenarios are pure battles.
- **A lost attack kept its streak** (found by a second reader, as the next two). The question before a retreat, the flame and the Codex say that it ends there; in a challenge the whole end of a battle was skipped, to keep the Bounty Board out. It ends
  there now as in the realm, and the board keeps itself out (`goals.js guard`). Where no gold is paid a streak does nothing, since all it does is raise bounties: flame, question and notice named "bounty ×1.1" of a bounty of 0, and are left out there.
- **Three more words from the realm:** in Kingmaker, once its War Council had been opened and a Relic lay next door, a hint meant for later dynasties said "claim it for your dynasty"; the Bandit Hold of Many Fronts promised "bounty x2", and afterwards
  that it was paid; a region that gave itself up was told with "+0 gold". No hint shows in a challenge now, and the two others name what there is.
- **A question that names an end names that alone:** where a retreat ends the challenge, it no longer speaks of the General's wound and the streak as well. Both end with it.
- **"Rearguard: the streak holds."** came after every retreat with that Boon, in the realm too, also where there was no streak to hold. It is said where the flame burns.

**Left as they are:** a region's perk is named there too ("+12% gold income" is a fact of the land, as a Gold Mine's "+25% income while held" is); a challenge's own Deeds still count inside it; the gold bar shows its 0; a defense lost within the last
half second of Hold the Line can still count as held.

**Checks that judged wrong**, seen in Safari's engine on a busy machine: `robust` read a notice after it had gone (it is up for 5.2 s), and `sideways` lost the battle it was measuring. The first reads the notice while it is up, the second holds
its battle still. `panels` took a page that stood still for a second or two for a fault, twice: its second M came when the notice (2.2 s) was over, its press on Copy when the note under it had gone. The page now notes by its own clock whether it
was in time, and is asked again when it was not; the wait before the press on Copy gets shorter with each try. `challenges` gave two seconds of the challenge's clock 8 to 15 s of the machine's; a frame adds at most a quarter of a second, so it
waits up to 45 s now. `textaudit` measures how far words stand out from two pictures, one with them and one without: taken at two moments of the golden glow of a ready power, they gave its name 4.4 to 1, which has 5.4 to 6.1 at any one moment.
What pulses stands still now while the pictures are taken. `frontier`, in Chrome with three sections side by side, pressed Go on a war band that had 3 s to march and looked for "You will be taken there" when it had arrived and the defense was
open; the band has 10 s now, as the others in that section. The one screen with a notch cannot be made in that engine and is left out there. And the guard that watches every button of every check took the Pause button for one that is rebuilt
without need: giving up, trying again and giving up again within five seconds stops and starts the battle four times. A real change that a press elsewhere brings is no longer counted, once for each press; the guard has a test of its own at the
start of `presses`.

## 17AG. A forecast holds no frame (ninth round)
The last speed comparison with the live version showed a Tide Fortress fight taking 14 to 22% more processor time a frame. About half of
that is the wider framing (17Q, 17R: more land, more clouds). The other half were the forecasts of 17N, which play the fight ahead. 17N
called them cheap, from a measurement outside the browser. In the page, in milliseconds (every garrison at 60 or more, so the fights are long):

| | On this machine | Four times slower |
|---|---|---|
| What a held drag asks, five times a second | 4, at most 19 | 15 to 18, at most 44 |
| The chips, four times a second | 1 to 2 | 6, at most 12 |

- **A send that fails is played up to three times** ("12 short" is tried out): about 550 ticks, all in one frame. On a slow phone the
  battle stumbled as long as a finger rested on a settlement. The live version has a formula there, quick and wrong in 3 to 26% of sends.
- **Both are played over several frames now**, in pieces of `FORECAST.sliceTicks` ticks, as many as fit into a tenth of the frame's time
  (`frameShare`). All pieces play on from the battle as it stood when the forecast began, and the last whole answer stands until the
  next is done, so they say exactly what they said before.
- **A new settlement is still answered at once.** One play tells whether the send takes it, and with it the arrow's colour. How many troops
  are missing follows some frames later: "Send 30 … not enough", then ", 12 short".
- **The tutorial's gold arrow** asked every settlement four times a second, each time with that number, which nobody sees there. It plays
  each once now (`{ short: false }`).
- **A battle that turns under a resting finger.** The last whole answer stood until the number was there too, so an arrow stayed green for a
  while after the send had begun to fail (a fresh reader's doubt, 17AI). Another outcome is shown as soon as it is known now, its number
  follows. Worked out on real battles, a drag held on the closest call at a processor four times slower: green although the send would
  fail in 0.5 to 0.7% of the frames, now in 0.3 to 0.5 (0.1 to 0.2 when a forecast took a single frame).
- **Measured**, a held drag at a processor four times slower, three runs of each in turn: in nine of ten frames with a forecast in them it
  took up to 13 to 16 ms, now 7 to 8; the longest 25 to 32, now 14 to 17; altogether 61 to 68 ms a second, now 49 to 52.
- Tests: battle.forecast (played in pieces through whole battles, while orders are given and others ask, both say what they would have said
  at once), ui.forecast (the share of a frame, the rest between two, a new question, none any more, a battle that turns); 31 of 31 mutations are caught.
  Browser (desktop, phone): the number of missing troops comes, and a settlement that is marched on has its chip, until they are gone.
  No browser check had ever looked at a chip. Both fail when the scene's part is taken out.

## 17AH. The game brings its own letters (ninth round)
The page asked Google for its two typefaces, by a stylesheet in its head. A browser paints nothing and runs no script before such a stylesheet
is there. A server that refuses costs nothing. One that does not answer (a firewall that swallows the question, a network that is overloaded)
kept the screen black on a first visit, without the loading screen, and without the boot guard's "Still charting the continent…": that is a
script too. Measured on this machine, Google's servers kept silent:

| | Something on the screen | The title |
|---|---|---|
| The live version | nothing in 20 s | not in 20 s |
| Now | after 0.4 s | after 1.3 s |
| The live version, when Google answers | after 0.8 s | after 1.9 s |

- **Both typefaces are the game's own files now** (`game/styles/fonts/`, 65 KB together, with their licence). They are the files Google sends to
  Chrome, byte for byte, and what the game loaded before: 144 samples in every weight and in six sizes are the same to the pixel. The page
  asks no other server for anything; it was three requests.
- **The worker** (sw.js) keeps them like every other file of a deploy. Its rules for Google's are gone.
- **A name on the map was measured once**, with whatever letters there were at that moment. When the game's own came later, "Frostborough" stayed
  73 px wide instead of 101, and a crown or a badge beside it stood on its letters until the game was loaded again. The widths are kept
  with the baked pictures now (`textWidth` in render/spriteCache.js), which are emptied when the letters arrive. With letters that came 5 s
  late, every button and word of the title and the map stands where it does with letters that came in time (three screens, 533 things).
- Tests: page (no file of the page and no stylesheet names another server; both typefaces are there, preloaded, licensed), render.labels (measured
  once, and again after the letters), sw (letters come with an update; a portal's page in place of them is not kept), bootGuard (letters that do
  not come are no failure); 10 of 10 mutations are caught. Browser: in `--base` no other server ever answers. The old page does not start there.

## 17AI. A map nobody touches rests (ninth round)
The map lives (smoke, carts, clouds, the sea), so it is painted anew in every frame the screen asks for: 60 times a second on most phones, 120 to 240 on others
and on many desktops. An idle game is left open for hours, and all that time it ran the processor, the battery and the fans for nobody.
- **It rests now**: once nobody has touched anything for five seconds and the camera stands still, the next picture comes 23 ms after the last at the earliest.
  That is 30 to 41 a second on every usual screen, always in the same step (23 lies far enough from every whole number of their frames).
- **Anything wakes it before the very next frame**: a key, the mouse, a finger, a camera that moves (a flight, a drag that glides out). A battle never
  rests. The title does: it paints the same map, and its picture drifts only five to eight pixels a second.
- **Measured** on this machine, which has no graphics card and gets to 40 to 55 pictures a second at most: ten regions, nobody touches anything, all processes of
  the browser together. A phone's screen: 48 to 54 pictures a second at 115 to 118% of a processor core, now 30 at 73 to 80%. A desktop's (1440×900): 39 at 127%,
  now 29 at 97%. A screen that keeps up is spared half of its pictures (60 Hz) to five sixths of them (240 Hz). While the flame of a conquest streak burns, the
  browser puts the screen together 60 times a second all the same, as for any endless animation in view, and it takes 84 to 88%; it goes out with the streak.
- The ambient layer thins out when frames run long. A resting map's are long by choice, so they do not count, and its smoke and carts stay.
- Tests: input (every kind of screen from 30 to 360 Hz: all frames awake, 30 to 41 evenly spaced ones at rest; what wakes it). Browser (`ROBUST_ONLY=10`): the
  browser's frames against the ones that were drawn, at rest on the map and the title, after a key, the mouse and a finger, on a flight and in a battle; a slow machine proves less
  there, but never fails. 21 of 21 mutations are caught.
- **The browser checks on a slow page.** A false alarm would stop a deploy on a machine that is busy, so every section ran once with the page's processor slowed
  twofold (`--cpu=2`), three sections side by side; `presses` alone, and slowed threefold as well. Two checks had judged by the machine's speed: they pressed a card half a
  second after the page had made it, when nobody could have seen it yet and the press rule (17L) takes no notice (phase13's Escape in the founding ceremony, the ✕ of an offer in
  goals). Every such wait counts from when the page has drawn the thing now (`look` in tools/robustChecks.mjs). A third found a real fault, the icon that stayed away (17AC).
- **And with other fonts.** Four signs in the game's words (→ ▲ ≤ ∞) and the emoji of a shared Daily are not in its letters: the machine draws them, 0.6 to 1.06 em wide. The
  sections that measure words passed with the fonts of a plain Ubuntu (DejaVu, Liberation, Noto Color Emoji; `FONTCONFIG_FILE` names a list of folders), which is what GitHub's machine should
  have, and with the widest stand-ins, a Chinese font whose signs are as wide as they are high. The whole gate ran with the first of the two.

## 17AJ. The region its card is about (ninth round)
On a phone held upright a region's card covers more than half of the map, and often it covered the very region it was about. A picture of the first lesson showed it: a new player
taps the region that glows, and it is gone under the card that asks them to attack it. The live version does the same.
- **Why.** The map did make room when a card opened. But:
  - The camera's limit keeps the middle of the screen over the land, so it pulled the map down again: a region in the south slid back under its card.
  - Room was made once, and the card grows later: by 101 px when "Attack! Battles take a minute or two." gets its place above the button.
  - The card's place was measured while it was still sliding in, 40 px too low.
- **Measured before:** a new player's first region lay under its card in 10 of 10 new realms (390×844 and 390×664). After that, over 24 worlds with 668 regions: the names of 3 to 12% of
  them at 390×844 and 8 to 19% at 390×664 and 360×740, by how near the map was; for 14 to 30% it moved up and slid back.
- **Now** (`scenes/cardRoom.js`):
  - The southern limit goes by what the card leaves free: the middle of that part stays over the land (`camera.cover`). The card closed, the map comes back by itself.
  - When the card grows too near to a region that could be seen, the map makes room again. It waits for a finger that is down, and it leaves alone a map that the player has taken elsewhere.
  - The card's place comes from the layout, which knows nothing of the slide-in.
  - Where the free strip is too narrow for the usual 56 px of distance, the region goes to its middle: on 320×568 its name and its "Easy" stand in 34 px between the gold bar and the card.
- **A card at the side** (a tablet, a phone held sideways, a desktop) hid none: the same 668 regions at nine screen sizes. Nothing changed there (but see 17AK).
- **The arrow keys, too** (found by reading). With a card open, the map's cursor went under it at 11 of 31 key presses at 1280×800 and 7 of 31 at 1024×768: the map followed it to the edges of the
  screen, not to those of what the card leaves free. Now at none of 93 (768×1024 too). A cursor out of sight goes to the middle of the free part, as before to the middle of the screen.
  And the arrow keys went on from where the cursor had been before, from home at first, whichever region had been clicked meanwhile: the cursor goes along with every card that opens now.
- **Held still, the map stays** (the new check found it): the glide after a drag went by the finger's last movements, however long ago they were. A map that was moved, held still for a second and
  let go flew on by 80 to 180 px, with a mouse every time. What came more than 120 ms before the finger was lifted does not count now. A map that is thrown glides as before.
- Tests: scenes.cardRoom (the real camera, a card that opens, slides in, grows, shrinks and closes; a notch, a tablet, the smallest phone), camera, input. Browser (`ROBUST_ONLY=11`): real touches on a new
  realm up to "Attack!", at the southern edge, with a finger resting on the map while the card grows, and on a map taken elsewhere; the arrow keys beside a desktop's card. 49 of 49 mutations are caught.

## 17AK. Read once more by somebody else (ninth round)
A fresh reader, who knew nothing but the documents, went through the code of 17AG to 17AJ. Every finding was reproduced first; the last two they could not trace themselves.
- **A window that changes its size showed an empty map** (new with 17AI, never live). A new size empties the canvas, and a resting map may leave the next frame out: 33 of 111
  frames were shown empty while the size changed, now 0 of 97. It wakes the map before the next frame, as a turn of the wheel does (that one came a frame late).
- **A card that opens while the map still flies** (the live version as well) made room by where its region was at that moment, not by where it would be on landing. Back from another battle
  with the card still open, the region ended 686 px down, under its card; now at 235. Two quick presses of an arrow key sent the cursor to 8 px from the left edge; now to the middle of the
  free part. The flight's end counts now (`camera.goal`), and the map goes on to its zoom, in the time it had left.
- **"Falls, 6 short" on a settlement that had fallen already:** a chip stood until the next forecast was done (17AG). It goes with the settlement.
- **The arrow keys' cursor** (17AJ, never live) lost its place to a click on the mists: it goes along only with regions that can be seen. In another realm it starts at home again; its
  number meant another region there.
- **A card at the side, at the land's eastern edge** (the live version as well). The camera's limit pulled the map back towards the card, as in the south on a phone: with the map drawn small, 8 to 10% of
  the regions on an upright tablet and in half a laptop's screen, by up to 97 px (683×768; 4% of the names were partly under the card there), 2% at 1024 px wide, none from 1280. The eastern limit goes
  by what the card leaves free, too (`camera.cover(right, bottom)`).
- **The first words a player reads** (the live version as well) broke in the middle of one: "Idle conquest on a living hex world. Real-", and "time battles. ..." on the next line, on every screen 375 to 393 px
  wide: most iPhones. A line of the title ends where a sentence ends now, from 320 px up; at Larger text a long sentence breaks into two halves instead of leaving one word alone. A scan of every other screen of
  the text audit found no second word broken like that.
- **The size of text that most people have** was the one the audit left out on an upright phone. There, at 360 px, two faults were to be seen (both in the live version as well): the longest names of
  regions lost their last letters beside "almost no chance", "No battle needed" or "No passable border" in the Regions list (about one region in 1300, one in 130 among the walled off), and in a Duel or on
  Holy Ground the line across the greyed powers lay over half of a level number. The name has the row's room first now, and what stands beside it takes two lines if it must; powers that cannot be used show
  no level. The narrower phone is audited at the usual size, too. The same audit, run once on three tablets (768×1024, 820×1180, 1180×820) and two desktops (1440×900, 1920×1080), found nothing.
- **Left as they are:** a page of the old version that a browser still holds may wait for Google's letters once more, as the live version does (reasoned, not seen); under a finger that lies still, and during a
  conquest's flood, the map may be drawn 30 to 41 times a second.
- **Three scripted new players** (22 minutes in real time each, a desktop and two phones): no error, never stuck, 8 to 13 battles, no more interruptions than planned. One lost the same Fair region five times in
  a row, at "about 7 in 10". So this was measured: **the odds hold for many regions (17P), hardly for one that has just beaten you.** First dynasty, 12 new worlds, every region fought eight times by the
  same player, their numbers nudged by up to 4%: of those that read Fair (73%), three in four were won every time and one in twelve never. Whoever lost there won the next try at the same strength 19% of the
  time (Easy 46%, Hard 25%) if they fought the same way. A person may fight another way, and the defeat's card says what broke the attack; the region's card says the same odds again. An idea for later
  (docs/BACKLOG.md), not for this round: it would change what the odds promise.
- Tests: scenes.cardRoom (a card that opens during a flight, a column at the eastern edge), camera, ui.forecast, battle.forecast. Browser: `ROBUST_ONLY=10` (a window whose size changes thirty times, a
  notch of the wheel), `ROBUST_ONLY=11` (to another battle and back, two quick arrow keys, a click on the mists, another realm). `TEXTAUDIT_ONLY=390x844` (the title's lines at six widths),
  `TEXTAUDIT_ONLY=360x740` (the usual size). 64 mutations of 17AJ and 17AK are caught by the unit tests, 28 in the browser, none is missed.
- Part 10 had never run in Safari's engine: a press there waited behind the page's own promise, and three checks failed. The page records its frames by itself now, and the part passes in both engines.
- One false alarm less: the reading of how far words stand out takes two or three pictures, and a notice that left between them had letters of 1 to 1 (seen in Safari's engine). What is too weak is read once
  more now, until two readings agree; a word that is really too weak is told as before.
- And another, found when every section ran in Safari's engine on the final code: with two other battles running, a battle on a tablet was "smaller for rows that cover nothing (0.97)". The check of the
  battle line sets the window's size again and read the zoom 60 ms later, but a picture takes longer there when other pages run beside it, and until it is drawn the zoom is only held between its two limits
  (45, on its way to 60). The check waits until the view has arrived now. And it measures what the game makes room for: a settlement's flag, its number and its sides, not just its place. By the narrower
  measure it would have complained about 6 of 72 battles in other worlds; the game itself was never smaller without need. A game that makes room where no settlement lies is caught, and so is one that never
  makes any.

## QA
- `npm test`
- `node tools/checkpure.js`
- `node tools/modulepreload.mjs --check`
- a real-browser retreat at 1440×900 and 390×844 (the line fits in four lines on a phone)
- the victory card's rows in a real browser (17A)
- `node tools/check.mjs --only=marks` (17C)
- `node tools/hints.mjs`, `node tools/a11ycheck.mjs`, `node tools/iconcheck.mjs` (17E)
- `node tools/check.mjs --only=robust`, `--only=challenges`, `--only=frontier`, `--only=goals` (17I)
- `node tools/check.mjs --only=robust`, `--only=challenges`, `--only=frontier`, `--only=phase5` (17J)
- `node tools/check.mjs --only=update` (17K)
- `node tools/check.mjs --only=panels`, `--only=presses` (17L; the presses alone: three pages that need the machine to themselves)
- `node tools/check.mjs --only=desktop`, `VARIETY_ONLY=desktop node tools/check.mjs --only=variety` (17N)
- `node tools/check.mjs --only=phase12`, `TEXTAUDIT_ONLY=cards node tools/check.mjs --only=textaudit`, `node tools/gallery/works-check.mjs` (17O)
- `node tools/check.mjs --only=desktop,phone,panels` (17O: the odds the Sabotage button promises are the odds the card shows once it is paid for; `panels` does it on a region where both steps change the words)
- `node tools/labelAudit.mjs --seeds=73-84 --jobs=3 --probeEvery=3` (17P, about 8 minutes)
- `node tools/check.mjs --only=sideways,toplane,textaudit`, `node tools/hints.mjs --only=740x310,844x390,768x1024` (17Q; `SIDEWAYS_ONLY=740` and `TOPLANE_ONLY=768x1024` run one
  screen of theirs)
- `node tools/check.mjs --only=battleline` (17R; `BATTLELINE_ONLY=360x740` runs one of its three pages)
- `node tools/check.mjs --only=textaudit` (17S; `TEXTAUDIT_ONLY=narrow` for 320 and 280 px, `narrow-phone` for one page of it), `node tools/hints.mjs --only=320x568`
- `node tools/check.mjs --only=goldbar,dialogs`, `TEXTAUDIT_ONLY=late node tools/check.mjs --only=textaudit` (17T; `DIALOGS_ONLY=360x740` and `TEXTAUDIT_ONLY=late-320x568` run one
  screen of theirs)
- `node tools/check.mjs --only=desktop,phone,panels` (17U: the sound that comes back, nothing marked, the way out of a browser that forgets), and with `--engine=webkit` whatever an iPhone's player
  sees: `panels,goldbar,dialogs,options,toplane,battleline,sideways,textaudit`
- `node tools/check.mjs --only=desktop,phone,battleline`, `node tools/hints.mjs --only=320x568`, `node tools/hints.mjs --only=390x844,740x310,768x1024 --text=larger` (17V)
- `node tools/check.mjs --only=robust,battleline,phase12` (17W)
- `node tools/check.mjs --only=desktop,phone,panels`, and `--engine=webkit --only=phone` (17X)
- `node tools/check.mjs --only=frontier,toplane,sideways`, and `--engine=webkit --only=goals,keepsakes` (17Y; `TOPLANE_ONLY=phone` and `SIDEWAYS_ONLY=740` run one screen of theirs)
- `node tools/pressall.mjs` (17Z; about half an hour; `--only=raid,vendetta` for the ✕ alone), `node tools/check.mjs --only=phase7,options,dialogs` (17Z: the last two Boons, the key of a locked power, the order of the `?` card),
  `--only=phase5,codex` (Iron Will, a lost Quick Conquest, the pages after a founding), `PHASE7_ONLY=held node tools/check.mjs --only=phase7` (two Boons in a row while they wait their turn)
- `ROBUST_ONLY=7,2 node tools/check.mjs --only=robust` (17AA: the hours away; one part of the section or several)
- `ROBUST_ONLY=8 node tools/check.mjs --only=robust`, and with `--engine=webkit` (17AB: a phone and a tablet that may hold 224 MB of canvases, and a page that may hold 60; the check refuses new ones past that, as Safari did, and counts a dropped
  one for good)
- `ROBUST_ONLY=9,4 node tools/check.mjs --only=robust`, and with `--engine=webkit` (17AC: every canvas of the page emptied, with the browser's word and without; a saved battle that is broken)
- `node tools/check.mjs --only=panels,challenges,variety,goals`, the same with `--engine=webkit`, `node tools/check.mjs --base=hex-dominion --only=deploy` (17AD)
- `node tools/check.mjs --only=desktop,toplane,variety`, and `--engine=webkit --only=toplane,variety,robust` (17AE)
- `node tools/check.mjs --only=challenges,goals,codex`, the same with `--engine=webkit`, `TEXTAUDIT_ONLY=cards node tools/check.mjs --only=textaudit`, `PRESSES_ONLY=guard node tools/check.mjs --only=presses` (17AF; `CHALLENGES_ONLY=panels,nogold` runs the
  two pages that are its own)
- `node tools/check.mjs --only=desktop,phone`, and `--engine=webkit --only=desktop,phone` (17AG)
- `node tools/check.mjs --base=hex-dominion --only=deploy` (17AH: every other server is silent)
- `ROBUST_ONLY=10 node tools/check.mjs --only=robust`, and with `--engine=webkit` (17AI)
- `ROBUST_ONLY=11 node tools/check.mjs --only=robust`, and with `--engine=webkit` (17AJ)
- `ROBUST_ONLY=10,11 node tools/check.mjs --only=robust` and `TEXTAUDIT_ONLY=upright node tools/check.mjs --only=textaudit`, both with `--engine=webkit` too (17AK)
- the full `node tools/check.mjs`

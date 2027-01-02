# Hex Dominion 2 — redesign status (lead designer's log)

Branch `redesign` (v1 preserved at tag `v1-final` and playable at `classic.html`).
Nothing has been committed or pushed yet; `main` (which auto-deploys to GitHub Pages) is
untouched.

## ROUND 4 (2026-10-02): the Living Frontier, in progress
The user found the loop boring ("fight the next area, then upgrade"). Brainstorm: docs/PROGRESSION-PLANS.md. Picked B + C plus
counterattacks (live only, gentle trickle while away), fortifications that change hands, up to 3 concurrent battles with switching
+ Steward AI, occupation (retake restores), Renown for festivals. Design DESIGN §10, contract ARCHITECTURE §10, phases
docs/PLAN-FRONTIER.md. Phase 1 started 2026-10-02 with two opus55-engineers: sim/meta (new; defense mode, steward, frontier/forts/militia meta,
campaign + tuning, writes docs/briefs/frontier-hookup.md) and integration (the RC2 QA engineer; Step 1 = battle manager refactor with no
behaviour change, Step 2 = tray/switching/markers/occupation/fortify UI/away report/tutorial/checks).
- Integration Step 1 DONE: `game/app/battles.js` manager (state.battles, legacy migration, sanitizeBattles, the scene is a view;
  setStewardDecide slot); 942/942, all checks green. Step 2 in progress (tray, Map button, Tab, second attack, markers,
  occupied visuals; `check.mjs --only=frontier`). progression.js foundDynasty now sets battles: [] (relayed to sim/meta).
- Sim/meta defense API FINAL (balance still tuning): defenseArena.js (site 0 = ENEMY camp in defense arenas), defense mode results,
  steward.js styles, fortification site fields, meta frontier/forts/militia. Lead: retreating from a defense = abandoning → occupy.
  Relayed to integration for Step 2 wiring.
- **Sim/meta Phase 1 DONE** (1010/1010): in person 86 % hold, Captain 54 %, waits ≤ 28 min (12/12), D1 1h24, retakes all
  Easy/Fair, away-rule tests, determinism, perf. Lead: fortified regions too safe (92-100 %) → smart targeting of weak spots +
  siege preparation (target 85-90 % unattended); Walls I ~×1.35; Captain ≥ 55 % in the first two depth bands. DESIGN §10.3
  updated. Integration resumed Step 2 after the usage limit (~03:10 reset).
- Tuning round DONE (1013/1013): weak-spot targeting (FRONTIER.targeting) + siege prep (+12 %/fort level); Walls ×1.5/1.65/1.85, Hall
  ×1.6/2.0/2.4, Tower kills 0.6/0.9/1.2; fort pairs Captain 85-91 % / in person 98-99 %; Captain by depth 57/70/57/45/35/78 %;
  campaign losses 0-2/seed, waits ≤ 28 m, D1 1h23. Lead: accept the numbers; fix campaign.mjs so only one overlapping battle is
  in person (the rest stewarded) and re-measure losses; no game changes unless losses spiral.
- 2026-10-02 10:45: a NEW session. Tree 1013/1013, 72 uncommitted Phase 1 files. Integration had most of Step 2 in place (frontierLoop,
  tray, markers, war bands, occupation render, incoming toast, away report, defense checks in progress); both agents resumed
  (integration: finish Step 2 + full regression + screenshots; sim/meta: report the one-battle campaign re-measure).
- **Sim/meta DONE for Phase 1**: one-battle-at-a-time campaign → live losses [2,0,1,3,1,0,0,0,1,2,3,2], max 2 occupied, 15 retakes
  (14 Easy), in person 24 (96 %), Captain 156 (91 %), 2+ forts 128/128 held, waits median 11m26 / worst 23m52, D1 1h22. The campaign
  policy FORT_THREAT 0.8→0.9 (bot behaviour only; lead accepted). 1013/1013 verified by the lead.
- **Integration Step 2 DONE → PHASE 1 COMPLETE** (~12:30): frontier loop on active time, incoming toast + Go, defense view (Hold timer,
  Abandon copy, Defended / Region lost cards), Walls ring, occupied hatching + Retake card, Fortifications panel, away report, tray
  with a Captain toggle, tutorial F1-F4; check frontier 153, desktop 191, phone 188, --base=temp 421, a11y/icons/hints/galleries
  green; screens `screenshots/frontier/`. Lead: approved + 3 polish fixes (honest retake reward copy, camp badge above squads,
  war-band label vs region label). Next: hand Phase 1 to the user to play; then Phase 2 (Generals + Renown).
- **PHASE 2 started** (~12:45): lead wrote DESIGN §10.11 (Generals roster/levels/skills/actives/steward/assignment/wounds) and §10.12
  (Renown earn/spend, Festivals). The sim/meta engineer is building generals.js, renown.js, abilities in the sim, the steward by
  style/level, configs, balance, campaign, and docs/briefs/phase2-hookup.md. Integration does the Phase 2 UI after the Phase 1 polish.
- Phase 1 polish DONE: conquestBounty()/crownsPayable() (honest retake reward, one source), badges drawn above squads/fx, war-band
  badge avoids label boxes. 1014/1014; frontier 159, desktop 191, phone 188.
- Phase 2 meta/sim API FINAL (tuning ongoing): generals persist (sanitizeGenerals), renown per dynasty, playerBattleStats {commander},
  ability command + abilityState, settleCommander, renown returned from awardCrowns/defenseReward/conquer (+recruited), spends with
  refusals, panel data fns. Integration started the Phase 2 UI (HUD laurel + Generals panel, commander picker, ability button G,
  recruitment card, Festival/Muster on the card, tutorial G1/G2/R1, checks, screenshots/phase2/).
- **Sim/meta Phase 2 DONE**: generals ×1.05-1.09 (L1) / ×1.15-1.20 (L10) army power; unattended no-fort holds L1 66-81 %, L10 73-89 %;
  Renown ~100/D1 (7 festivals); D1 1h21; D2/D3 now 1.16×/1.26× (persistent Generals). Lead accepted: shorter later dynasties
  (long-term progress), Marshal 89 % (defensive specialist), festivals kept affordable. 1041/1042 (timing flake).
- **PHASE 3 detail written** (DESIGN §10.13: region types incl. Dragon boss, battle twists incl. Siege on capitals, world events).
  The sim/meta engineer started Phase 3. Both agents hit the usage limit (~15:30) and were resumed at 16:00 (1050/1053; Phase 3 in flight).
- Phase 3 sim/meta API FINAL (label recalibration ongoing): region.type/twist, feature sites, dragon events, the Lair falls with the dragon,
  conquer returns type/renown/dragonscale, boons/worldEvents state, tickEvents/accept/decline, duel runs. Phase 3 UI queued for
  integration after its Phase 2 report.
- **Sim/meta Phase 3 DONE** (1066/1066): D1 1h26, waits ≤ 30 m on 12/12, capitals 3m10, labels Easy 91 / Fair 77, card factors measured per
  twist/type, the attack-bot power quirk fixed. Problem: the Lair walls later dynasties (founding needs every region; worst wait 206 m).
  Lead: the Lair is OPTIONAL for founding (canFoundDynasty ignores it; DESIGN §10.13 updated) + re-measure the Duel (target 60-75 %).
- **Sim/meta Phase 3 CLOSED** (1067/1067): canFoundDynasty(state, world) ignores an unconquered Lair (1-arg form unchanged);
  foundDynasty(state, seed, newWorld?, currentWorld?); world-gen never places the Lair as a cut vertex. D1 1.33 h / D2 1.32x / D3 1.21x,
  waits > 40 m on 0/2/2 of 12 (worst 19/47/56 m). Gate garrison 26 -> 18, Holy Ground x0.8, unscouted Night label x0.92.
  Duel 74 % (28/38). Integration owes: world.js:478/:1176 + stateContainer.js:96 callers (phase3-hookup.md §7).
- **Integration Phase 2 UI ACCEPTED** (generals 127, frontier 159, desktop 191, phone 188, a11y 152, icons 25, hints 17 placed;
  gallery screenshots/phase2/). Lead polish sent: laurel Renown icon (was the Realm trophy), ability name as a header banner
  (was clipped under badges), General emblem on the ability button, tray chip subtitle = kind only + toggle renamed "Delegate",
  skill buttons state the real effect, Militia row typography, recruit lines -> config. Then Phase 3 UI per phase3-hookup.md.
- **2026-10-03 Phase 3 UI DONE, handed to the user for playtest** (user: less mid-way QA, one pass at the end). Final pass: npm 1072,
  desktop 191, phone 188, frontier 159, generals 127. Lead fix: ai.js defend() never reinforces the Gate (keep refilled it endlessly);
  this broke one label test (swarm Fair 92 %); sim re-fit the Siege label factor 0.88 -> 0.75, 1072/1072 green, D1 1.31 h / D2 1.28x /
  D3 1.24x, waits > 40 m on 0/1/1 of 12. Gates behind a settlement (15 of 48) kept: take the near settlement first.
- **2026-10-03 PHASE 4 "Goals and Rivals" STARTED** (user: "work on more of the new features"). Spec + contract: docs/PLAN-PHASE4.md
  (Bounty Board, Conquest Streak, Deeds across dynasties, Rival Grudges and Vendettas with a Champion, Phase 3 rough edges).
  Fresh Opus engineers: sim/meta (writes docs/briefs/phase4-hookup.md early) and integration (4E first, then UI, then hook-up).
  One QA pass at the end, then the user playtests.
- **2026-10-03 PHASE 4 DONE, handed to the user for playtest.** Sim/meta: bounties (13 kinds), streak (cap x1.3), 12 deeds / 29 tiers
  in state.generals.deeds, grudges (+16 per region) and Vendettas (war band x1.8, Champion power 2.0; held 82 %), 8 new voice
  triggers; D1 1.13 h / D2 1.44 h / D3 1.45 h, waits > 40 m on 0/1/0 of 12. Integration: board in the Regions panel (HUD full at
  360 px), streak chip under gold, Deeds grid + Trophy wall in Realm, grudge strip + card meter, Vendetta banner, Champion ring and
  pennant, envelope pip for dismissed offers. npm 1088/1089 (only the generateWorld timing test under load; ~100 ms alone);
  checks desktop 191, phone 188, generals 127, goals 118, hints + iconcheck ok. Gallery screenshots/phase4/. Open: swarm label
  calibration (ceiling 0.99), Champion gallery frames weak, INTEGRATION-NOTES has no Phase 4 section (brief is phase4-hookup.md).
- **2026-10-03 PHASE 5 "Dynasties that change the rules" STARTED** (user: "continue working"). Spec + contract: docs/PLAN-PHASE5.md
  (Edicts 1-of-3 at founding, Legacy tree in state.generals.legacy, Challenges, Quick Conquest for Easy regions, the founding
  ceremony; plus swarm calibration, defense retreats keep the streak, INTEGRATION-NOTES Phase 4/5). Fresh Opus sim/meta +
  integration engineers; one QA pass at the end.
- **Sim/meta Phase 5 DONE** (1105/1105): edictMods = the one modifier source (Edict + Challenges + Legacy); 15 Legacy nodes in
  state.generals.legacy; foundDynasty(..., {edict, challenges, legacyBuys}); Quick Conquest driven by the attacker bot (steward
  only 65-81 %), 99.6 % on Easy. D1 1.13 h / D2 1.17x / D3 1.13x, 0 waits > 40 m; every Edict D2 0.91-1.37x (Warrior Kings
  cooldown cost eased +50 -> +35 %). Swarm label honest again via GENERALS.cardCredit.vs.swarm = 3, test ceiling back to 0.92.
  Later: an economy pass with the campaign reading the commander-credited card (D1 would drop to 1.04 h).
- **2026-10-04 PHASE 6 "The Ashen Host" STARTED** (spec docs/PLAN-PHASE6.md): rival rotation from D2, a 4th rival with The
  Fallen Rise (20 % of your losses join them; Firestorm burns the dead), the Barrow Keep Rising, the Gravewarden General, the Pale
  Margrave voice, + the credited-card economy pass. Sim/meta started in NEW files only while Phase 5 integration finishes its QA;
  lead sends "Phase 5 QA done" to unlock edits. Integration for Phase 6 starts after the Phase 5 report.
- **2026-10-04 PHASE 5 DONE** (integration): founding ceremony (game/ui/ceremony.js, 5 steps, full screen < 600 px), Realm Edict +
  laurels + Legacy tree, Quick Conquest button/overlay (600 sim steps per frame), Edict/Challenge UI effects, tutorial D1 (inside the
  ceremony) + D2 (afterDone flag), Realm stats split This dynasty / All time. Final pass: npm 1105, phase5 96, desktop 191, phone 188,
  frontier 159, generals 129, goals 118, hints all placed, iconcheck ok. Gallery screenshots/phase5/. Phase 6 unlocked; Phase 6
  integration engineer started.
- **2026-10-04 COMMITTED + DEPLOYED** b425e2b (Phases 1-5 + Phase 6 WIP) to redesign and main (user: "commit and push whatever i need
  to test", then "merge to main and deploy"). Pages deploys via the "Deploy to GitHub Pages" workflow on main.
- **Sim/meta Phase 6 DONE** (after b425e2b, uncommitted): Barrow Keep Rising 0.05 + DIFFICULTY.undyingCapital 1.45; undying card 2.1,
  personalityStat 0.75, lighter settlement mix; UPGRADE_COST_MULT 1.2 (credited-card economy); swarm card credit 3 -> 1.5.
  D1 1.24 h, D2 (Ashen) 1.34x, D3 1.38 h; Ashen fights 1.10x / capital 1.03x. Watch: Ashen Easy 78 % on one sweep (noise?).
- **DEPLOY BLOCKED:** the Pages workflow runs the FULL check.mjs (+ --base=temp); b425e2b failed 8 checks (keepsakes: Found a Dynasty /
  Chronicle pushed off the first screen by the new Realm sections; variety: Merchant deals no longer open on desktop; phone Plague/Holy
  Ground). Live site still a48e1d7. Balance commit 4d64d2b pushed to redesign + main (same failures expected). Integration is fixing;
  lead decided the Realm order: Dynasty (when won) > compact Edict line > Chronicle > Deeds/Trophies/stats/Legacy.
- **Deploy fixed:** c41340d (Realm order + robust variety checks) and 96d5252 (performance.setResourceTimingBufferSize(2000): the game loads
  258 files and the 250-entry default dropped some from the offline precache). Verified on a clean worktree with the CI commands, then
  pushed to redesign + main (96d5252). **LIVE 2026-10-04:** the Pages workflow passed (verify, browser, deploy) and
  https://ka1e27.github.io/temp/ serves 96d5252.
- **Phase 6 integration DONE (uncommitted):** Ashen colours #5c5b64 / #2c2b33 / #a9dfd6 (CIEDE2000 >= 20.4 under all visions), skull-crown
  emblem, 1.9x territory wash, battleAshen.js + ashenFx.js (rise wisps, ember burn, Rising ring, Raise the Fallen), card line, A1 hint,
  Gravewarden card. Final pass all green incl. new --only=phase6 (72). Gallery screenshots/phase6/. Gaps: no live check for Raise the
  Fallen; burning ground is not restored after a reload.
- **2026-10-04 PHASE 7 "Boons and Relics" STARTED** (user: "continue working"). Spec: docs/PLAN-PHASE7.md. 1-of-3 Boon drafts after
  battle conquests (24 Boons, 4 Duos, rarities, cursed; War Council kept), 4 Relics per continent (Ruins first) + a lasting Reliquary,
  Phase 6 leftovers. Fresh sim/meta + integration engineers. The Phase 6 UI (9 files, uncommitted) is snapshotted in
  scratchpad/p6snap: it PASSED the full CI gate (npm 1117, full check.mjs, --base=temp). Deploy on request: commit in the
  snapshot worktree, push that commit to redesign + main, then git reset (mixed) the main tree onto it.
- **Phase 6 visuals LIVE** (Pages run passed: verify, browser, deploy) as 8c46c94 (the snapshot commit) to redesign + main at the user's "deploy Phase 6"; the main tree
  was reset onto it with the Phase 7 WIP kept as uncommitted diffs.
- **Sim/meta Phase 7 DONE** (1138/1138): 24 Boons (Royal Hoard replaces War Chest), 4 Duos, boonMods = the one source, sim hooks in
  game/battle/boons.js (boonTriggered), 8 Relics (4 per continent) + Reliquary + Reliquarian deed. UPGRADE_COST_MULT 1.2 -> 1.5:
  D1 1.13 h / D2 1.39 h / D3 1.24 h, 0 waits > 40 m; no Boon trivialises battles (best win rate 82 %). Lead change in progress:
  drafts only after Fair+ wins, typed regions and capitals (the bot owned 21 of 24 by the end of D1). Later: 8 more Boons.
  Gating done (1139/1139): median 14 Boons at the end of D1; D1 1.27 h / D2 1.37 h / D3 1.26 h, 0 waits > 40 m.
- **Integration Phase 7 playable** (uncommitted): post-battle draft (rarity frames, Champion's eye, Decide later + Boon chip), Duo
  reveal, Boons strip + Reliquary in Realm, Relic glint/card line/claim moment, boonTriggered pops, K1/L1 hints, Raise the Fallen
  check, burn ground restored after reload. Full check.mjs 1490 ok / 1 FAIL (flaky phase6 "Firestorm burns the dead"), base=temp
  ok. Lead asked: make that step deterministic, queue recruit card vs draft, chest 1.5x, INTEGRATION-NOTES Phase 7, then re-run the gate.
- **Phase 7 READY TO DEPLOY** (uncommitted): flake root-caused to check staging (phase6 7/7 green), post-battle moments queued
  (conquest > Relic claim > recruit > Boon draft > map), chest 24-44 px; deploy gate passed (npm 1139, full check.mjs 1491 ok,
  --base=temp 421 ok).
- **Phase 7 committed 6560e5f** and verified on a clean worktree (full check.mjs + --base=temp passed; npm 1139 on a re-run, the
  generateWorld timing test flakes in parallel runs), pushed to redesign + main at the user's "deploy Phase 7". **LIVE** (Pages run passed).
- **2026-10-04 PHASE 8 STARTED** (spec docs/PLAN-PHASE8.md): performance (tools/perf.mjs, budgets, fixes), an in-game Codex, and
  content (+8 Boons, +2 Duos, +4 Relics, +2 events, robust generateWorld timing test). Content (sim) + perf/Codex (integration).
- **Content Phase 8 DONE** (uncommitted): 32 Boons, 6 Duos, 12 Relics, Deserters + Harvest Festival (x3 for 10 min, 60 s of income),
  Reliquarian tiers [1,6,12], War Drums +15 %/6 s, generateWorld test takes the best of 3. D1 1.30 h / D2 1.49 h / D3 1.28 h,
  14.5 Boons at the end of D1. npm 1158/1160 (2 icon tests wait on integration).
- **Perf + Codex Phase 8 DONE** (uncommitted): tools/perf.mjs; title 4.2 -> 2.2 s, map 5.4 -> 3.5 s, big battle p95 41 -> 25 ms, Ashen
  49 -> 22 ms, Dragon 41 -> 23 ms, meta tick 0.54 ms, save 6.6 KB (worst offender: #ui:has() CSS restyling every frame; sprite/label
  caches; terrain bake off the title; generated modulepreload, A/B 2.2 vs 3.2 s). Codex: 34 topics, locked until met, revisit hints,
  "?" in every panel. 8C UI done. Gate green after re-runs. Lead asked: one stacking column for top toasts (the Deed toast covered
  the leader banner) + make the generals tray-picker check deterministic, then re-run the gate.
- **Phase 8 READY TO DEPLOY:** top-notice lane (layoutTopLane, phone cap 2, a no-overlap assertion in hintMonitor, --only=toplane),
  generals flake fixed (a focus race in the check). Snapshot scratchpad/p8snap (86 files, no Phase 9) passed the full gate: npm 1160,
  full check.mjs, --base=temp. **Committed 9de1c05 from the snapshot and pushed to redesign + main** at the user's "deploy
  Phase 8" (2026-10-05); the main tree was reset onto it with the Phase 9 WIP kept as diffs.
  CI failed 9de1c05 on phase6 phone (the Gravewarden step picked a region that surrendered once the commander was credited);
  fixed in 59475b7 and redeployed: **LIVE** (Pages run passed). Known: the phase6 "Firestorm burns the dead" step still flakes about 1 in 3 under load (burn present,
  burned 0); assigned to the Phase 9 integration engineer. A Windows-only artifact: the modulepreload check fails in CRLF
  worktrees (content identical); CI on Linux is fine.
- **Phase 9 DONE + READY TO DEPLOY** (integration, gate green: npm 1180, full check.mjs 1658 ok, --base=temp ok, phase6 5/5): the
  Challenges hub (title + Settings), sandboxed play (stateContainer enterSandbox/leaveSandbox; realm byte-identical), goal tracker,
  result + share line, daily reward, banner styles, Codex group, hint J1, lazy-loaded kit. The phase6 Firestorm flake was a Relic
  (the Gravewarden's Lantern) picked up earlier in the run; fixed. Snapshot scratchpad/p9snap (45 files on 59475b7).
- **2026-10-05 PHASE 10 "Cohesion" STARTED** (user: "after phase 9 finishes continue working"): docs/PLAN-PHASE10.md. A first-hour
  interruption audit (tools/firstHour.mjs, pacing targets) + a rough-edge sweep (1:37 vs 1:38, tracker wording, banner over modals,
  galleries, a Cartographer check, Lantern text, CRLF-safe preload check). One engineer owns the whole tree.
- **Phase 10 DONE** (uncommitted): pacer (app/pacer.js, 152 s between first appearances; the first raid exempt), hint pacing,
  merged post-battle toasts, quieter leader lines for the first 10 min, the first Boon held off battles; all 9 sweep items done. First
  hour (seed 7): busiest minute 11 -> 5, unlock misses 12 -> 1. npm 1187, gate sections green. Snapshot scratchpad/p10snap (Phase 9+10,
  73 files on 59475b7) is running the full gate. Found: only 9 battles in a human-paced first hour (a Hard/Deadly wall from about
  minute 5) and the first raid at about minute 40.
- **2026-10-05 PHASE 11 "Early flow" STARTED** (docs/PLAN-PHASE11.md): a human-policy measure across seeds; targets >= 18 battles in
  the first hour, Easy/Fair available >= 75 % of minutes, idle <= 4 min; the first raid 2-5 min after the grace; campaign guards kept.
- **Phases 9 + 10 committed dc73d40** from the gate-verified snapshot (npm 1187, full check.mjs, --base=temp) and pushed to redesign + main
  at the user's "deploy Phase 9 and 10" (2026-10-05); the main tree was reset onto it with the Phase 11 WIP kept.
  **CI BLOCKED the deploy twice** (the site is still Phase 8): check.mjs §3b "a real click on Scout records the scouting" fails on CI
  every time (the click lands, the scouting never records) while passing locally; a one-off defense failure did not repeat. Theory: the
  card rebuilds between mousedown and mouseup on the slow runner. An isolated-worktree engineer is reproducing it with --cpu throttling.
- **Phase 11 (uncommitted) first pass:** campaign --policy=human (32 seeds); ladderCurve 1.12; upgrade cost ramp 1.0 -> 1.5 by level 8;
  map labels credit the commander (as the card does); first raid scheduled 75-255 s after the grace. Human first hour: battles 21 -> 26,
  Easy/Fair minutes 50 -> 79 %, longest idle 14.4 -> 9.5 min (target 4 unreachable by config: walls are map structure). D1 1.03 h.
  Lead -> 11b: UNREST (the weakest frontier region thins 6 %/min, up to 30 %, after 3 min with nothing Easy/Fair), Best value rates
  Powers cards too, the pacer reserves a slot around the scheduled first raid; then the full gate.
- **CI blocker ROOT-CAUSED + FIXED (b694eb8, pushed to redesign + main):** a real Phase 10 bug. The delayed Attack hint opened its
  slot in the region card and the phone bottom sheet grew ~100 px mid-tap, so taps landed on the wrong button. Fix: card layout
  changes are held while a pointer is down (+250 ms). Also: the council "Bought X" line no longer shifts the Buy buttons; check.mjs
  --cpu/--tz and a Scout regression step. Verified on the worktree (cpu=4 3x, full gate, npm 1187). The Phase 11 engineer is applying
  the patch to the main tree (done; local redesign = b694eb8). **LIVE 2026-10-05:** after two GitHub-side failures (Chrome never started;
  jobs never got runners), the third attempt passed: Phases 1-10 + the fix are on Pages at b694eb8.
- **Phase 11b DONE** (uncommitted on b694eb8): UNREST (game/config/unrest.js, meta/unrest*.js, app/unrestLoop.js; 90 s / 20 %/min / -40 %
  / recovers 2 %/min, through enemyBattleStats so labels and fights include it; not in challenges), Best value rates Powers too (fix in
  progress: only cards affordable within ~60 s of income), the pacer reserves 150 s around the planned first raid. Human first hour (32
  seeds): 26 battles, Easy/Fair 89 %, longest stretch with nothing Easy/Fair 4.9 min. Optimal D1 1.01 h, D2 1.25x, D3 1.09x, 0 waits > 40.
  Gate: npm 1198, full check.mjs in 16 groups (1700), --base=temp 426, desktop/phone --cpu=4 green. Watch in playtest: Unrest is generous.
  Best value: only cards affordable within 60 s of income (BEST_VALUE.horizonSec) + a cross-tab pointer; npm 1199. Snapshot
  scratchpad/p11snap (38 files on b694eb8) PASSED the full gate in one run (npm 1199, full check.mjs, --base=temp). **Committed 9a98333 and pushed to
  redesign + main** at the user's "deploy Phase 11" (2026-10-05); the main tree was reset onto it with the Phase 12 WIP kept. **LIVE** (Pages run passed first time).
- **2026-10-05 PHASE 12 "The Sea Kings" STARTED** (docs/PLAN-PHASE12.md): archipelago continents from D3 (fords, harbours, sea lanes), a
  6th rival (raider, coastal raids, Longships), the Tide Fortress, the Admiral, the Sea Queen, +3 Boons, +2 Relics, Shipwreck.
  Sim/meta + integration engineers.
- **Sim/meta Phase 12 DONE** (npm 1216): config/sea.js; world/archipelago.js (1-in-3 from D3, 3-5 islands, fords stay in their region,
  harbours, sea lanes; land worlds byte-identical); battle/sea.js + seaArena.js (local lanes, quay sites, the Tide, sea reinforcements,
  Broadside); raider AI and coastal raids; the Admiral; the Sea Queen; +3 Boons, +2 Relics, Shipwreck. D3 archipelago 0.97x land,
  Sea Kings fights 0.89x/1.03x, Tide Fortress 0 timeouts, D1 human pace unchanged. Lead: make the Tide flood the approach routes
  (catch something in 30-60 % of fortress fights). Done (npm 1217): the Tide floods tidal tiles on the approach routes (routeRadius 5,
  keepShore 2); it catches some squad in 12/12 fortress fights, costing 3.1 % of troops sent (max 9.3 %), 0 timeouts. The Drowned Crown is
  Shipwreck-only (it had been cancelling the Tide on 8/12 seeds).
- **Phase 10 engineer pass (2026-10-05, uncommitted on top of the Phase 9 tree):** `tools/firstHour.mjs` (+ `firstHourProbe.js`, `firstHourBot.mjs`,
  `firstHourReport.mjs`): a 60-min scripted new player (seed 7, desktop, real presses) with an interruption log. Before: busiest minute 11 (the tutorial),
  14 systems unlocked in the first 8.5 min (12 spacing misses). Fixes: `app/pacer.js` (one new system per 150 play seconds (lead; was 190): intro hints, streak chip, first
  Deed, board, first Boon, first event / Vendetta; the first raid is exempt (lead) but restarts the clock), hint pacing (`HINT_PACE`: 10 s between new steps, calm steps, W3 after 2.5 s, B2/B4/B5 to battle 2),
  post-battle toast digest, a quieter leader rate in the first 10 min, no leader banner over modal cards. 10B: share time = result time (floor), "Capital
  taken" tracker words, Lantern text, CRLF-safe preload check, Cartographer real-input check (phase5), Champion gallery frames, Phase 9 gallery retaken,
  INTEGRATION-NOTES queue + pacing sections. Found by the audit: a steward-won defense threw in onRemoteConquest (fixed). Results in screenshots/phase10/.
- **2026-10-04/05 PHASE 9 STARTED** (spec docs/PLAN-PHASE9.md): Daily Challenge, 6 Scenarios, banner cosmetics. Sim/meta (new files
  first, now unlocked) + integration; both resumed after a usage limit.
- **Sim/meta Phase 9 DONE** (1180/1180): sandbox createChallengeGame -> {state, world} (small 30x24 continent, challenge mods
  through edictMods), dailySpec(yyyymmdd) with 4 rotating goals, 6 scenarios (bot: all 3 stars), lasting record under its own key
  (results, streak, banners, claimDailyReward once per date). Bot: 30/30 dailies (median 4:35). Fixing: two 43-min conquer days
  with several gated capitals -> cap the slowest daily at about 20 min. Rough edges: no leader lines for
  Plague/Merchant; an event toast closed with x cannot be reopened; phase3 gallery not re-shot after the gate/toast/plague fixes.
  - TODO: swarm calibration pass: Fair fights vs Amber won 98%, ceiling temporarily 0.98-0.99: 50 of 51 failed 0.98 (game/tests/balance.labels.test.js).
- **Integration Phase 2 polish + Phase 3 UI DONE** (report pending lead review): laurel everywhere Renown shows, ability banner, emblem on the
  ability button, "Delegate" tray toggle, real-effect skill picks, Militia row typography, recruit lines in config. Phase 3: §7 callers, boons /
  worldEvents state + save (Duel runs survive save), Gold Mine income on the card; map type badges + twist glyphs + Plague tint; card type /
  twist / boss rows; battle sprites (Bandit Camp, Gate, Shrine, Ancient Tower), Night / Blizzard / Flooded / Holy / Siege / Raid visuals, the
  Dragon (perch, flight, telegraph, breath, health, fall); world events loop (offer toasts, Merchant deals, Plague, Duel with its own card);
  Dragonscale in Realm; tutorial V1-V5. `check.mjs --only=variety`, `integration.phase3.test.js`, gallery `screenshots/phase3/`.
- **Integration Step 2 DONE** (~11:00): the tray (+ Captain toggle), Map / switching / Tab, a second attack, crossed swords, marching war bands,
  incoming toast with Go + countdown (`app/frontierLoop.js`, `__hd.raid`), defense runs on arrival (enemy camp at site 0, "Hold m:ss", Abandon copy,
  Defended / Region lost cards), the steward for unwatched runs (captain; stalwart with a commander), occupied hatch + badge + Retake card, the
  Fortifications panel (the Works panel parameterised) + fort marks on the map + walls in battle, the away report on the welcome card, tutorial
  F1-F4, battleThreat uses siteDefence (Walls). `check.mjs --only=frontier` (multi-battle + defenses, desktop and phone). Gallery
  `screenshots/frontier/` (`tools/frontiershots.mjs`).

## LIVE (2026-10-02): v2 deployed to GitHub Pages from main a48e1d7

## ROUND 3 (2026-09-30 ~11:00): user playtest feedback, done
The user played the RC and asked for: fixing misplaced tutorial hints; teaching sending, Rally and
every control (incl. shift-drag); auto-send; no marching through enemy territory; centred ×/gear
buttons; per-area upgrades. Lead design (DESIGN §4.3 supply lines, §4.4 front lines, §5.8 Region
Works, §6 tutorial; PLAYFEEL §4 placement rules + new step table W0-M4). Assigned in parallel:
- **Balance** (sim owner): A front lines (`battle/territory.js`, canRoute/routeFor/previewSend
  routable/refused), B supply lines in sim (`battle.supply`, SUPPLY config), report the API → then
  C Works effects hookup → D full recalibration.
- **Features**: Region Works (`game/meta/works.js`, `config/works.js`, worksPanel/worksChooser/
  worksMarks, gallery, `docs/briefs/works-hookup.md`); no state/save edits (integration applies).
- **Integration**: A hint placement fixes + an automated tip-to-target assertion across viewports,
  B icon-button centring + check, C the expanded tutorial + Replay + controls card → D supply/route
  UI after balance's API → E Works UI after features.

- Balance A+B DONE (~11:40): front lines + supply lines in the sim (canRoute/routeFor/tileOwner/
  computeTerritory, refused event, battle.supply, SUPPLY config, a player-only deadlock fallback),
  25 tests. API relayed to integration (D unlocked). Lead: War Camp placement maximises attackable
  non-keep sites; halo/link tiles if none; keep-first only when unavoidable.

- Features Region Works DONE (~12:30): `game/meta/{works,worksEffects}.js` (leaf split to avoid a cycle),
  `config/works.js`, worksPanel/worksChooser/worksIcons/worksMarks, 68 tests, gallery `screenshots/works/`,
  `docs/briefs/works-hookup.md`. Lead: add demolish (50 % refund, confirm); one per type per region;
  Watchtower scouts from L1. Balance C and integration E unlocked.

- Works demolish DONE (~12:50): `demolishWork` with 50 % refund across levels, an in-row confirm (Keep default,
  6 s auto-cancel), not farmable (tested), hookup doc updated. The features engineer is finished.

- Integration + balance hit the usage limit (~13:00); resumed 13:41. Suite 773/774 (integration's threat test).

- **Balance A-D DONE** (~15:00): front lines + corridors (`openCorridors`, soft-before-keep: 0 shielded arenas),
  supply lines, camp volley, Works hooks (+ Watchtower de-dominated), bot legal-route relay, recalibration: D1 1.30 h,
  D2 1.25×, D3 1.48×, waits OK except seed 7 (129 m), tutorial 65 s, labels Easy 97/Fair 78/Hard 59, Swift 51 %.
  Lead: corridors must be NEUTRAL (tileOwner -1, drawn untinted/dashed; the user asked for no enemy-land marching;
  DESIGN §4.4 Border marches); Barracks +camp growth, Stables +supply frequency (DESIGN §5.8); fix defensive-tower
  labels (seed 7). Short final balance round running. Integration told about link tiles, Works callers, camp arrows.

- **Balance final round DONE** (~16:30): link tiles neutral (tileOwner -1, 500+ route proof); Barracks ×1.16, Shrine
  ×1.07, Watchtower ×1.14, Market full-set ×1.15, Stables ×1.02 (misses); the seed-7 root cause was bot arrow-sizing
  (fixed; defensive-tower Easy 64→99 %); refit (troopPerTier 1.78); D1 1.31 h / D2 1.32× / D3 1.43×, waits ≤ 24 m in D1
  on 36 seeds. PROBLEM: winning battles too long (tier 1-2 1m51, tier 2 ~4 min, capitals 2m30). Lead: one more
  balance round on battle length (tier 1 ≤ 90 s, tier 2 ≤ 120 s, mid 60-120, capitals 120-180) + Stables field-clash
  strength (DESIGN §5.8). Integration owns Works copy (derive from config).

- Both hit the usage limit (~17:30); resumed 18:43. Suite 794/796 (balance label tests, mid-retune).

- **Integration A-E DONE** (~20:00): coach rewrite (live targets, tip ≤ 4.5 px at 7 viewports, `tools/hints.mjs` +
  `hintMonitor.js` assertion), icon centring (`tools/iconcheck.mjs`), set-based tutorial (W0-M4, Replay, controls card),
  supply/route UI (reach glow, grey No route, refusal shake, Ctrl/long-press/Auto+S, chevrons along routeFor, neutral
  corridors drawn untinted/dashed), Works UI + derived copy + guards. 794/796 (balance labels). Follow-ups sent:
  verify the supply-desk-2 frame (the straight gold arrow to an unreachable keep?), 44 px touch targets for the ×s,
  touch-action on chrome, phone M3 bubble.

- Integration follow-ups DONE (~21:00): the gold arrow was the TUTORIAL hand pointing at an unreachable keep (bug:
  noRoute scored as arrival 0; fixed + asserted); short-hop chevrons; waiting-line stub; `tools/supplyshots.mjs`; 44 px
  touch hit areas (iconcheck asserts); touch-action on chrome (pinch no longer zooms the page); phone M3 one-liner.
  Lead: the clean frame shows a LONG neutral corridor along the enemy region past the keep (the connector guarantee).
  Sent to balance: drop connectors, cap border marches at 3 tiles, never along the keep (DESIGN §4.4).

- **Discovery round** (~21:30, the user asked "look for more to work on"): three READ-ONLY fresh-eyes auditors
  launched on Sonnet 5.5: a playtester (new player, no design docs, real input desktop/phone/late game →
  `screenshots/fresheyes/`), a code bug-hunter (save integrity, time jumps, purity, dynasty reset, leaks, SW, errors),
  and an accessibility auditor (keyboard, screen reader, contrast/colour-blind, motion, touch →
  `screenshots/a11y/`). Features engineer building **Keepsakes** (DESIGN §5.9: Chronicle + Tapestry PNG export,
  `docs/briefs/keepsakes-hookup.md`). Balance still on battle length + corridor cap. Integration on standby.

- **Balance battle-length round DONE** (~22:30, 798/798): tier 1 42 s, tier 2 112 s (was ~245), mid 137 s, capital 204 s
  (campaign pooled 1m25/2m17/3m24); tutorial 60.6 s; D1 1.46 h, D2 1.29×, D3 1.39×; labels Easy 96/Fair 60/Hard 37;
  Stables cavalry charge (+25 % field strength/level, III ×1.06); corridors ≤ 3 tiles, no connectors. Lead: adopt
  config A (mid/capital accepted; capital design fix stays on the backlog); split the tier-1/tier-2 Swift par (last small item).

- Swift par split DONE (~23:00): tier1 43 s / tier2 114 s / mid 136 / capital 207 / deep 164 (only 7 samples) → Swift
  49-51 % per band, overall 50 %; Unbroken 70 %. 826/827 (the generateWorld timing flake). Balance engineer idle.

- **A11y audit DONE** (~01:00): blockers: no keyboard path for world/battle, unnamed battle controls and settings
  switches, no dialog focus management; major: no live regions, shortcuts leak through dialogs, Reduce Motion ignores the
  OS and misses camera/clouds/pulses, colour-only send arrow, contrast, azure≈violet for deut/prot. Lead wrote DESIGN
  §7.5a and sent integration an a11y round (Tier A semantics/dialogs/live/motion/contrast/targets; Tier B keyboard
  Regions panel + map/battle cursors, shape-coded arrow, colour-blind-safe factions, 12 px floor, SFX slider, 0.5×).

- **Bug-hunt audit DONE** (~01:30): HIGH: Attack on unbuildable (mountain-border) regions soft-locks (20 % of states); stale
  welcome/prosperity survive New Realm (negative gold); two tabs clobber the save; MEDIUM: unresumable battle bricks Continue;
  sw.js deletes OTHER apps' caches on the shared ka1e27.github.io origin (+5xx/captive-portal/timeout); weak save
  sanitisation; LOW: silent save failures, null getContext, formatters, clock-back prosperity re-celebrations. Clean:
  purity, determinism (world/battle/replay), dynasty reset, leaks, time gaps, prototype pollution. Routed: balance
  (canBuildArena + arena fallback, monotonic prosperity, core formatters); integration (robustness round between a11y
  Tier A and Tier B: try/catch scene entry, pending epochs, multi-tab saveSeq + banner, battle schema validation, SW fixes,
  sanitisation, save-fail toast, getContext fallback).

- **Keepsakes DONE** (~02:30): chronicle (chronicleState leaf + chronicle.js, 10 kinds, caps 40/60), chroniclePanel, tapestry
  (composeTapestry + worldImage.renderWorldImage + saveTapestry + saveMapButton), 68 tests, keepsakes-check 93/93, hookup doc.
  Lead: confirmed year/events; Tapestry numerals in Nunito lining, desktop width ~700 (~2.9 MB); phone Realm 2-col stats.
  Integration queue: a11y Tier A → robustness → Keepsakes hookup → a11y Tier B.

- Keepsakes tweaks DONE (~03:00): Nunito lining numerals, tapestryWidth desktop 700 (2.9 MB) / phone 600 (2.3 MB), phone
  2-col Realm CSS specified in hookup §8. The features engineer is finished.

- All three hit the usage limit (~04:00); resumed 11:23 (2026-10-01). Suite 906/912 (balance's difficulty/arena work in flight).

- **Fresh-eyes playtest DONE** (~12:30): no blockers, 0 console errors. Major: the W2 hint covers its target region (the
  monitor checked only the label box), the phone W3 hint covers bounty/par, the landscape card overflows, Space after clicking
  Speed cycles speed, the power/strength bar misleads on Deadly. Lead (DESIGN §5.3 win-chance bar, §4.8 Swift countdown,
  §7.5a speed cycle + Slow battles setting): balance adds `winChance()`; integration queue = a11y Tier A → robustness →
  playtest fixes (14 items) → Keepsakes hookup → a11y Tier B. Noted for later: the early idle promise feels thin (income +2-4/s).

- **Balance robustness DONE** (~13:30, 920/920): canBuildArena/arenaBlockedReason/attackableFrontier; approach strips may cross
  mountain ridges (arena-only pass tiles, ≤3) → blocked states 20 %→6.7 % (0 throw mismatches over 145k arenas); card charges
  strips (approachPerTile 0.3); removed the leftover ensureConnected connectors (469 arenas); monotonic prosperity; core
  formatters guarded; winChance(ratio) exact at the label edges. Campaign unchanged (D1 1.42 h). APIs relayed to integration
  (+ draw mountain passes, tutorial picks among attackableFrontier, ui formatter guards).

- **Integration mega-round DONE** (~15:30): a11y Tier A+B (dialogs.js/live.js, Regions panel, map + battle keyboard cursors,
  keyboard-only full game, shape-coded arrow, new faction colours Free Folk #a19c92 / Crimson #c63932 / Violet #6d1b99 with an
  enforced CIEDE2000 test, SFX slider + M, 0.5× via Slow battles), robustness 1-9 (flow.js revert, attackable card, epochs,
  saveSeq multi-tab banner, plausibleBattle, SW hexdominion-only + 5xx/timeout/portal, sanitisation, getContext), playtest
  fixes 1-14, Keepsakes hookup. 933/933; check --base=temp, a11ycheck 152, iconcheck, galleries pass. DESIGN palette updated.
  Sent: mountain-pass proof, FORCED MARCH truncation at 1280, full hints.mjs rerun → then final QA (RC2).

- 2026-10-01 ~16:50: the user switched engineers to **Opus 5.5 (medium)** / lead does hard tasks. The Sonnet integration engineer hit the
  usage limit mid final QA (rc2-* gallery done, FORCED MARCH fix likely done). The final QA (RC2) was handed to a fresh
  **opus55-engineer**: mountain-pass proof, hints.mjs ×7, full regression, playtest through D2, docs/img + README, go/no-go.

- **Final QA (RC2) DONE** (~19:00, opus55-engineer): tests 933/933; check.mjs all sections + `--base=temp` pass; hints.mjs 7/7 viewports
  ALL HINTS PLACED; a11ycheck, iconcheck, works-check, keepsakes-check pass; playtest desktop+phone × seeds 7, 23 through Found a Dynasty and a
  D2 win. Fixed: phone "BULWA…" ellipsis (`.is-tight` + no phone tracking; check.mjs now asserts no power name overflows), the gold tutorial arrow
  drawn over the player's own green drag arrow (hidden while dragging), the unreadable active send-size key badge, the W2 hint pointing at a
  region whose label is off screen (coach hides it), the pass road now starts at the War Camp, README images retaken with the new faction
  colours (`tools/docshots.mjs`), README claims (S key, sliders, tools), a works-check timing flake, playtest bot (pans back, scrolls,
  drags only from visible settlements, logs drags that pan). Region 10 of seed 7 is NOT a pass target in the current world; the pass proof uses
  region 21 (Wrenglen). Open for the lead: toasts over open dialogs (phone Realm ×), phone hint bubbles over enemy keeps, the phone touch tooltip
  over the "Capture" word, the phone Found a Dynasty button below the fold, the W1 zoom can lose the W2 region, short-lived battle hints (1.5 s).
- **RC2 polish round DONE** (~21:00, opus55-engineer, lead's decisions A-F): toasts queue while a dialog is open (council/Save-the-map feedback inline, polite;
  hintMonitor fails a toast over a dialog); battle hints avoid enemy keeps (monitor rule proven to fail without the fix: 83 frames at 390x844); touch drag hides the
  canvas word under the tooltip; Dynasty section first when Found a Dynasty is available; Works nbsp; compact council effect lines; rc2shots phone Tapestry at
  600; W2 frames home + target when its region is off screen. **The edge-drag bug was real, not the edge**: an ARMED power made every drag a pan (canStartDrag),
  and on the phone the hint's x sat on the enemy keep and ate the Rally target tap; fixed (a drag from your settlement stands the power down and sends) + check.
  Pass roads now follow the routes squads take, each ending at a settlement's land with an arrowhead. Full regression green (see the engineer's report).

- **Opus RC2 QA DONE** (~18:30): GO with conditions; all checks pass (933 tests, check desktop/phone/playtest/robust/keepsakes,
  --base=temp 393, hints ×7, a11y 152, icons 25, works 48, keepsakes 93); mountain pass verified on seed 7 region 21; fixed
  phone BULWA… truncation, double tutorial arrow, unreadable key badge, hint pointing at the corner; README/docs/img refreshed.
  Lead decisions → a final polish round (same Opus agent): toasts queue while dialogs are open + inline dialog feedback, hints
  avoid settlements, touch hides the canvas outcome word, Dynasty first in phone Realm, small copy fixes, W2 reframes the camera,
  investigate the edge-drag pan bug, mountain-pass track matches the squad route.

- **RC2 polish DONE** (~19:30): the edge-drag stall was REAL — an armed power made every drag pan (Rally stuck armed because
  the hint × sat on the keep and ate the target tap); fixed (a drag from own site cancels the power and sends) + check. Toasts
  queue while dialogs are open + inline council/save status; hints avoid enemy keeps (monitor proven to catch it); touch
  hides the canvas word under the tooltip; Dynasty first in phone Realm; W2 camera framing; strip roads follow squad
  routes with arrowheads. 933/933, check desktop 183 / phone 180 / --base=temp 405, a11y 152, icons 25, hints ×7, galleries
  pass. **Committed 912572b and pushed `redesign` (2026-10-01).** Then, on the user's explicit request, `main` was
  fast-forwarded to a48e1d7 and **DEPLOYED** (Actions run 36956047792: verify + browser + /temp/ checks + deploy all green);
  https://ka1e27.github.io/temp/ serves v2 (sw cache hexdominion-v2-5), v1 at classic.html. Future merges to main still need
  explicit approval each time.

## PREVIOUS STATE (2026-09-30 ~10:15): release candidate, feature-complete
- All features are in the game: the core redesign, plus music, battle crowns, rival leader
  voices, scout/sabotage, the living map + prosperity, bold green/red drag arrow, the stuck
  hint, and the council "Best value" tag. World-gen fixes (no stray islets, thin beaches, lush
  starts) and the final balance calibration (waits-first pacing, dynasties ~1.3-1.4× longer) are
  in.
- Verified: `npm test` 646/646; `node tools/check.mjs` and `node tools/check.mjs --base=temp` pass
  (Pages subpath, SW scope, offline reload, manifest, classic.html); the shots tour has 0 page
  errors; four real-input playtests from the tutorial into dynasty 2. Final gallery:
  `screenshots/game/rc-*.png`.
- All engineers are finished. **Committed locally** as `6bbcdc4` on `redesign` (2026-09-30, user approved;
  one-off identity Claude <noreply@anthropic.com>, matching repo history; nothing pushed).
  **Open decision for the user:** publishing = merging to `main`, which deploys
  to ka1e27.github.io/temp. NEVER do either without explicit approval. `.github/workflows/pages.yml`
  has a local edit adding `check.mjs --base=temp`. `.claude/agents/sonnet55-engineer.md` is
  untracked; keep it out of game commits unless the user wants it.
- Known small leftovers: the Muster effect text wraps awkwardly in the council; capital battles
  are ~2 min human (a multi-phase keep is in BACKLOG); Unbroken 85 % (easy by design);
  BACKLOG tier 3 (throne powers, edicts, automation, keepsakes) remains unscheduled.
- The session log below is chronological; the newest entries are at the bottom of "Session 2".

## Documents (read in this order)
1. `docs/DESIGN.md` — the game (what/why). 2. `docs/ARCHITECTURE.md` — contracts.
3. `docs/PLAYFEEL.md` — choreography, tutorial, perf. 4. `docs/INTEGRATION-NOTES.md` —
what each module actually exports + gotchas.

## Done (all tests green: 317/317 on 2026-09-29)
| module | owner files | state |
|---|---|---|
| core + world gen | `game/core/*`, `game/world/*`, `tools/worldcli.mjs` | round 2 done: warped coastlines, lakes, organic biomes, ridged mountain ranges, rivers, balanced perks. ~100 ms/world. |
| battle sim + AI | `game/battle/*`, `tools/balance.mjs` | done; deterministic, 0.002 ms/step. Difficulty label vs. win rate mismatch → balance pass (below). |
| art | `game/render/{palette,tiles*,sprites*,clouds}.js`, `tools/gallery/art*` | 3 rounds; seamless splatted water, dramatic mountains, forests, settlements, banners, clouds. |
| fx + audio | `game/render/fx*.js`, `game/audio/*`, `tools/gallery/fx*` | 2 rounds; punchy capture/fireball, telegraph, flood kinds; 18 synth cues. |
| camera + input | `game/render/camera.js`, `game/input/*`, `tools/gallery/input*` | done; real-event checks pass. |
| meta + UI kit | `game/meta/*`, `game/ui/*`, `game/styles/*`, `tools/gallery/ui*` | 2 rounds; labelled region card, power buttons, phone layouts. |
| hosting | `index.html` (new shell), `sw.js` (network-first, v2 cache), `classic.html`, `.github/workflows/pages.yml` (npm test + `tools/check.mjs`) | done; workflow needs `tools/check.mjs` to exist. |

## In progress when this was written
- **Integration** (`game/main.js`, `game/app/*`, `game/scenes/*`,
  `game/render/{renderer,terrainCache,territory,sites,units,labels,cloudLayer,overlays}.js`,
  `tools/shots.mjs`, `tools/check.mjs`): renderer + app glue partly written; main.js and
  scenes not yet. Brief: Phase A (living world, title, meta hookup, saves, dev hooks, shots)
  then Phase B (battle scene, victory choreography, tutorial, check.mjs).
- **Balance** (`tools/campaign.mjs`, `tools/balance.mjs`, `game/battle/{ai,bot,difficulty}.js`,
  `game/config/{battle,meta}.js`, difficulty heuristic in `game/meta/progression.js`, upgrade
  numbers → `UPGRADE_TUNING` in config): virtual-player campaign simulator; pacing targets
  first conquest ≤ 2 min, 5 regions 12–20 min, 10 regions 35–60 min, 20 regions 2–3.5 h, all
  4–7 h, longest wait ≤ 40 min, win rate 70–90 %; labels Easy ≥ 85 % / Fair 60–85 % /
  Hard 35–60 % / Deadly < 35 %; smarter enemy AI.

## Resuming in a new session (first steps)
1. Verify the engineer model: spawn a one-line check agent with
   `subagent_type: sonnet55-engineer` and confirm it reports `claude-sonnet-5-5` (see
   "Team model" below). Check `ListAgents` for a still-busy older lead session first.
2. `npm test`, `git status`, and `node -e "import('./game/main.js')"`-style import checks —
   the Sonnet 5 integration/balance engineers were killed mid-task by the restart, so a file
   may be half-written.
3. Re-brief fresh Sonnet 5.5 engineers from `docs/briefs/integration.md` and
   `docs/briefs/balance.md` (both say to review the partial work first). They can run in
   parallel: integration owns main/app/scenes/renderer glue; balance owns config, ai/bot/
   difficulty, campaign/balance tools.
4. Lead review checklist once the game runs: real-world terrain at overview (hill density,
   biome colours under territory tint), chunk seams, water, cloud look, labels, frontier
   pulse, region card numbers vs. real difficulty, battle readability at 1440×900 and
   390×844, phone battle HUD (power buttons currently wrap to two rows — prefer one row),
   victory choreography timing, tutorial flow, frame time.

## Next (lead's plan)
1. Finish integration; play it myself; critique screenshots/feel; polish rounds.
2. Land balance targets; re-check labels in the real UI.
3. New icons + `og.png` rendered from the real game; README for v2.
4. Final QA: `npm test`, `node tools/check.mjs` (desktop + phone), GitHub Pages subpath
   check, then ask the user before merging to `main` (which deploys).

## Handover notes (from the original lead session, after stopping its Sonnet 5 engineers)
- **Stopped mid-task at ~12:10 on 2026-09-29 (both via TaskStop):**
  - Integration engineer: last action was replacing `drawArenaTerritory` with a corrected
    version built on a shared `displayOwnerOfWorldTile` helper (battle-arena territory
    drawing) — that edit may or may not have landed. Files it changed after this STATUS was
    first written: `game/main.js`, `game/scenes/world.js`, `game/scenes/battle.js`,
    `index.html` (small edit). All game JS parses (`node --check` clean) but nothing has been
    run in a browser since.
  - Balance engineer: last action was about to re-run the 5-seed campaign after a tuning
    change, so the latest edits to `game/config/battle.js`, `game/config/meta.js` and
    `tools/campaign.mjs` are UNVALIDATED — re-run `node tools/campaign.mjs --seeds=1,2,3,4,5`
    and `npm test` before trusting them.
- **Not yet in INTEGRATION-NOTES (landed in round 2 of UI / FX):**
  - UI: `battleHud.update()` `powers[i]` also takes `name`, `cooldownSec` (remaining seconds)
    and `armed` (target-picking pulse); `hud.update()` takes `pulse` (big gold flash; also
    auto on ≥ 5 % jumps); new `lock` icon; `ui/format.js` `shortNumber` delegates to
    `core/format.js` `formatNum`; UI gallery has `?bare=1&mode=<kit|composition|battle|title>`
    for chrome-free shots.
  - FX: new kinds `telegraph` (auto-spawned with every `fireball` unless
    `opts.telegraph: false`), `fireBloom`, `flood`; `fireball` takes `radius`,
    `telegraphColor`; `burst` takes `flashSize`, `ringGrowth`, `sparkleCount`; `sparks` takes
    `dustCount`, `dustColor`; `floatText` `size` is a true multiplier. Deterministic FX QA:
    stub `requestAnimationFrame`, spawn into a fresh fx instance, `update(0.05)` N times,
    draw once, screenshot.
  - World round 2 added `game/world/{connectivity,rivers,lakes,perks}.js`. Inland lakes are
    `terrain: 'shallows'`, `land: false`, inside the landmass. Only rival sectors are
    guaranteed contiguous (Free Folk may not be).
  - Art: hills colour deliberately overridden to `#7e9450` (DESIGN's swatch was lighter than
    grass); `drawHexTint` blends with 'overlay'.
- **Tooling:** `tools/pageshot.mjs` screenshots any served page (defaults CHROME_PATH to the
  local Chrome; in Git Bash never start the path with "/"). Node 24's test summary lines start
  with "ℹ" (`ℹ tests 317`), not "#". The Browser-pane preview config `hex-dominion` lives in
  `C:\Users\kyleg\Projects\.claude\launch.json` (serves `temp/` on :8080); pane screenshots
  came back cropped at DPR 1.75, so prefer pageshot for full-resolution captures.
- **Git state:** local tag `v1-final` and branch `redesign` only; nothing committed or pushed.
  An early `git add -A` staged the first docs/config/package.json/CLAUDE.md/legacy renames;
  everything later is unstaged or untracked. `.claude/agents/sonnet55-engineer.md` inside the
  repo is untracked — keep it out of game commits unless the user wants it.
- **Lead's open critiques to verify in the running game:** listed in step 4 of "Resuming in a
  new session" above; also confirm the new world's silhouettes/biomes read well at overview
  under territory tint, and that battle lengths match DESIGN §4.7 after the balance pass.

## Session 2 (new lead session, 2026-09-29 ~12:15)
- Model verified: `subagent_type: sonnet55-engineer` → `claude-sonnet-5-5`. A plain
  `general-purpose` agent with no `model` param → `claude-opus-5-5` (the env-var route did
  NOT take effect). **Always spawn engineers as `sonnet55-engineer`.**
- The session-1 Sonnet 5 engineers had NOT died with the restart; they kept writing until the
  session-1 lead stopped them on request (~12:10). Before briefing, check for live peers
  (`ListAgents`) and recent writes (`find … -newermt`).
- Relaunched on Sonnet 5.5 at ~12:15: **integration** (Phase A only, then report screenshots
  for lead review before Phase B) and **balance** (first fix the 6 meta test failures from the
  unvalidated tuning, then the full brief). Test state at relaunch: 311/317.
- Both hit the account session limit (~12:30) and were resumed with context at 21:28.
- Integration Phase A delivered (327/327, 0 console errors, screenshots
  `screenshots/game/phaseA-*.png`, GPU frame time ≈ 1–2 ms CPU). Lead review → Phase B sent
  with a B.0 world-scene round: frontier as a gold inner band (not a fill), Civ-style azure
  border bands for owned land, framing home + frontier (phone too), label collisions, fog
  hides borders, source-level fixes (base.css, hud, coach, save.js, drawBanner) +
  INTEGRATION-NOTES update; plus enemy intent lines and threat chips (BACKLOG #1).
- Queued for a later world-gen brief (engineer gone): drop or decorate 1–2-hex beach islets
  near the playable coast; the start region should be mostly grass/forest, not beach (seed 7's
  Fenwall reads as blank sand on the first screen).
- `docs/BACKLOG.md` holds the lead's ranked improvement ideas.
- **Music** (BACKLOG #4) started at the user's request: a third Sonnet 5.5 engineer builds
  `game/audio/music*.js`, `game/config/music.js`, a gallery page, `tools/musicrender.mjs`
  (WAV renders to `screenshots/audio/`) and `docs/MUSIC.md` (the hookup spec for
  integration). New files only, plus an additive `getContext`/bus change in `sfx.js`. It does
  not hook into the game itself.
- **Crowns + leader voices** (BACKLOG #2, #3) promoted into DESIGN §4.8 and §3.6 at the
  user's request. A fourth Sonnet 5.5 engineer (features) builds pure `game/meta/{crowns,leaders}.js`,
  `game/config/{crowns,leaders}.js`, `ui/crownRow.js`, `ui/leaderBanner.js`, `render/crownPips.js`,
  a gallery, tests and `docs/briefs/crowns-leaders-hookup.md`; additive `meta/state.js` fields.
  Integration wires it in after Phase B. Balance was told to credit crowns in campaign.mjs and
  calibrate par (Swift ≈ 50 %) once the features engineer finishes; lead must send that go-ahead.
- **Living map + prosperity** (BACKLOG #5) promoted into DESIGN §7.7 and §5.6 (prosperity
  I/II/III at 30 min/2 h/8 h tenure, +5 % region income per level). A fifth Sonnet 5.5 engineer
  (living map) builds `game/meta/prosperity.js`, `game/world/caravanRoutes.js`,
  `game/render/{ambient,ambientSprites,prosperityDecor}.js`, `game/config/{prosperity,ambient}.js`,
  a gallery, tests and `docs/briefs/living-map-hookup.md`. New files only. Follow-ups the lead
  must route: integration (state/save fields, bake + draw hookup), balance (economy multiplier,
  tenure in campaign.mjs).
- **Scout + Sabotage** (BACKLOG #6) promoted into DESIGN §5.7 (Scout ≈ 30 s income, free on
  the tutorial region, reveals composition/personality/weak point; Sabotage only after Scout,
  −15 % starting garrisons ×2 max, cost tied to the Steel upgrade curve). Leader triggers
  `scouted`/`sabotaged` added to the features engineer. A sixth Sonnet 5.5 engineer (intel)
  builds `game/meta/intel.js`, `game/config/intel.js`, `ui/intelPanel.js`, `render/intelMarks.js`,
  a gallery, tests and `docs/briefs/intel-hookup.md`. New files only. Balance follow-up: apply
  `sabotageTroopMult` in `enemyBattleStats`, campaign policy, prove sabotage never dominates.
- **Features (crowns + leaders) DONE** (~22:45): modules, 232 original lines, gallery
  `screenshots/features/*`, hookup `docs/briefs/crowns-leaders-hookup.md` (now starts with a
  "Lead decisions" section: gapExempt keepLost/decapitation (applied), seedContacts, save.js
  patch, static first-victory caption, compact phone frontier card, pip size, HUD fixes).
  Suite 522/527: 4 meta.save round trips wait for integration's save.js patch; 1 flaky
  generateWorld timing under parallel load.
- **Integration Phase B DONE** (~23:00): battle scene, victory/defeat/retreat, tutorial 3-5,
  resume-on-load, intent lines + threat chips (`game/scenes/battleThreat.js`), arena polish,
  `tools/check.mjs` 88/88 at 1440x900 mouse + 390x844 touch. Screens `screenshots/game/phaseB-*`.
  Lead found: fresh realm offers Accept Surrender on the whole first ring (ratio 3.5 ≥ 3.0), so
  the tutorial battle never happens. New DESIGN §5.3 rule: no surrender before the first win.
  Sent to balance as URGENT with: tutorial battle ~60 s (was 2:24), rival AI opening grace.
  Integration now on **hookup round 1**: owns all of save.js (crowns, metFactions, intel,
  prosperity pass-through), wires crowns + leaders, phone power short labels, surrender copy.
- Queued (after living-map + intel engineers finish, since galleries use seed 7): world-gen
  brief (drop 1-2 hex islets; start region mostly non-beach).
- **Music DONE** (~23:10): `createMusic(sfx,{seed,volume})`, D dorian / G mixolydian / A aeolian
  (white-key only, to agree with the sfx), Karplus-Strong harp, pad, recorder, drums, strings,
  seeded; WAVs in `screenshots/audio/` (world RMS ≈ −36 dBFS, worst overlap peak −4.6 dBFS).
  **The user has the WAVs to listen to**; loudness and timbre are open until they react
  (knobs: `MUSIC.bus.outputScale`, `MUSIC.groups[*].gain`). Music hookup queued into
  integration round 1 (state.js settings music/musicVolume, settings UI, stinger timing).
- **Intel (scout + sabotage) DONE** (~23:20): `game/meta/{intel,intelState}.js`, panel, map marks,
  54 tests, gallery `screenshots/intel/*`, hookup `docs/briefs/intel-hookup.md` with a "Lead
  decisions" section (card merges for phone height, prices, weak point prefers towns within
  20 %, rename bar labels to power/strength). Lead lowered sabotage prices to steelMult [1,2] /
  incomeSeconds [60,150] (the first pricing made the finisher policy a trap). Integration told
  about a region-card rebuild bug that can swallow Attack clicks. Balance told that seeds 1 and
  4 stall (>24 h, 11 h to 20 regions) and to report per-seed spread.
- **Integration hookup round 1 DONE** (~23:45): 583/583 tests, check.mjs 118/118 (desktop +
  phone). save.js carries crowns/metFactions/intel/prosperity; crowns + leaders + music wired;
  region card rebuilt in place (the swallowed-click bug is fixed and tested); phone audio unlock
  bug fixed (touch counts only on touchend); a fresh realm offers Attack (balance guard landed).
  Screens `screenshots/game/hook1-*`. **Round 2 (intel hookup) started.** Balance told that every
  frontier reads Deadly right after the first win.
- **Living map DONE, then an art polish round** (~00:05): systems are good (caravans, baked smoke,
  boats, birds, prosperity 66 tests, ~0.4 ms/frame). Lead review: level III paving reads as grey
  pipes, level I invisible, base farm fields (6-triangle quilt in `drawFarmFields`) swamp the
  biomes. Polish sent: painterly warm paving, a ground/structures bake split (structures after the
  tint), level I = haystacks/orchards/hedges, restyled organic fields (living map owns
  `drawFarmFields` meanwhile), wispy smoke, rival smoke, return carts. Integration round 3 =
  living-map hookup after the polish.
- **Integration hookup round 2 (intel) DONE** (~00:30): check.mjs 152/152; scouted phone card
  49.7 %; the same click trap fixed inside intelPanel; bar labels read power/strength; zero stats
  muted; phone Realm scrolls. Screens `screenshots/game/hook2-*`. **Round 2.5 started:** the
  GitHub Pages /temp/ subpath + SW/offline check, and a first-15-minutes real-input playtest
  (desktop + phone).
- **Living-map polish DONE** (~00:50): organic farm plots replaced the triangle quilt (a
  `drawFarmFields` restyle with a 6th arg), warm paving, a ground/structures bake split, level I =
  haystacks/orchards/hedges/scarecrow, wispy smoke, rival smoke, return carts; 589/589; screens
  `screenshots/living/polish-*`. Final micro-touches sent (paving value, green orchards, windmill
  sails). Integration round 3 (living-map hookup) queued after round 2.5.
  Final touches DONE (~01:05): paving #c8b68f, green orchards, thicker outlined sails;
  `screenshots/living/final-*`. The living-map engineer is finished; tiles.js is back with integration.
- **Integration round 2.5 DONE** (~01:20): `check.mjs --base=temp` 206/206 (the Pages subpath,
  SW scope, 136 files cached, genuine offline reload, manifest, classic.html). Fixed: the SW
  cached nothing on the first visit; battle HUD rebuilt buttons every 66 ms so real presses on
  powers/Pause were lost (third instance of the trap; `pressAudit` in check.mjs now); hint 0
  timer ran on the title; welcome-back gold shown before Collect; clipped labels; tutorial send
  text. `tools/playtest.mjs` added. pages.yml gains `check.mjs --base=temp` (local, not pushed).
  Balance got the playtest findings (camp starts with 4 troops vs a hamlet of 6; Deadly Free
  Folk = stalemate; first-battle timing; welcome-back scale). Lead relaxed a music test
  precondition that depended on battle length. **Round 3 (living-map hookup) started.**
- Both engineers hit the account usage limit again (~01:40); resumed with context at 03:41.
  Suite at resume 587/591: 3 balance label tests + 1 integration realmFraming test, all mid-work.
  Balance was told to reach a green checkpoint and report partial results; its crowns /
  prosperity / sabotage follow-up comes as a fresh round after review.
- **Integration round 3 (living map) DONE** (~04:30): bake split, levels in the chunk signature,
  ambient layer (~0.2 ms), prosperity ticking in main.js, level-up celebrations, region-card
  prosperity line, welcome-back line; plus the four playtest fixes. check `--base=temp` 230/230;
  tests 592/593 (the 1 is balance's). Screens `screenshots/game/hook3-*`. **All six features
  are now in the game.** Round 4 started: icons/og.png from the live renderer, README v2,
  ARCHITECTURE §2 layout, the white region outline.
- **Round 4 DONE** (~05:10): og.png rendered from the live game (level-III realm + wordmark),
  icons/maskable/apple/favicon via `tools/launch-assets.mjs`, README v2 (images in `docs/img/`),
  ARCHITECTURE §2 layout rewritten and verified against the tree; the white outline was the hover
  state (shots now park the pointer). Tests 593/593; check root + --base=temp pass. Small
  icon-legibility fix sent (fill more; simplified favicon).
- **Balance checkpoint** (~05:30): 593/593; 20-region pacing in band on 12 seeds, no stalls, labels
  calibrated (the bot at 3 s cadence), tutorial median 61 s, grace in ai.js, the depth ladder
  (`enemyDepth`). Missed: whole continent 2h50 (target 4-7 h), longest wait >40 min on 4/12,
  capitals ~1m45. Lead decisions (DESIGN updated): depth-scaled enemy caps + Free Folk caps
  (engine-side), no power cap, no-army check relaxed, base offline cap 4 h, scout 20 s,
  **bounty = ~90 s of TOTAL realm income** (5 s region bounty had gutted Plunder/Harbour/crowns).
  Follow-up round sent: bounty, prosperity/sabotage/crowns hooks, par, Unbroken rate, residuals;
  final sweeps HELD until world-gen lands.
- **World-gen** started (living-map engineer re-tasked): remove <4-tile islets, beach as a thin
  fringe (≤35 %/region), start region ≥60 % non-beach; before/after seeds 1-8.
- Icon legibility fix DONE (~05:50): non-maskable icons fill ~85%, a `mini` mark for ≤32 px, SW cache
  hexdominion-v2-4; check --base=temp passes. Integration idle until balance/world-gen land (then:
  UI copy for the new bounty/crowns, re-verify the War Camp start in a fresh realm, final QA).
- **Balance structural work DONE, HOLDING** (~06:30): bounty = 90 s × realm income, offline cap 4 h,
  depth-scaled enemy caps (`capMult` via arena → sim `effectiveCap`), capital and Free Folk cap mults,
  prosperity in incomePerSec, sabotage in enemyBattleStats, clearRegionIntel in conquer, weak
  point prefers towns, scout 20 s, campaign crowns + intel policies. 603/604 (1 world-gen test
  mid-work). Provisional (old worlds): whole continent 2h48, longest wait median 51 m; Swift 59 %,
  Unbroken 48 % (swarm 13 %); crown ≈ 0.9 upgrade early / 0.35 late; heavy intel not clearly
  slower. **When world-gen lands, send balance:** bountySeconds → ~120 (crown ≈ 1 upgrade early,
  ≥ 0.5 late), heavy intel ≥ +10 % slower to all regions, Unbroken vs swarm ≥ 35 % (garrison floor),
  then the final sweeps.
- **World-gen DONE** (~07:00): islets <4 tiles removed (37→0), beach ≤35 %/region (43→0 over),
  world beach 5→2 %, start regions ≥80 % non-beach and ≥51 % green (mean 78 %), rival sectors within 2
  on all seeds, 26-30 regions, ~50 ms. New `game/world/{beaches,start}.js`, `tools/{worldshots,worldstats}.mjs`,
  `world.coast.test.js`. 625/625. Screens `screenshots/worldgen/`. Marsh stays non-green (lead).
  **Balance released for the final sweeps** with bountySeconds ~120, heavy-intel ≥ +10 % slower,
  Unbroken floor, and all pacing targets.
- Integration small items DONE (~07:20): crown % via `game/app/crownCopy.js` + a guard test + check
  asserts; the War Camp start is ~30.5 on 4 seeds ("4 vs 6" was a border keep/village); the tutorial
  arrow now targets a comfortable capture (`tutorialArrowTarget`). Lead: step-3 hint teaches the
  drag preview ("The arrow tells you if you'll take it"); perk copy from config. Then stand by
  for the final QA round after balance.
- Integration follow-ups DONE (~07:55): step-3 hint teaches the preview; the drag arrow is now
  green (capture) / red (not enough) with real-input checks; perk + dynasty-star copy derived
  from source (guard tests); a check flake fixed. 630/630, both checks pass. PLAYFEEL/DESIGN
  wording updated by the lead. Integration standing by for the final QA round.
- **Balance final calibration** (~08:50, new worlds, 630/630): a 4-7 h continent conflicts with waits
  ≤ 40 min (walls, not steps). Shipped waits-first: whole continent ~1h25, 11/12 seeds ≤ 40 min
  (worst 55), win 80 %, tutorial median 61 s, Swift 52 %, Unbroken 53 % (swarm 32 %), bountySeconds 51
  (crown ≈ 0.6-0.85 upgrade), heavy intel +19-24 %. Lead decisions (DESIGN §4.8, §5.4): **accept
  waits-first; length via dynasties** (D1 1.25-2.5 h, D2 ~1.5-2× D1, D3 ~2-2.5× D1, waits ≤ 40 min
  each); Unbroken counts only sites held at battle start; intel prices 3×/6×, 180/450 s; capitals
  ~2 min human accepted (multi-phase keep → backlog); offline 4 h kept pending the dynasty data.
  Balance on a short last round (dynasties, the Unbroken rule, intel prices). Then integration
  runs the final QA round.
- **Balance dynasty round** (~09:40, 632/632): `runDynasties` in campaign.mjs; D1 1.38 h, D2 1.92 h
  (1.39×), D3 1.95 h (1.41×), waits pass in every dynasty; stars had to fall to ~1/10 of DESIGN or
  later dynasties got faster; Unbroken → sites held at battle start (`tracker.held`), now 85 %;
  intel shipped at 4.5×/9×, 270/675 s (3×/6× failed both checks). Lead: accept ~1.4× dynasties;
  stars simplified to +3 % income / +3 % bounty (atk/def 0); **offline base cap 2 h** (the length
  lever for real idle players); DESIGN §5.2/§5.4 updated. Balance: last tiny config round.
- **Integration final QA round (release candidate) started**: copy fixes (Unbroken text from
  CROWN_TEXT, star/offline text derived), full playtest incl. the dynasty flow, regression,
  docs/img + README refresh, `rc-*` gallery.
- **Balance DONE** (~10:05): stars +3 % income/bounty (atk/def 0, starBase 3), enemyMultPerDynasty 1.38,
  regionsPerDynasty 1 → D1 1.38 h / D2 1.77 h (1.29×) / D3 1.96 h (1.42×), waits pass (D2 worst 36 m);
  offline cap 2 h; Treasury 120 × 1.7. A check-in player (`--checkinHours`) showed the offline cap is
  NOT the length lever (active play after returning sets pace; only ~10 % offline efficiency would
  stretch a dynasty to a day). Lead: keep 100 % offline; DESIGN corrected. Config final.
  Integration told to pass crown texts as data (a UI purity test is red because crownRow imports config).
- Integration hit the usage limit mid final-QA (~10:30); resumed at 08:41 (next day). Suite 635/635.
- **Release candidate DONE** (~09:30): 635/635, check root + --base=temp pass, shots tour 0 page errors;
  4 real-input playtests (desktop/phone × seeds 7, 23) from tutorial through Found a Dynasty and a D2
  battle; fixed: Treasury text said 8 h, welcome-back showed the capped time, toast pile-up, banner
  under toast; `rc-*` gallery; README/docs/img refreshed. Lead review: the drag arrow is too faint. Final
  polish round sent: a bold green/red arrow, a stalemate coach hint, a council "Best value" tag, no
  "larger continent" promise, "a minute or two" copy, intent lines only for threats.
- **Waiting on the user:** permission for a local checkpoint commit on `redesign` (nothing committed yet).
- World-gen brief waits for the balance engineer to finish its main round, so its campaign
  measurements aren't invalidated mid-run.

## Team model
Since 2026-10-01 the user wants delegated engineers on **Opus 5.5 at medium effort**, and the lead does
harder or judgment-heavy tasks directly. Use `subagent_type: opus55-engineer` (defined in
`C:UserskylegProjects.claudeagents` and this repo's `.claude/agents/`; loads only at session start).
In a session started before that file existed, use a general-purpose agent with `model: "opus"`.
Sonnet 5.5 (`sonnet55-engineer`) is no longer preferred.
- **Phase 12 DONE** (integration, uncommitted on 9a98333): archipelago rendering (turquoise shallows with shoals, piers, dotted lanes),
  longboats and wading, Sea Kings #3eefd8 / #11786c / #effffb (closest CVD pair 17.5 against the 15 bar), the Tide telegraph and flood with merged
  pops, the Admiral (bicorne) + Broadside, the Shipwreck toast, hint S1, a Codex group "The sea"; perf within budget (archipelago
  pan 17.7/21.2 ms, Tide fight 18.2/25.3 ms). Snapshot scratchpad/p12snap (93 files on 9a98333) PASSED the full gate (npm 1217, full check.mjs, --base=temp). **Committed b2d3faa and pushed to redesign +
  main** at the user's "deploy Phase 12" (2026-10-06); the main tree was reset onto it with the Phase 13 WIP kept. **LIVE** (Pages run passed first time).
- **2026-10-06 PHASE 13 "The Crown of Ages" STARTED** (docs/PLAN-PHASE13.md): a final continent from D7 (all rival kinds + the
  Usurper), the 3-phase Throne of Ages boss, an ending (cinematic, the Chronicle of your reign, credits, a title Crown), Ascension 1-10.
  Sim/meta + integration engineers.
- **Sim/meta Phase 13 DONE** (npm 1230): world/crown.js (30-34 regions, 2 classic + Ashen + a Sea Kings island coast + the Usurper
  at the centre), FACTIONS[7] usurper, throneArena.js/throne.js (3 phases; the keep warded until 3 borrows), the ending (result.crowned,
  generals.crowned, endingRecord), Ascension 1-10 folded into edictMods. 87 existing worlds byte-identical (tools/_p13digest.mjs). Throne:
  12/14 won, median 8.3 min, 2 timeouts; Crown continent 1.56x a D7. The Throne card reads a little harder than it plays (86 % won at
  Fair; accepted for a finale). Watch: two seeds have very long late-game continents (pre-existing in D7).
- **Integration Phase 13 DONE** (uncommitted on b2d3faa): the ceremony final choice + Ascension picker, the Usurper #650824/#33020f/#f2c4cf
  (closest CVD 19.0), Throne visuals (battleThrone.js, throneFx.js), the ending (ui/ending.js, lazy: tour, Chronicle scroll, credits;
  skippable), title Crown, Ascension ladder, hints U1/U2, Codex group. The gate is green in 18 groups + --base=temp; perf frames noisy on a
  busy machine (the A/B against HEAD shows no regression). Lead fixes requested: plural "1 rival capitals", a garbled Usurper Chronicle
  line, the recap showing the archipelago line when the Crown is chosen. Also this session: tools/cdp.js now launches Chrome with
  --mute-audio (the user heard the game music from headless checks).
  Lead fixed the Chronicle article bug in pure code (chronicleText strips a leading "The " inside {rival} and after "the {faction}"), with a
  test over every template with the Usurper as rival. Integration: proper plurals on the scroll; radio marks on the final-choice cards.
- **Phase 13 READY TO DEPLOY:** snapshot scratchpad/p13snap (83 files on b2d3faa) passed the full gate (npm 1231, full check.mjs,
  --base=temp). Perf A/B against live b2d3faa, back to back under the same load: Phase 13 equal or faster on every frame row.
- **2026-10-06 PHASE 14 STARTED** (docs/PLAN-PHASE14.md): 14A late-game pacing (a human policy for D1-D7 + the Crown; D2-D7 medians <= 2 h,
  no wait > 60 min, Crown <= 2.5 h, Ascension A1 <= A0 + 15 %) and 14B options (colour-vision presets with CIEDE2000 >= 25 per
  preset + pattern overlay, text size, high contrast, Effects slider, rebindable keys, hold-to-confirm, audio sliders + mute when hidden).
- **Phase 14A DONE** (uncommitted, npm 1244): the late walls were mostly the bot (battle/bot.js: supply-line actions blocked its attack plan;
  supply squads counted toward its 14-squad limit; it also drives Quick Conquest), plus patience scaling 7x by D7 (PATIENCE_MAX_SEC 600),
  the Throne card (factor 0.35 -> 0.25) and Holy Ground garrisons starting far above cap (FEATURES.holy.startCap 2). Human: D5 2.02 -> 1.50 h,
  D7 2.14 -> 1.61 h (worst wait 662 -> 24 min), Crown 4.03 -> 1.78 h; A1 +1-4 % over A0. D1 human pace unchanged. Later: a label
  calibration pass (late Hard fights play easier than they read; Holy Ground Easy reads optimistic).
- **Phase 14B DONE** (uncommitted): device-local options (app/options.js, key hexdominion.options.v1): colour-vision presets
  (config/palettes.js; deutan/protan 27.5, tritan 28.0 min CIEDE2000; Default unchanged at 24.1 normal) + territory patterns, text size
  100/112.5/125 %, high contrast, an Effects slider, a rebindable keymap with swap-on-conflict, hold-to-confirm (opt-in), Voices volume +
  voiceSfx murmur, mute when hidden. --only=options; gate green in groups; perf within budget. Snapshot scratchpad/p14snap (117 files on
  b2d3faa: Phases 13 + 14) PASSED the full gate (npm 1244, full check.mjs, --base=temp) and perf (title 2.4 s, map 4.0 s, meta 0.50 ms,
  save 6.5 KB, no row over budget). **Committed 4974809 and pushed to redesign + main** at the user's "deploy
  Phase 13 and 14" (2026-10-07). **LIVE** (Pages run passed first time). Later: audit Large text on the Realm/Generals/ceremony panels.
- **2026-10-07 PHASE 15 STARTED** (docs/PLAN-PHASE15.md): 15A label calibration (tools/labelAudit.mjs across dynasties, Ascension,
  personalities, twists and types; fix the card, not the fights; a fast guard in npm test) and 15B robustness (every check section at
  --cpu=4/6, real UX bugs fixed; Large/Larger text audit of every panel at 360/390 px; a generic "nothing moves under the pointer"
  guard in hintMonitor).
- **Phase 15A DONE (follow-ups running)** (npm 1252): calibrateRatio() in progression.js (factor x raw^exponent per dynasty, Crown,
  Ascension, personality, twist, type, tier; a Holy Ground ceiling 1.25); surrender still reads the raw ratio; challenges keep the raw
  card. tools/labelAudit.mjs (probe fights, 49-59k per run): off-target cells 117 -> 0 of 157. The pacing drift stays within targets
  (D1 first hour 27.5 battles, 97 %, 2.1 min idle; no wait > 60). Follow-ups: the Penhold fight bug (War Camp crushed at every ratio),
  Boons at the end of D1 and the Quick Conquest share after calibration. Lead renamed the tests to balance.audit.test.js +
  balance.auditTable.test.js.
  Follow-ups done (npm 1253): Penhold was a strip that was too long (a village behind the keep's land; softBeforeKeep opened strips <= 3
  tiles) -> BATTLE.corridorMaxTilesLastResort 6 (1.7 % of arenas), test battle.penhold.test.js. Boons at the end of D1: bot 11 / human
  15.5 (in band). The Quick Conquest-eligible share rose (human 41 -> 53 %), but real use is 0 (the node is never bought). Still 0/157 off.
  Later: 7 deep Holy Ground/Blizzard groups never won at raw >= 1.5 (few probes; tools/_p15walls.mjs).
- **Phase 15B DONE** (uncommitted): two real bugs fixed: (1) toasts moved under a press when a banner or new toast arrived (Decline slid
  84-124 px; toasts.js pressHeld + a held leader line), (2) the battle tray threw on a broken saved battle. textAuditChecks (--only=textaudit,
  506 checks, Large/Larger at 360/390 px; council/goals/options CSS fixes), a layout-shift guard injected into every check section,
  settledCentre aiming. The gate is green at normal speed, --cpu=4 for all 19 sections, --cpu=6 for phone. Lead fixes: adaptive music
  lookahead (music.js; at most 0.5 s; manual ticks unchanged) and a Page.navigate timeout of 45 s in tools/cdp.js. Snapshot
  scratchpad/p15snap: npm 1253, --base=temp ok; the full check.mjs hit its own 32-min overall timeout (now 60 min: the suite takes ~32 min,
  CI ~30) and then had one racy phase13 phone check (the HUD line read during a Plague borrow; it now waits for the Usurper line), which
  passed 2/2. **Committed d388c0b and pushed to redesign + main** at the user's "deploy Phase 15" (2026-10-08).
- **Phase 15 deploy BLOCKED by CI** (good catch by the new guard): phase13 phone, results-card Continue moved 9.4 px under a press (the
  0.85 -> 1 scale pop). Fix (uncommitted): entrance animations of pressable panels fade only. results-card fades and the punch moves to
  the non-pressable banner; modal-pop, ceremony-rise and vendetta-in are fade-only; the reduce-motion list is updated. Verifying the
  full gate + phase13 at --cpu=4 on the tree; the site is still at 4974809.
- **2026-10-08 fixes after the user report** (on d388c0b): the War Council layout (long effect values wrap as text with the arrow
  attached, never under the Buy button; the Best value pointer on two lines; Buy Max on one line and wrapping on 360 px); buttons that
  moved under a tap (the results card, every dialog, the ceremony, the Vendetta toast and the Welcome-back card now fade instead of
  scale/slide; the ending scroll has a fixed height so Continue stays put; the HUD gold/income use tabular digits). Full gate green
  (npm 1253, check.mjs 32 min, --base=temp). The user's "powers don't work in Dynasty II" is not reproduced on a fresh realm: waiting
  for their save code or a description.
- **651e72a pushed, CI failed the same check** (results Continue 9.4 px on phase13 phone). Real cause found with a per-frame probe: the
  crown row's "+25%" tag was `display: none` until each crown landed (~440 ms after the card shows), so the centred card grew and Continue
  dropped 8.6 px. The tag's line is now held from the start (`.crown-bonus.is-pending { visibility: hidden }`): 0 px over 4 s.
- **The powers report, most likely Iron Will** ("powers don't work, my General does, they all show locked" = the Challenge's exact rule).
  Fixes: the War Council's Powers tab says "Iron Will is on..." and sells no power (the Buy button is a lock reading "Iron Will"; onBuy
  refuses too); a refused power says "Iron Will, your founding Challenge: no powers until your next founding. Your General's ability still
  works." for 4.5 s; refusals (`toast.now`) no longer wait 3 s behind a leader's banner on a phone. A phase5 check covers the council.
- **Phase 15 LIVE at 5f60a7c** (2026-10-08; CI green: verify, browser, deploy).
- **Phase 16 (Clear menus, clear rules) built** at the user's "continue working" (docs/PLAN-PHASE16.md):
  - the War Council shows only what changes ("+0% → +3% troop growth", effectDiff + unit test); desktop panel 480 px; one-line price buttons
  - an "Iron Will · no powers this dynasty" / "Holy Ground · no powers here" caption across a fully locked power bar
  - defeat tips never advise a power you can't use
  - a green ▲ on frontier chips a purchase made easier, with a toast
  - Verified by probes and screenshots; options, textaudit and phase5 green, npm 1255. Gate (snapshot p16snap): npm 1255; full check.mjs green except one stale check (the Treasury line read the old "2 h offline cap" text: it now reads
    the effect line's label + the shown number) -> desktop + phone rerun green, --base=temp green. The gate also caught a real bug: base.css
    `:where(#ui *) { pointer-events: auto }` made the power-bar caption's words swallow taps (textaudit "covered"); `.power-rule *` lets them
    through now. Ready to deploy; waits for "deploy Phase 16".
- **Phase 16 LIVE at 9b9fa88** (2026-10-09, at the user's "deploy Phase 16"; CI green: verify, browser, deploy).
- **Repo renamed to ka1e27/hex-dominion** (2026-10-12, the user's call): the game is at https://ka1e27.github.io/hex-dominion/ (the old /temp/ link 404s;
  saves survive, same origin). Living references updated (og tags, README, CLAUDE.md, ARCHITECTURE/DESIGN, pages.yml `--base=hex-dominion`,
  serve/perf tools); history logs keep `--base=temp`. The rename triggered a legacy Pages build from an old branch (Pages' source was still
  "deploy from branch") that put the old game live: re-ran the deploy for 9b9fa88 and, at the user's OK, switched Pages to GitHub Actions only.
- **2026-10-29 PHASE 17 (Honest numbers, a defeat that explains itself) built** at the user's "make the game better" (docs/PLAN-PHASE17.md).
  A first-session playtest's results card read "3 killed · 0 lost" after grinding a 98-troop keep down: the counts
  missed every assault trade and every arrow, power and Tide. battle/casualties.js now counts each troop where it dies
  (bookkeeping only; an A/B of nine bot battles gave byte-identical state). The player's losses per site (stats.fellAt) let
  the defeat AND retreat cards name the settlement that broke the attack, with advice for its kind and a red pulse on it.
  "Trading badly" now needs lost > 2 × killed. npm 1265.
  Gate: npm 1265 (the frontlines think-timing test flakes only while a browser runs alongside; 3/3 alone), checkpure ok,
  full check.mjs 2533 ok with 2 FAIL: the modulepreload block (the two new modules; regenerated) and one phase5
  layout-shift of 2.3 px on Quick Conquest (2/2 green rerun alone). Pushed on branch claude/phase17-honest-casualties,
  NOT main: waits for "deploy Phase 17". Pre-existing, not fixed: tools/playtest.mjs's dynasty segment dies behind the
  relic-claim veil after conquerRegions(999) (same on HEAD f0a3a3b).
- **2026-11-26 PHASE 17, second round** at the user's "make game better, make no mistakes" (docs/PLAN-PHASE17.md, still on branch
  claude/phase17-honest-casualties, NOT main):
  - `killed` now counts only what the player killed (casualty's `by`). Factions storming Free Folk sites had inflated it in
    39 of 330 bot battles, by up to 39. The new test fails on the old rule. A/B against main, byte-identical state apart from stats:
    330 full bot battles on four worlds, plus 432 on special worlds (the Tide, Dragons, the Throne, Ashen, Sea Kings,
    Usurper).
  - 17C: the green ▲ now follows a Work built or upgraded, a General's skill and a mercenary hire, as well as the council.
    A Work's own toast carries the news: "Barracks built in Lowshire · ▲ Corworth is easier now". New check section
    `--only=marks` (16C had none). It finds its stage by search, so a retune moves the stage, not the check.
  - The victory card keeps "killed" beside "lost" (all 8 combinations of the optional stats, 390 and 1440 px).
  - Three plural slips (the keyboard cursor, the streak chip's screen-reader line, the Chronicle's Best Daily).
  - Tools: playtest.mjs taps the Relic claims away and reaches the founding and a Dynasty II battle again. firstHourBot
    never attacked on a phone (its desktop card margin went below zero at 390 px). A phone first-hour run (15 min,
    6 battles) now meets every target: 0.9 interruptions a minute after minute 5, busiest minute 5, no repeated hint.
  - Lead for the next balance pass, not changed: in that run a Fair fight (Fjordstone, ratio 1.25) lasted 330 s. For about
    four minutes only the keep was left. The bot's every-40-s all-in fed it, and it won in the end (Victory and Unbroken; far past Swift's 1:54).
  Gate: npm 1266, checkpure ok, modulepreload up to date, full check.mjs ALL CHECKS PASSED (2594 ok, new `marks` section
  included, 0 console errors). Pushed to claude/phase17-honest-casualties; main untouched: waits for "deploy Phase 17".
- **2026-11-26 PHASE 17, third round** at the user's "keep working, make no mistakes" (PLAN-PHASE17 17C, 17E; branch only):
  - A Boon picked in its draft now marks the regions it made easier (▲), once the draft and any Duo reveal close.
    `--only=marks` covers it with a real press on the HUD's Boon chip.
  - That check found a stale toast: "A Boon awaits: tap the Boon chip" came back out of the dialog's toast queue after the
    pick. Opening the draft now withdraws it.
  - The audits outside the gate:
    - hints.mjs: ALL HINTS PLACED at all seven viewports.
    - iconcheck.mjs: all icons centred, every touch target at least 44 px.
    - a11ycheck.mjs: one real miss, Settings' Text size buttons at 36 px on a phone; now 44 px, all a11y checks pass.
  - Measured, not changed: near-line Fair fights in Dynasty I run long for the bot (median 141 s) and the first-timer
    policy (189 s). Most of that time comes before the keep stands alone, so this is not a keep wall. Table in PLAN-PHASE17
    17E.
- **2026-12-01 PHASE 17, fourth round** (PLAN-PHASE17 17F; branch only). The round-3 gate was re-run after a container rebuild
  (its log was lost and the old command's exit code was the last grep's, not check.mjs's): check.mjs exit 0, ALL CHECKS PASSED,
  2616 ok.
  - Most defeats the card could not explain were counterattacks: on the bot's unnamed cards, 75 % of the losses were the
    player's own garrisons.
  - `stats.lostHome` and a new line on the defeat and retreat cards: "N of the M troops you lost fell defending your own
    settlements. Leave troops behind when you send...". It only shows when the player sent troops.
  - The forts' line now needs the forts to have cost 25 % of the losses: before, 25 of 30 bot fort cards blamed forts that had
    cost under 10 %.
  - A specific line now on 163 of 185 bot defeats (was 64) and 234 of 276 first-timer defeats (was 204).
  - npm 1269, A/B byte-identical over 330 + 432 battles, a real browser at 1440 and 390 px.
  Gate (on 38b3041): npm 1269, checkpure ok, modulepreload up to date, full check.mjs exit 0, ALL CHECKS PASSED (2616 ok).
  Still on claude/phase17-honest-casualties; main untouched: waits for "deploy Phase 17".
- **2026-12-01 PHASE 17, fifth round** at the user's "work more" (PLAN-PHASE17 17G; branch only):
  - `npm run shots` failed on main too, at the welcome-back step. The cause was a real bug: the title's Challenges button
    appeared only once the lazy challenge kit loaded (2.5 s or more after boot), moving Continue 28-32 px under a returning
    player's press. `challengeMode.unlocked()` now reads the save at once (new small boot module meta/challengeUnlock.js,
    re-exported by challengesState.js; +1 boot module rather than +6).
  - A new check.mjs assertion fails on main and passes on the branch; `npm run shots` completes again (48 shots).
  - The Codex's War Council page now explains the ▲.
  - The same fault in Settings: opened before the kit, it was rebuilt when the kit arrived, and rows moved 52-312 px. It no
    longer rebuilds while open. A new check.mjs assertion fails on main and passes on the branch, desktop and phone.
  - A no-input probe of the other screens found only the designed slide of the phone region card.
  - Also run: the deployed-shape gate (`--base=/hex-dominion/`, offline reload) passes; mobile.mjs is clean; perf frames are
    equal to main within noise on this CPU-only machine; tools/offline.mjs is a stale v1 tool (left as it is).
  Gate (on bdbb4df): npm 1269, checkpure ok, modulepreload up to date (288), full check.mjs exit 0, ALL CHECKS PASSED (2638 ok),
  `--base=/hex-dominion/` exit 0, ALL CHECKS PASSED (offline reload included). Still on claude/phase17-honest-casualties; main
  untouched: waits for "deploy Phase 17".
- **2026-12-02 PHASE 17, sixth round** at the user's "work more" (PLAN-PHASE17 17H; branch only):
  - A wider no-input probe found nothing new: the Boon cards' deal and the desktop region card's slide are designed.
  - An "Unbroken lost" timer cue was built and reverted: no room in the battle pill on a 360 px phone at Larger text.
  - The Codex's Challenges pages share meta/challengeUnlock.js (22 states, no disagreement); dead `easyAt` removed.
  - Playtests on desktop and phone: no console errors. Their only "friction" is the council hanging from the HUD (designed).
  Gate (on 0da1aff): npm 1269, checkpure ok, modulepreload up to date (288), full check.mjs exit 0, ALL CHECKS PASSED (2638 ok),
  `--base=/hex-dominion/` exit 0, ALL CHECKS PASSED. Still on claude/phase17-honest-casualties; main untouched.
- **2026-12-03 PHASE 17, seventh round** at the user's "work more harder and make no mistakes" (PLAN-PHASE17 17I; branch only):
  - Four independent audits (the live map, the save and the offline economy, progression, the challenge modes) and a browser
    probe of rare flows. Every claim was reproduced before anything changed; 24 fixed and one explained on its card. Each fix
    has a regression test that fails with the fix undone (mutation-checked; the files restored and compared byte for byte).
  - The worst: New Realm or an Import from the title, over a save, stopped all saving (a reload brought the old realm back).
    Any tab switch, however short, settled the raids on the march as repelled and called a Vendetta back. A battle won before
    a reload sat in the tray at 0:00 holding a slot. The Welcome-back card was lost when Continue resumed a battle (or shown
    much later, the counter below zero). Challenge gold kept coming while the clock stood still (Kingmaker scored the wait),
    and Play from the hub mid-run threw the run away uncounted.
  - Also: the region cards' income now matches what the HUD pays (Deeds, Edicts, the Royal Hoard); a Masons build-and-demolish
    loop no longer pays; a capital retaken writes no second throne line; Kingbreaker counts every toppled faction; The Last
    Age speeds the war bands; three Deeds' goals no longer read "Reach 1"; scenario and other-day Daily runs can be resumed;
    two tabs no longer overwrite the challenge record; stars light by which condition held.
  - Left as it is, with reasons in 17I: a Daily finished after midnight (the documented rule; the card now says why), the
    Challenges entry after a New Realm, up to 2 s of income paid twice on a tab return, replaceState's missing repair.
  Gate (on d556ae1): npm 1290, checkpure ok, modulepreload up to date (288), full check.mjs exit 0, ALL CHECKS PASSED
  (2719 ok; run twice: in the first the dev server hit its time limit at the marks section, and every later page failed to
  load), `--base=/hex-dominion/` exit 0, ALL CHECKS PASSED. Still on claude/phase17-honest-casualties; main untouched: waits
  for "deploy Phase 17".
- **2026-12-25 PHASE 17, eighth round** at the user's "work more harder and make no mistakes" (PLAN-PHASE17 17J; branch only):
  - Three independent reviews (the battle scene, the meta rules, the copy against the code). Every claim was reproduced before
    anything changed, and each fix has a regression test that fails with the fix undone (mutation-checked; the files restored
    and compared byte for byte).
  - A retreat is a lost battle, as the rules already had it. The card no longer says "No harm done.", and the confirmation
    names the General's wound and the streak (not under Rearguard, which keeps it). Retry applies the lost battle first: it
    dropped it, so a player who always retried kept the streak, an unwounded General and the Daily's "at most 1 lost". Retry
    keeps the run's own General, Pause then Map no longer freezes the realm, and a retreat confirmed under Pause goes at once.
  - Cards show what is paid: the Defended card under Iron Frontier (it showed half), the Duel's Renown (the Duellist deed,
    Peace of the Crowns), the Merchant's Renown under Peace (it gave 1 or 2 for 3), Trophies with Oathkeeper, the Legacy note
    under Ascension, the victory card's income (the perk, a retake's Prosperity), and a retake of a crowned region (it
    "awarded" crowns that are never credited).
  - Seven Codex pages corrected. The founding ceremony offers the same Edicts at every opening and after a reload (it was a
    free reroll); a Duel under Lone Banner gets the Militia Captain; the Bounty Board no longer draws contracts the dynasty
    cannot complete; Last Stand no longer holds from a defense's first second; a waiting Welcome-back card is folded into the
    one a tab return shows.
  - Left as it is, with reasons in 17J: squads at 0 troops march on without a battle Boon (removing them broke three balance
    guards: it waits for a balance pass), Training's XP reset (a design call), the realm parked during a challenge, the
    Merchant's Renown not logged as a deed.
  Gate (on 4fbf0d5): npm 1314, checkpure ok, modulepreload up to date (288), full check.mjs exit 0, ALL CHECKS PASSED
  (2842 ok, no console errors), `--base=/hex-dominion/` exit 0, ALL CHECKS PASSED (451 ok, offline reload included). Still on
  claude/phase17-honest-casualties; main untouched: waits for "deploy Phase 17".
- **2026-12-25 PHASE 17, ninth round** at the user's "work more" (PLAN-PHASE17 17K to 17AK; branch only):
  - A deploy never strands a returning player: one late or failed file left "Charting the continent…" on screen for ever
    (reproduced with the live version cached and this branch deployed). One cache per deploy, a boot guard, late modules asked
    for again (17K). A realm the live version saved opens whole: 427 of 427 saves of 11 realms, and the 233 battles they were saved
    in the middle of end as they would have.
  - The map's panels, on a phone and a desktop (17L); the scout report is the battle's own field, and the cards give the late
    rivals' numbers of this realm (17M).
  - A press acts only on what was there when it began (17L, DESIGN 7.5b). On the live version 36 of 393 double clicks pressed
    something the player never chose (a Boon for the whole dynasty behind "Continue", 2,140 gold of Sabotage behind "Scout", an
    attack behind a tap on the map), 31 of 102 taps on a phone's map also pressed a button of the card they opened, and a tap
    still meant for the battle cut its victory scene to 0.1 s. Now none of them, on a busy phone neither. A panel somebody
    opens still answers at once, and no click that was meant goes nowhere. Keys follow the same rules: Enter pressed twice is
    two presses, a held key acts once, Escape closes one thing.
  - The forecast of a send and of an attack plays the battle on: 0 wrong in about 9,200 sends and 47,000 attacks (a send was
    foretold wrong in 3 to 26% of cases by Boon, an attack in 29%). No battle changed (17N).
  - Every Boon, Relic, ability, Edict, Work and fortification played against its own words (17O): Broadside on land, abilities
    with nothing to do, Dragonscale's last upgrade, Kingbreaker and Trophies in defenses, Martyr's Crown at the start of every
    defense, the Gravewarden against the Ashen, Charge on veterans, and every cut (Sabotage, Plague, a fallen capital,
    Kingslayer) on Holy Ground and on the card. The Sabotage button says what the chance would become.
  - The card's odds hold on worlds nobody tuned them on (17P). The live card was fitted to 12 worlds and off on others: Holy
    Ground could never read Easy, the Fallen's capitals were won 58% where it said 76%, and a Raid read too hard on the Free
    Folk and too easy on a rival. Fitted again on 72 worlds (108,026 simulated fights) and checked on 12 fresh ones: 4 of 154
    kinds of region off, where the card before had 22 of 155. Over 84 worlds: Easy won 95% (said 95), Fair 75 (74), Hard 48 (48),
    Deadly 15 (16). One card in four changes its word. A patient simulated player loses half the time to lost battles in a late
    dynasty, and waits at most 24 minutes for a conquest, not 41.
  - A phone held sideways can be played (17Q). With the browser's own bars it is 310 px high, and a battle had 80 of them to
    itself: now 193. The interface stands beside the map there; every card's buttons are on the screen (the victory card's
    Continue was below it, and nothing scrolled); words and buttons keep clear of a notch and the home bar; a phone that is
    turned keeps its subject in view. The first hint's region is on the screen on every world (it was off it on 35 to 40 of 100).
  - Found on the way, on every screen (17Q): the battle's buttons were hard to read over sand and snow; a challenge's Leave
    button went off an upright phone when the streak's flame and a Boon hung beside it, and an open region card covered it on a
    tablet; notices lay over the tabs, the battles' rows and the gold bar, and on a tablet an offer lay over the card's odds and its
    Scout button for 90 s; the region card lay over a third battle's row on short phones; and a press on a running battle's row was
    lost when the flame went out under it.
  - The answer to a press waits behind no news any more (17Q): on a phone with two notices up, or while a rival spoke, a refused
    power or a tapped flame was answered 3.5 to 3.8 s later. The M key does nothing behind an open dialog.
  - The top of a battle's screen (17R), on phones, tablets and desktops: on an upright phone a battle with a twist or a boss showed only half
    of its tug-of-war bar; "Paused" covered the twist's line; at 1280x720 half of the battles began with a settlement under the
    battle's line, and with three battles running 11 of 12 on a phone had some under the others' rows, where a tap switched battles.
    Now none. A raid that arrives during a battle no longer covers a settlement either, and a tablet shows the five powers in one row.
  - The narrowest phones, and words in every box (17S). Under 360 px the gold bar has two rows: Settings hung off the glass at 320 px, and could
    not be opened at 280 or at Larger text. Everything fits 320 and 280 px now. The stricter audit for it found as much on common phones:
    the War Council's tabs jumped by up to 260 px each time one was chosen, and its Buy Max by 52 px on tablets too; three of the
    Challenges' four tabs were pictures without a name, and the chosen one's word hung out of its tab; numbers lay over their labels and
    "Demolish Watchtower?" under its own Keep button at larger text; the send row took 60 px of a battle there; "Welcome back" slid
    sideways on phones up to 360 px, its note cut off.
  - Numbers that grow, dialogs that are rare, words that stand out (17T). From Dynasty II on the numbers pushed Settings off the gold bar on
    phones of 421 to 480 px and moved its buttons by up to 134 px; they have fixed places now. A battle's banners took 4 to 9 lines on an upright
    phone (now 1 to 3), and with Reduce Motion on nobody ever saw one. A late realm (every Boon, Relic and Deed, nine Generals, the longest
    numbers) and the dialogs that open rarely had buttons and words off a small phone. Words were measured against what is behind them, by the
    pixels: the names of a Duo and a Relic over the map, the powers' names and the prices on greyed buttons were hard to read. No words
    are smaller than 12 px on a phone any more, whichever way it is held. No notice lies over a Relic's claim or a Duo's reveal.
  - The game on an iPhone (17U). All checks so far had run in Chrome only; they run in Safari's engine now, too (`check.mjs --engine=webkit`, by
    hand). Sound that a phone takes away (a call, Siri, a locked screen) comes back with the next press; no box zooms the page, no finger
    marks the game's words, no panel pulled down reloads the page, and letters are not enlarged with the phone held sideways. Seven Deeds of
    fifteen had words out of their cards at Larger text. Safari deletes a page's stored data after a week of use without a visit: the game cannot
    change that, but Settings says so now beside the save code, and the way out it names (the code, imported in a copy on the Home Screen) is tested.
    "Play" in the list of challenges was left to the browser to paint and could hardly be read in Safari (1.5 to 1); a power's name could end in
    "FORCED MA..."; and on an iPhone 6s or 7, whose last Safari is a 15, a Siege's clock and buttons stood still. All three are gone.
  - What lies over the map lets a finger through (17V). The first lesson, "Drag to move the map", stopped every drag that began on its own words, and a click
    on a region under a hint was lost (both in the live version too); "Paused" and a battle's banners took the presses meant for the field on half of their
    ground, and so did the reason of a refused send. At Larger text on a small phone "Attack!" lay over the income and the bounty of the card. The tour of the
    hints runs at Larger text now, and at the sizes a phone's browser really leaves a page.
  - Two fresh readers of the whole round found no crash, no lost save and no wrong number, and four small faults (17W): a battle opened by a press was framed
    without its own row in the list of battles; a settlement that fell stayed selected, and a send drawn from it promised "Reinforce" for the enemy; the
    Admiral's Broadside took its troops on a land continent with nothing to see or hear; and a browser without `color-mix()` (an iPhone 6s or 7) had a rival's
    words on the bare map.
  - The old checks, run in Safari's engine, found clicks that bought nothing (17X, in the live version too): Safari drops a click when the text under the
    mouse was replaced since the press, even by the same words, and the War Council wrote every price again four times a second. Words on a control
    change in place now, everywhere, and the guard that watches every press of every check reports it if one does not.
  - Four faults of the notices (17Y, all in the live version), one found by the same checks and three beside it: the ✕ of a raid's notice brought it back
    within a second, as often as it was pressed; on a phone the envelope of a closed offer did nothing for up to 3.7 s while a rival spoke, and what an
    accepted offer brought was said 3.3 s late for the same reason; and with the phone held sideways an offer pushed a raid's "Go" below the screen
    after a rival had spoken.
  - Every control of 48 screens and every key of the game, pressed once (17Z; `tools/pressall.mjs`, new, by hand: it lists what does nothing, or is undone
    by itself a moment later). It names that ✕ on the live version, and nothing here. Found on the way, all in the live version: a dynasty that owned
    nearly every Boon was offered two and a leftover third card that could not be taken, and a reroll took 1 Renown for the same two; the keys of locked
    powers were silent; the `?` card left out the General's ability and the key for the speed, and on a phone it began with 19 rows of keys. Under Iron
    Will the game sent its players to a War Council that sells no powers until the next founding, and promised the Militia Captain's ability, who has none.
  - What a Quick Conquest costs and brings is said (17Z, live too): the card of a lost one read "Nothing else is lost" while the streak was over, the
    commander wounded and, with Fortune Favours, 15 % of the gold gone; Plunderers' gold came without a word.
  - What a player has met stays met (17Z, live too): a founding closed 15 to 21 known pages of the Codex again ("Not yet discovered"), and the `?` of a
    panel could open on such a page. A Boon the game kept back ("one new thing at a time") was lost without a word when the next win brought another: in
    every later dynasty, and for a quick player in the first. Later dynasties keep nothing back now, and an offer kept back in the first is dealt
    afterwards ("Another Boon awaits").
  - The hours away are always paid (17AA, live too). A background tab closed three hours after it was last looked at was saved as "seen" at that moment,
    and the next visit said "You were away for 1m 2s"; a laptop asleep with the game in front, a phone that says "hidden" only when it wakes, and a
    saved realm waiting behind the title lost their hours too. The game goes by when it last ran now, not by what the browser says.
  - The map stays drawn on older iPhones and iPads (17AB, live too). Up to iOS 16 all pictures (canvases) of a page together may hold 224 to 384 MB there; the
    game held 389 MB after two looks around the map and a battle on a phone, 370 after one look on a tablet, and from then on every frame ended with an error.
    Now at most 162 MB on a phone and 201 on a tablet, and a page that may hold only 60 plays on with a part missing for one frame. Measured in Safari's
    engine and Chrome with the limit put back by hand, not on a real iPhone.
  - The map comes back when the browser loses it (17AC, live too). When its graphics process is started again (a driver that fails, a laptop that wakes up, a
    phone app in the background) every picture the map keeps is blank for good, and the player saw an empty sea until the page was loaded again. The game
    notices now, by the browser's event or, in Safari, by a look every five seconds, and paints everything again before the next frame.
  - A save code takes the results of the challenges along (17AD, live too). Settings tells an iPhone's player to move to the Home Screen by it, and every
    scenario star, the days in a row and the banners stayed behind. An import takes away none that are there. Codes work both ways with the live version.
    On a phone the hint about a world event no longer stands half under the offer it points at when a long notice lies below it (live too).
  - Two fresh readers went through 17X to 17AD (17AE): six faults, none of which loses anything, three of them made by those chapters. On a phone an offer
    that was answered or closed while a rival spoke does not come back behind him, nor does "A Boon awaits" once the Boon is taken (live too). The
    Harvest's offer does come back after "The festival costs ... gold" (live too). On big desktop screens, looked at for the first time, everything
    holds together; the first victory's card no longer promises more crowns to whoever has just won all three (live too).
  - A challenge speaks for itself alone (17AF, all of it live too). "Regions" shows its dot when the first contracts come (it never did). Inside a Daily or a
    scenario no panel says "kept forever", offers a Bounty Board nobody counts for, a Treasury or a Prosperity hours off. Five of the six scenarios pay no
    gold: nothing in them speaks of gold or sells for it any more, and no coins fly. A loss that ends the challenge says so, before and after. A coin over
    a region says what that region really pays. A fresh reader went through it and found four more: a lost attack kept its Conquest Streak there against
    the question before it (it ends now), a hint meant for later dynasties showed, a Bandit Hold promised a bounty of nothing, a surrender "+0 gold".
  - A forecast holds no frame (17AG). The forecasts of 17N play the fight ahead, which took up to 44 ms of one frame at a processor four times slower, five
    times a second, while a finger rested on a settlement. They are played over several frames now, a tenth of each, and say the same: a new settlement is
    answered at once ("not enough"), how many troops are missing some frames later. An arrow that stops being true turns red as soon as that is known.
  - The game brings its own letters (17AH, live too). Its page asked Google for the two typefaces, and a browser shows nothing before such a stylesheet is
    there: with Google's server silent a first visit stayed black (nothing in 20 s; now a picture after 0.4 s, the title after 1.3). The game looks the same to
    the pixel, asks no other server for anything, and measures the names on the map again when its letters come late.
  - A map nobody touches rests (17AI). It was painted anew as often as the screen can (60 to 240 times a second) for as long as the game was open. After five
    seconds without a touch, a key or a moving mouse, the map and the title are drawn 30 to 41 times a second; anything wakes them before the next picture,
    and a battle never rests. On this machine that takes a third less processor time on a phone's screen and a quarter less on a desktop's.
  - The region a card is about stays in sight above it (17AJ, live too). On a phone held upright the card covers more than half of the map, and the region just
    tapped lay under it: a new player's first one in 10 of 10 new realms, later up to a fifth of them. The map makes room for it now, at the southern edge
    too, and again when the card grows, but not under a finger and not once the player has taken it elsewhere. A map that was held still stays where it
    is let go: it used to fly on by 80 to 180 px. The arrow keys' cursor keeps clear of an open card, too, and goes on from the region that was clicked.
  - A fresh reader went through the last four chapters (17AK). Two faults were as old as the live version: a card that opened while the map still flew (back from another
    battle) ended over its region, and beside a card at the side the map pulled regions at its eastern edge back towards it. Three were this round's own and never
    live: a resting map was shown empty while a window changed its size, "falls, 6 short" stood on for a moment where a settlement had fallen, and a click on the mists
    lost the arrow keys' place.
  - Small print on phones (17AK, live too). The title's sentence broke inside "Real-time" on every phone 375 to 393 px wide; its lines end where its sentences end now. At 360 px the
    longest region names lost their last letters in the Regions list, and in a Duel the line across the greyed powers lay over half of a number.
  - The audit names campaigns that got stuck (whole dynasties had been missing from it without a word) and reports pairs of
    traits; `tools/labelFit.mjs` fits the card in seconds.
  - Each fix has a regression test that fails on the code before, mutation-checked on copies of the tree.
  - A long session in fast forward (45 battles, every panel and card again and again, 11 worlds): page elements, listeners and
    memory stay level.
  - Left for the user: squads at 0 troops (needs a balance pass), Training's XP reset, the desktop region card's slide, and
    whether Sabotage should be worth more on deep regions (about +3 to 4 points a step there).
  Gate (2026-12-27, on a frozen copy of 184f94b): npm 1578, checkpure ok, modulepreload up to date (293), all 26 sections of check.mjs 7930 ok,
  `--base=/hex-dominion/` 500 ok, a11ycheck 152 ok, iconcheck 30 ok, works-check 48 ok, the hint tour on ten screens (three of them at Larger text too)
  277 ok: every hint placed. 53 parts in 46 minutes, none failed. The deploy's own checks take about an hour on GitHub (55 minutes when rehearsed on
  the same steps, and a few minutes of new parts since).
  Every section also ran once with the page's processor slowed twofold (`--cpu=2`), three side by side; `presses` alone, and threefold as well. That found two checks
  that judged by the machine's speed, and a real fault: the icon of a region's card that the browser had lost stayed away (17AC). All pass now.
  The gate ran with the fonts of a plain Ubuntu, as on GitHub's machine (→ ▲ ≤ ∞ are not in the game's letters); what measures words passed with wider ones as well.
  In Safari's engine (`--engine=webkit`) every section ran once more on the final code, in 36 parts. All passed but one check of the battle line, which read the zoom before the
  next picture was drawn (17AK). It is corrected and passes in both engines; no line of the game has changed since the gate. Not possible there: `presses` (it is about timing),
  the one screen with a notch, `deploy` and `update`. Nothing was tried on a real iPhone.
  Speed against the live version, measured in turn, twice each: the title after 3.32 s, before 3.19 to 3.38 (Fast 4G, a
  processor four times slower; 77 KB more to load), the map after 5.55 to 5.63 s, before 5.50 to 5.97. Meta tick, save size and frames as before, but for the Tide Fortress
  fight: 24 to 25 ms of script a picture, before 17 to 19. The warnings on settlements play the fight ahead since 17N, about 20 ms of every second. At the 5 to 7 pictures a
  second this machine draws there that is 4 ms each, at 60 a second 0.3. The rest is mist: the view keeps every settlement clear of the battle's line and so shows more map.
  Three scripted new players ran for 22 minutes of real time each (a desktop, two phones): no error, never stuck, 8 to 13 battles.
  For the next round: (1) a faster start. About 40 % of what a player downloads is comments; leaving them out on the way to the site would be a small deploy step,
  and "no build step" is a rule of the project, so that is the user's decision. (2) The odds after a defeat (BACKLOG): they hold over many regions, but one that has
  just beaten a player is won 19 % of the time at the next try if they fight the same way, and its card says the same "about 7 in 10" again.
  Deployed 2026-12-28 on the user's word (main 6340f55, Actions run 52191657022, live since 01:07 UTC): all 356 files of the live page are the commit's, and
  its desktop and phone sections passed on the real address (431 checks).

## Round ten (Phase 18), begun 2026-12-28: what the game did not say (docs/PLAN-PHASE18.md), branch claude/phase18-kept-realms
  - A realm that may be lost is spoken of in time (18A, live too). Safari and every browser of an iPhone delete a realm that nobody visits for a week, and only Settings
    said so. The map says it now, after a quarter of an hour of play and again after five hours without a new copy, with a button to the save code; a copy of the
    game on the Home Screen says how the realm comes along.
  - Battles that stood still, lost a squad or lost count (18B, live too). The Dragon slain by an assault with Turncoats or Ghost Legion owned (or together with its garrison) broke the tick: won, and no
    card came until the game was opened again. A squad could vanish at a hamlet that a rival was storming (very rare), and the last half troop of a squad worn down by arrows was not counted.
    A tick that fails no longer stops anything. New: tools/battleFuzz.mjs, thousands of random battles against rules that must always hold; 39 of them are a unit test.
  - A Deed that was earned but not told yet when the game was closed was never told (18C, live too). The save keeps it now.
  - A region that beat you says so (18D). Its card said "about 3 in 4" again after a defeat, and the same army loses there again: the next attack is won a third as often as the card says, after two
    defeats a fifth. The defeat card and the region's card say the odds of the same attack again, until the army has clearly grown. Measured in 117 worlds, 28 of them never seen by the rule.
  - The guide has a page on choosing a fight (18F): what Easy, Fair, Hard and Deadly promise, Scout, Sabotage and surrender. None of its 44 pages said it.
  - What a frame of a battle costs (18E): nothing had to change. Big battles are no slower than others, the measuring tool had counted painting as script; it says so now. A computer without a graphics
    card could be painted about twice as fast (BACKLOG).
  - A random player (18G): tools/randomPlayer.mjs taps all over the running game in an order nobody thought of, against rules that must always hold. It found that the War Council's answer to a purchase
    could not be read on a phone ("Boug...", live too).
  - No line across the shade round a battle, no bright strip at the screen's edge when the field shakes (18H, live too): most battles on a phone held sideways began with one.
  - No box of the browser's own under a finger, blue in Chrome, grey on an iPhone; every control dims while it is pressed (18I, live too). And the Boon cards show the pick: the chosen one lifts, the
    others fall away. It had been drawn so from the start and never been seen (live too).
  - The last 5 px of a war band's or a Vendetta's "Go" put the notice away on every touch screen (18J, live too).
  - "Build Works", "Fortify your border" and the Festival's hint lead on inside the card now, and an ignored one no longer keeps the first war band's, world event's and Vendetta's hints away (18K, live
    too). The checks had skipped the hints' waits, and with them the fault; one check runs at the player's pace now.
  - A hint nobody follows ends by itself (18L, live too). "Choose how much to send", ignored, stood over every battle from the second one on, and neither Rally nor supply lines, pause or Firestorm was
    ever taught; "Build Works" did the same to all the systems after it. Now each battle brings the next control, as the design had it, and a hint waits while nobody is there to read it.
  - The first war band is explained once (18M, live too): the same words came in the battle and again on the map.
  - **Bulwark can be cast by tap and click** (18N, live too since the beginning of October): a press on a settlement of one's own called the power off, and Bulwark has no other target. The same with a Rally
    to one's own settlement and a Firestorm over one that is stormed. A slow tap in a battle counts now, a Rally with nobody to call is not spent, and the arrow keys no longer throw an error while the
    Outrider's Raid waits for its target. A new section, `powers`, casts every power with taps, clicks and keys.
  - What the game tells you to do, done (18O, live too): every line of the Controls card, the guide's how-to's and the hints' words tried in the running game. After a card that the mouse had opened, Space opened
    it again instead of pausing; hints and notices named the old keys after a change of keys; a trackpad's pinch hardly zoomed; the guide said that a General's skill makes regions easier, which it never does,
    while healing, training and a Legacy, which do, were not marked with ▲. Two new sections, `controls` and `guide`: a line without a trial fails.
  - The whole text audit (18P): on the narrowest phones the notice of a war band lost its ✕ and half of its "Go" (live too); in about ten places a line began with the stray dot between two facts; a strip of the
    region card's gold button looked out under Settings.
  - The checks that play with real fingers now run in Safari's engine too (18Q). There a card closed with a finger gave the focus back to nobody (live too): VoiceOver was left at the top of the page.
  - Every section in Safari's engine (18R). On a desktop the first "Attack" slid 99 px down from under the mouse as the hint about it came (live too, in every browser): the hint stands under the card now, and the
    card does not move. The other failures there were the checks' own.
  - The last gate on the final code: 1624 unit tests, 54 of 56 browser parts at the first try; the other two looked too early on a busy machine, wait now, and pass. Not deployed: `main` is Phase 17.

## Round eleven (Phase 19), begun 2026-12-28: what could not be read (docs/PLAN-PHASE19.md), branch claude/phase19-next
- The user: "Keep working". Phase 18 waits for a word on its deploy; this round is on a branch of its own on top of it.
  - The numbers of the map can be read on a phone (19A, live too since the first version): in four battles of five they were under 11 px, half of them 8 px or less. None touches another, none is cut at the edge, and what is said beside
    them lies on none. A new section, `numbers`, reads the canvas itself.
  - Words over the field stand where they belong (19B): a war band's strength in its pill and off the garrisons' numbers, "Captured!" and a Boon's words whole at the edge. What storms a settlement has one number (19C).
  - A notice with a button does not move by itself (19D, live too): a rival's words, an offer or news that ran out moved "Accept", "Decline" and "Go" by 46 to 134 px just before the press.
  - A wall that opens stays open, and says so (19E, live too): the region that Unrest thins for a player with nothing to fight read Fair for 10 to 50 s at a time, a tenth to a third of the time, and nobody was told. It stays so until it is
    attacked, with a notice and a ▲ on the map. The pace of a campaign is the same.
  - A surrender is seen, and is a choice (19F, live too, as old as the game): the map says "Surrenders" of a region that would yield (it said "Easy"), and its card offers "Fight" beside "Accept Surrender", as DESIGN 4.8 always
    said it would; so far two of such a region's three crowns could never be won. One notice tells what a whole visit to the War Council made easier, not only its last purchase.
  - Every General's skill does something, and Generals hold while nobody is there (19G, live too): four picks of the trees changed nothing at all (the Champion's and the Oracle's fourth level among them); what they offer now was chosen
    by measurement. In an absence the free General nearest the region holds it (the Militia Captain held them all): of 8 hours away, 0.4-0.7 regions lost instead of 0.7-0.9. Notices and cards name who holds.
  - What a region gives can be seen before it is taken (19H): the perk's sign on its label and in the Regions list, a Codex page of all of them; the Scout report names the leader. DESIGN.md held against the code: some twenty numbers corrected.
  - What the mouse lies over answers (19I): a battle's settlements brighten under it, and the light on a region goes out when the mouse leaves the map (it stayed). A new section, `hover`.
  - The last checks, 2026-12-28 to 29: 1660 unit tests; every browser part of the gate passes, eight of them only on a second try. All eight looked too early on a busy machine; those traced to a check wait properly now. In Safari's
    engine `toplane`, `marks`, `numbers`, `battleline`, `variety` and `hover` pass. As fast as Phase 18, twice measured side by side (title 3.9-4.3 s against 4.3 s on a slowed-down phone connection; frames alike; 12 KB more to load).
    Not deployed: `main` is Phase 17.

## Round twelve (Phase 20), begun 2026-12-29: a realm worth looking back on (docs/PLAN-PHASE20.md), branch claude/phase20-next
- The user: "Deploy then keep working". Phases 18 and 19 went to `main` (1d1ba4d) at 05:25 UTC; this round is on a branch of its own on top of them.
  - The deploy's first attempt failed at 06:36 on one check of some 9000: it had looked at a phone held sideways in the very hundredths of a second in which a Deed's seal is stamped down over the ✕ beside it (20D). Nothing was published. The
    failed job was started again on the same commit at 06:42 and went through: Phases 18 and 19 are live since 07:56. All 354 files of the live address are those of 1d1ba4d; `desktop` and `phone` pass on it.
  - "Watch your conquest" (20A): the Realm panel and the founding screen play back on the map how the continent changed hands, in 8 to 30 s. Realms begun before it are not left out. A new section, `replay`.
  - DESIGN.md held against the game, paragraph by paragraph (20B). Where the text was right the game keeps it now, all live too: Reduce Motion in battles (a new section, `still`), a retreat counts as a lost battle, free scouting helps at
    Night, a raided region has its 15 minutes of rest from a Vendetta and over an absence too, a Raid always has three Shrines, Forced March's card says half seconds. Some thirty places of the text corrected.
  - The Chronicle tells of a region lost and won back (20C). The guide has a page on the Chronicle.
  - A second reading of the finished change (20D): an absence during the replay left the game locked behind a card nobody could see, and the ending of the Crown of Ages does the same in the live game; "won back" was dated before the
    loss. Both mended, each with a check that the old code fails.
  - Phases 18 and 19 read once more as a whole by two fresh readers: no hints after a Reset until the new realm was as old as the old one (live too), a lost Quick Conquest that did not calm its region, "▲" marks carried into another
    realm, and a merchant's offer that stood on in the next realm with dead buttons (live too). All mended (20D).
  - Done and checked at 08:45 UTC (PLAN-PHASE20, "What was measured besides"). The user's word came ("Push them keep working"); `main` went to 5dfefa1 at 08:43, all the deploy's checks passed at the first try,
    and Phase 20 is live since 10:02. All 360 files of the live address are those of 5dfefa1; `desktop`, `phone`, the replay on a phone and `robust` part 12 pass on it.

## Round thirteen (Phase 21), begun 2026-12-29: coming back, and being interrupted (docs/PLAN-PHASE21.md), branch claude/phase21-next
- The user: "Push them keep working". Phase 20 went to `main` (5dfefa1) at 08:43 UTC; this round is on a branch of its own on top of it.
  - The random player is interrupted now (21A): turned, locked, a Reset, an import, a founding, at any moment.
  - A returning player is told what the gold buys, and the War Council wears a dot until it is opened (21B).
  - "Save the map" opens the share sheet on an iPhone (21C; not seen on a real one).
  - Two fingers beside an open card, or on the replay, zoomed the whole page and it stayed so (21D; live too).
  - "Buy all" in the War Council when 50 upgrades or more are in reach, as after an absence (21E): the same gold makes the army two to four times as strong; "Buy Max" on one card hardly half again as strong, and by hand it is a hundred presses.
  - Read once more by a fresh reader (21F): a council left open while the phone was locked, the dot for ordinary income, a picture that could not be made, the replay's bar, and an iPhone's own zoom on small fields (live too; not seen on a real one).
  - Done and checked at 11:45 UTC (PLAN-PHASE21, "What was measured besides"): the whole gate, then what the last fixes touch, Safari's engine, speed against the live version.
  - Deployed on the user's word (`main` ffa4211, Actions run 52641125669, every check passed at the first attempt): Phase 21 is live since 2026-12-30 01:20 UTC. All 361 files of the live address are those of ffa4211;
    `desktop`, `phone`, `playtest`, the replay on a phone and `robust` part 12 pass on it.

## Round fourteen (Phase 22), begun 2026-12-30: two rules put right, and what could not end (docs/PLAN-PHASE22.md), branch claude/phase22-next
- The user: "yes, make both changes and keep working". On a branch of its own on top of Phase 21; the live game is not touched.
  - A squad with no troops leaves the field at once (22A), and Sabotage is worth its price on the deep regions too (22B): both measured on the same fights with and without.
  - Two war bands never count on the same General (22C); an announced band never vanishes without a word, it waits or turns back and says so (22F, live too: 92 of 409 in the measurement).
  - A region whose battle was still running could fall in an absence (22E, live too); a clock put back froze wounds and militia for a day (22G, live too).
  - Read once more by a fresh reader: four faults of this round's own, all mended before anything was deployed (a band that waits and an absence; a clock that is behind for a moment; a General who takes over again; a word).
  - Attacks that could not end are lost after 10 s, and the way out of a Siege without an attack opens again (22H, live too).
  - **A General finishes the attack you leave to them** (22J, live too): four in ten stood before the last keep for ever. Of the same 446 fights 74 % are won instead of 44 %.
  - The Welcome card waits for a Relic's and a Duo Boon's moment (22I); the victory card's figures stand on one line on a phone (22D).
  - Done and checked at 13:20 UTC (PLAN-PHASE22, "What was measured besides"): the whole gate, then what the last corrections touch, Safari's engine, twelve random games, speed against the live version. The gate found a word cut on a folded
    phone (this round's own), Safari's engine a name in the list of battles 0.6 px too wide (live too). Not deployed: `main` is Phase 21 (ffa4211).

## Round fifteen (Phase 23), begun 2026-12-30: the game teaches what wins, and battles start at once (docs/PLAN-PHASE23.md), branch claude/phase23-next
- The user: "Continue working for the next 10 hours" (after the Phase 22 report; no word on putting Phase 22 live). On a branch of its own on top of Phase 22; the live game is not touched.
  - What decides a fight was measured by taking one habit away at a time: several settlements at one target, and every power as soon as it is ready. The hints, the guide and the defeat card now teach both (23B). Rally stays as it is (23A).
  - Two fresh critics played (23C): one the first hour on a phone, one the middle and late game.
  - **Garrisons start full, never overfull** (23D): deep battles began with one to two minutes in which nothing could be done.
  - **The Free Folk strike back once a battle** (23F), so that something of the player's is in danger before the first rival.
  - **A power's wait stops at half; from there it grows stronger** (23G): late in a dynasty the powers were a drum roll.
  - What the newcomer stumbled over on the phone (23E): the map's home view keeps the odds in sight, one press beside a panel does what the button there says, offers wait for the map, an attack begun by mistake can be called off, "Region lost" says why.
  - **Something new in every dynasty** (23H): the first archipelago comes for certain with dynasty 3, the Crown of Ages is offered from dynasty 5 instead of 7.
  - **23I:** on a phone held sideways with Larger text a rival's words stood partly over a long notice; they wait for it now.
  - Measured, nothing changed: Muster wins next to nothing in an attack though the card and "Best value" count it high (docs/BACKLOG.md, "From balance").
  - The machine stood still from about 23:27 UTC to 06:24 UTC of these ten hours; the round was finished on 2026-12-31.
  - **Done and checked:** 1749 unit tests, the whole gate, Safari's engine, the random player and 2,380 random battles (PLAN-PHASE23, "What was measured besides").
  - Deployed on the user's word (`main` dc262d5, Actions run 52966429105, every check passed at the first attempt): Phases 22 and 23 are live since 2026-12-31 14:01 UTC.
    All 378 files of the live address (the game, the root pages and icons; without docs, tools, tests and v1) are those of dc262d5; `playtest`, `desktop`, `phone`, `goals`, `frontier` and `toplane` at 740x310 pass on it.

## Round sixteen (Phase 24), begun 2026-12-31: the numbers the game gives you are true (docs/PLAN-PHASE24.md), branch claude/phase24-next
- The user: "Keep working until I tell you to stop" (to the question whether "Best value" and the odds behind it should be corrected). On a branch of its own on top of Phase 23; the live game is not touched.
  - **The region card tells the truth** (24B): of the fights players chose it said 90 in a hundred and 85 were won; now 93 and 93. The Free Folk have a card of their own. "Best value" follows it.
  - **So does the card of a raid** (24D): the Militia Captain was said to hold 69 in a hundred and held 50.
  - **Every General is worth taking along** (24E): the Champion, the Outrider and the Admiral did next to nothing in an attack.
  - Muster says what it is good for: defense and militia (24A).
  - **A harder fight is worth it** (24F): Fair pays double, Hard three times, Deadly four times, and the card says so beside the chance, with the Boon such a win brings. Before, nothing told a player to fight anything but Easy regions.
  - **The end of a continent is told, and a lost fight ends** (24G): the map draws back and a card says the continent is yours and what founding gives; before, it ended in silence. A beaten player's last tower falls instead of standing for ever, a
    settlement the enemy cannot come to is explained, and three sentences that were not true are (the founding ceremony, the report after an absence, the "Found a Dynasty" hint that no longer came).
  - **Coming back to the game** (24H): a battle waits for its player instead of running on, an unfinished Daily is not thrown away by one press, the Welcome card leads to the War Council, the bar says how much of the continent is yours, the map
    opens where the next region can be had, and the Regions list begins with what can be attacked.
  - **Every front has its General** (24I): a rival's former leader knows that rival (+35% attack against them) and nobody is more than two levels behind the best, so the Marshal no longer leads four attacks in five in every dynasty. The garrisons of dynasty 2
    and later grew with it (x2.1 instead of x1.7): a dynasty takes as long as before. "Best value" was measured and is honest: nothing changed there.
  - **The big moments are fights, and contracts lead somewhere** (24J): capitals, Bandit Holds and the Dragon never surrender (the Dragon did in 9 of 12 realms), a capital's Boon is Rare or better, a contract that can no longer be done is replaced, the region
    that fulfils one wears a gold dot, and Sabotage is not sold where it changes nothing.
  - **The second reading** (24K): fifteen points, among them a fight paid at the Captain's odds though the best General fought it, a General's bonus that stayed behind in the battle, a story that could play over a battle, Sabotage sold while the battle ran.
  - **"It beat you. The same way again"** is measured again on the new Army Power (24L): 43 % of the card's chance after one defeat, not a third, and the line goes as soon as the army is clearly stronger.
  - **What failed to load once can be had later on an iPhone too** (24M): in Safari's engine it was gone until the next reload.
  - **Complete 2027-01-02, 11e4487, not deployed** (`main` is Phase 23, dc262d5). 1796 tests, the whole gate in Chrome, 13 sections in Safari's engine, 3000 random battles and 9 games of the random player: nothing fails (docs/PLAN-PHASE24.md,
    "Checked at the end").

## Round seventeen (Phase 25), begun 2027-01-02: what a short visit looks and feels like (docs/PLAN-PHASE25.md), branch claude/phase24-next
- The user: "Keep working". On top of Phase 24 (its last commit alone: 11e4487); the live game is not touched.
  - **The light of the day** (25A): the map is golden in the evening and moonlit at night, with every settlement lit, by the player's own clock. Battles are fought by day; a colour preset, High contrast or the switch in Settings keep it bright. How dark a night
    may be is set by how well the factions' colours are told apart.
  - The Effects slider in Settings has "Full" at its right end.
  - **Each first rival has a move of its own** (25C): the Legion's Charge, the Covenant's Eye, the Horde's Riders, each told before it comes and with an answer.
  - **The win, the edge, the news** (25B, from a critic who played on a phone): a won region is blue all over and is seen before the card covers it, settlements stand inside the screen when a battle opens, rewards have a line each, a region being
    fought for is left out of the map's news, a first Boon draft offers nothing about things not met, a purchase answers.
  - **A short visit is worth it** (25D, from a critic who played as one plays an idle game): after two surrenders the other regions wait to see a battle won, capitals, Holds and the Dragon gather against a great army, contracts pay like a conquest (13 % of
    the gold instead of 1 to 2), from the second dynasty on raids and events come twice as early, "Buy all" is there when the gold of an absence is, and the card of a won continent says what founding brings.
  - **The second reading** (25E): five points, the gravest that the Throne of Ages gathered too and the last battle of the game took half an hour; and the odds of a raid met in person are honest again.
  - **The odds know the rivals' moves** (25F): the card's numbers were fitted before the rivals had moves of their own; fitted anew to 184,000 fights, each General's worth measured in the same fights, a thinned Free Folk region counted right.

## Round eighteen (Phase 26), begun 2027-01-02: a continent that looks like one (docs/PLAN-PHASE26.md), branch claude/phase26
- The user: "Continue". On top of Phase 25; the live game is not touched. A critic had written that the north coast looked cut with a ruler: it was, in every world.
  - **New maps only** (a realm in play, the challenges and the Daily keep theirs): coasts that no edge of the grid cuts off (26A), rivers that come from high ground and reach the sea, a lake or another river (26B), snow as a country of its own in the far north
    instead of single white tiles (26H). Pace, raids, twists, perks and the cost of a march measured: as before.
  - **Every map:** rivers and roads run without a mark at each tile (26C), mountains form ranges with summits, ridges and foothills (26D), hills grow out of the ground and a road through a forest is seen from end to end (26E), fields lie beside road and wood,
    haystacks, hedges and orchards belong to them (26F), and trees look like trees (26G).
  - **What the new maps' gate found** (26I): in a Vendetta the rival leader now really marches (he stood in his camp in more than half of them, also in the live game); a hint names a region that can be seen; a phone's region card fits without scrolling in 33 cases of 52, not 12.
  - **Complete 2027-01-02, 3509f3a (code), not deployed** (`main` is Phase 23, dc262d5). Checks in docs/PLAN-PHASE26.md, "Checked at the end". Phases 24 and 25 are in it.

## Round nineteen (Phase 27), begun 2027-01-02: what two critics found (docs/PLAN-PHASE27.md), branch claude/phase27
- The user: "Keep working until I tell you to stop". On top of Phase 26; the live game is not touched.
  - Where the whole continent is on the screen the map shows only what can be attacked, with its odds (27A). Contracts change their kind (27B), "Stuck?" comes again (27C), the crowns line names what to do next (27D).
  - **Lead a smaller army** (27E): who comes back after hours and outmatches every region may make a Fair fight of one, paid as one. The card's odds hold for it (80 % won, 81 % said).
  - **Complete 2027-01-02, 7101bb6 (code), not deployed** (`main` is Phase 23, dc262d5). Checks in docs/PLAN-PHASE27.md. Phases 24, 25 and 26 are in it.

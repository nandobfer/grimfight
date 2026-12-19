# Performance monitoring (GRI-22)

The crowd scenario uses the selected [arena](arenas.md) and records its name and grid dimensions in `environment.arena`. On exit it reloads the experimental preparation when applicable. Soak requires leaving the arena test first. [Canvas measurements](evidence/gri-108/README.md).

How to diagnose stutters and slow-downs that build up over a session, comparing
equivalent sessions with the debug performance monitor and the automated soak script.

## 1. The monitor

Open the debug menu (`</>` icon) and turn on **performance monitor**. It is off by
default and is not persisted: reloading the page or restarting the scene turns it off.
While it is off it registers no listeners and collects nothing.

The floating panel (bottom-left) refreshes at a limited rate and shows:

| Group | Metric | Source | Kind |
| --- | --- | --- | --- |
| frame | fps, avg, p95, p99, max | Phaser loop `rawDelta` (real interval between frames, not the smoothed `delta` that hides spikes), fixed-size window, nearest-rank percentiles | measured |
| frame | loop fps | `game.loop.actualFps` (Phaser's smoothed rate) | measured |
| pacing | display (reference) | the monitor rate declared in the panel (`monitor Hz`), otherwise the highest confirmed cadence: median raw frame interval snapped to a common refresh rate (`RefreshRateEstimator`), never lowered while the page lives | measured (declared) / **estimated** (observed) |
| pacing | cadence | last confirmed delivered cadence (what the physics step follows) | **estimated** |
| pacing | budget | 1000 / reference display rate (drops use it, so half-rate delivery still counts) | **estimated** |
| pacing | dropped frames (share) | raw intervals above the drop ratio × budget, same window as the frame percentiles | measured |
| pacing | physics step | Arcade fixed steps per second applied by `PhysicsRateController` | measured |
| phases | logic + physics | game `prestep` → `poststep` (CPU) | measured |
| phases | physics | Arcade `world.update` + `world.postUpdate`, timed in their original loop slot | measured |
| phases | render cpu | game `prerender` → `postrender` (CPU time to submit the frame) | measured |
| phases | gpu | not exposed to page scripts | **n/a** |
| scene | creatures, player/enemy alive, projectiles, display/update list, bodies/colliders, tweens, lights, textures, bag items | scene state at sampling time | measured |
| scene | timers | Phaser Clock internal lists (no public API); `n/a` if the shape changes | measured / n/a |
| scene | pre/update/post listeners, EventBus listeners | listener counts | measured |
| memory | textures RGBA (est.) | width × height × 4 per texture source | **estimated** (`~`) |
| memory | heap used/total/limit | `performance.memory` (Chromium only, quantized) | measured / **n/a** |
| movement | neighbor queries, pairs examined, index rebuilds, allocations (avg / p95 per frame) | cumulative counters of the proximity index and the steering code, turned into per-frame deltas; allocations = objects created by the movement code (legacy vectors/arrays/closures, plus proximity index buckets created the first time a cell is touched) | measured |

`n/a` always means the browser or engine does not expose the value; hover a row to see the
reason or how it was measured. Nothing is guessed. The RGBA figure ignores mipmaps, driver
padding and compression, so treat it as a trend indicator, not the real GPU footprint.

"logic + physics" contains physics; "physics" is the Arcade part of it. Render CPU does
not include GPU execution: WebGL runs asynchronously.

The debug speed changes FPS and phase times. Record it (`state / speed` row) and compare
sessions at the same speed.

## 2. Baseline: idle and combat

1. Start from any run (the soak never writes it).
2. Place the composition to compare and keep it the same across sessions.
3. Pick a floor that is not a milestone (augment/anvil floors are suppressed during the
   soak, but staying away from them keeps manual baselines clean).
4. Turn on the monitor, wait in idle until `samples` fills, and note the idle readings.
5. Press Space and read the panel in the middle of the fight for the combat baseline.

## 3. Soak script (100 rounds)

In the panel, **soak test**: set `rounds` (default 100) and press **start** (idle only).
While it runs, the debug menu's run commands (reset game/round, speed, floor, gold,
characters, items) are locked and Space does not start rounds.

The script:
- **isolates the real save**: all run writes (`progress`, `characters`, `bench`, `store`)
  are suspended for the whole session and the run state lives only in memory. If the page
  is closed or reloaded mid-soak, the next session reads the untouched original save.
  Nothing is written back when it ends either (no snapshot restore), so progress another
  tab of the same origin saved meanwhile is kept. Run history is never written;
- keeps the floor fixed at the current one and the current composition. Before **every**
  round (the first included) it rebuilds the base floor after re-seeding Phaser's random
  generator, so each round fights the same encounter with the same enemy items. The
  player's random state is saved before the session and put back at the end;
- suppresses loot, augment/anvil prompts and enemy augments and refills lives before every
  round;
- per round: restarts the frame window on idle entry, waits and records an **idle
  checkpoint** (idle frames only), starts the round, records a **combat checkpoint**
  mid-window and, if the fight is still running at the end of the window, forces the
  planned result by killing the losing side through the normal death path (retried only
  for the same round). The **round end** snapshot is taken when the outcome is decided,
  before rewards or penalties change the floor, so both outcomes are observed on the base
  floor; its frame window covers the whole fight. The next round, or the end of the soak,
  only starts after that resolution has finished, so the session still suppresses
  milestone rewards when the last round is a victory right before a milestone floor;
- plans the outcome exercised less so far (alternating on ties). If fights keep ending on
  their own with the same result, the following rounds keep asking for the missing one;
- ends as `completed` only if both victories and defeats happened; otherwise `incomplete`
  with the missing outcome in `coverage.missing` and `reason`;
- cancels itself (`cancelled`, with `reason`) if a round leaves combat without a result
  (e.g. a manual reset), after a short grace period that tolerates the normal resolution
  delay;
- at the end (or on **cancel and reload save**) restarts the scene, which rehydrates the
  run from the current save (run writes stay suspended until then), pushes its
  floor/gold/lives to the HUD and turns the monitor off.

Then press **export report** (panel) or **last report** (debug menu) to download the JSON.
The report is only kept in memory until the page reloads.

### Reading the report

- `status` / `reason` / `coverage.missing`: whether the run is usable as evidence.
- `environment`: app version, renderer (WebGL/Canvas), device pixel ratio, user agent.
- `totals`: rounds, victories, defeats, forced results, rounds whose natural result
  differed from the plan (`unplanned`).
- `rounds[]`: planned/actual outcome and the three snapshots.
- `trends.idle|combat|roundEndVictory|roundEndDefeat`: per metric, the first and last value
  and whether it shows **persistent growth**: every value in the last window above every
  value in the first window. Windows tolerate oscillation (GC, transient FX). Round ends are
  split by outcome because victory and defeat end with different survivors.
- `persistentGrowth`: only the flagged metrics. They are listed even when the cause is a
  known defect; that is the point of the report.

Compare equivalent points only: idle with idle, combat with combat, round end with round
end of the same outcome, same composition, floor, speed and browser. Growth in listeners,
timers, tweens, display/update list, bodies or colliders between idle checkpoints is a
strong leak signal. Heap growth is noisy; confirm it with heap snapshots (below).

Known limits: forcing results with `die()` skips revive and lethal-damage effects; the
suppressed loot and milestone paths are not exercised by the soak.

## 4. CPU and GPU profiles (DevTools)

1. Chrome DevTools → **Performance**. Enable "Screenshots" and, if needed, CPU throttling
   to reproduce low-end devices.
2. Warm up first: play a few rounds (or run the soak for a while) so textures, shaders and
   JIT are ready.
3. Record ~10 s of idle and ~10 s of combat at equivalent points of two sessions.
4. Compare the **Main** track (scripting per frame, long tasks), the **GPU** track (GPU
   time, which the page cannot read) and **Frames** (dropped/partial frames).
5. Use "Bottom-Up" grouped by function to compare where the time goes between sessions.

## 5. Heap snapshots

1. DevTools → **Memory** → **Heap snapshot**.
2. After warm-up, click the trash icon (**Collect garbage**), then take snapshot 1.
3. Play/soak N rounds, return to idle, collect garbage again, take snapshot 2.
4. Select snapshot 2 and choose **Comparison** against snapshot 1. Sort by "# Delta" and
   "Size Delta"; look for growing Phaser objects (Sprite, Text, TimerEvent, Tween, Body,
   Collider, EventEmitter listeners) and detached DOM nodes.
5. Repeat 3–4 a second time: objects that grow every cycle are leaks; one-off growth is
   usually caches.

## 6. Frame pacing at 60 and 144 Hz (GRI-23)

The game has no frame limiter: rendering follows the display through requestAnimationFrame
(`src/game/systems/Performance/FramePacing.ts`). The Arcade physics step follows the measured
display rate, so bodies move on every rendered frame instead of on ~60 of 144. In preparation,
the board counter and the creature bars are only updated when something changes.

**What is automated (Vitest).** No `limit`/`setTimeout` in any game config; refresh estimation
(convergence at 60/144, outliers, warm-up after a reset, hysteresis); the controller applies the
rate only on change, resets on pause/resume/hidden/visible and removes its listeners; the real
Phaser `TimeStep` and Arcade `World.update` simulate the same time at 60 and 144 Hz, for 1× and
overtime speed, and a hidden tab or a menu pause neither advances the battle timer nor makes it
jump; the real Phaser `TweenManager` does not play back a pause or hidden tab (a channel tween
ends on schedule instead of completing on return); sustained delivery at every other refresh
still counts as dropped frames against the reference display rate; the board counter is
exercised through the real `Game.update`/`changeState`, `PlayerTeam`, store, bench and `Grid`; the counter text is not touched when nothing changed; bars do not move children when the
unit stands still; dropped frames use the threshold of the measured rate.

**Pending: measurement on the 144 Hz notebook (not done in this delivery).** Procedure:

1. Use the same build, browser and composition for before (app ≤ 1.14.x) and after. Record the
   browser and version, the monitor refresh rate, window size, device pixel ratio and
   `chrome://gpu` (which GPU WebGL uses: integrated or dedicated; `powerPreference` is
   `high-performance`).
2. Keep the tab visible and focused. Open the debug menu and turn on the performance monitor.
   Speed 1×. Type the monitor refresh rate in `monitor Hz` (144, or 60 in step 5; decimals such as
   143.98 are kept; an entry outside the range of real displays is rejected and not applied): without it the
   reference is the highest cadence the game reached, and a session that never reaches the
   display rate would hide its drops.
3. Idle: wait until `samples` fills, then record fps, avg, p95, p99, max, dropped frames (share),
   display, physics step, logic + physics and render cpu.
4. Combat: press Space and record the same rows in the middle of the fight.
5. Repeat 3-4 with the display set to 60 Hz (OS display settings).
6. Pause and return: press Esc for a few seconds during combat and resume; then switch to another
   tab for ~10 s and come back. The countdown must not jump, units must not teleport or speed up,
   and dragging a unit right after coming back must work.
7. Target: at 144 Hz, display 144, physics step 144, p95 close to the 6.94 ms budget and few
   dropped frames in both states. Compare logic + physics and render cpu before/after for the
   CPU per frame.

The acceptance numbers (average, P95, drops, CPU before/after) stay open until this table is
filled on real hardware; a machine without GPU does not replace it.

## 7. Evidence GRI-22

Recorded on 2026-12-15 with app 1.14.0 by driving the real UI (clicks, keyboard, panel
text, report download) with Playwright. Artifacts in [`docs/evidence/gri-22/`](evidence/gri-22/):
`evidence.json` (baselines, listener checks, save checks), `soak-report.json.gz` (the full
100-round report exported by the game) and the scripts that produced them
(`evidence.mjs`, `run-in-docker.sh`, run inside `mcr.microsoft.com/playwright:v1.65.1-noble`
against the Vite dev server).

**Environment.** Headless Chromium (HeadlessChrome 159, Linux, DPR 1, viewport 1280×900),
**Canvas renderer**: the machine has no GPU and WebGL through SwiftShader ran at ~2 FPS
(800 ms frames spent in software rasterization, not in game code), so WebGL was disabled
(`--disable-webgl`) and Phaser fell back to Canvas. Lights are not drawn in Canvas, so
render times are lower than in a WebGL browser. Repeat the run in a desktop browser with
WebGL for GPU-bound numbers.

**Baseline (same composition: one random starting hero, floor 1, speed 1×).**

| | idle | combat (mid-fight) |
| --- | --- | --- |
| fps / loop fps | 59.0 / 59.4 | 59.0 / 59.7 |
| frame avg / p95 / p99 / max | 16.94 / 16.80 / 33.30 / 33.40 ms | 16.96 / 16.80 / 33.30 / 66.80 ms |
| logic + physics (avg / p95) | 0.21 / 0.30 ms | 0.31 / 0.60 ms |
| physics (avg / p95) | 0.03 / 0.10 ms | 0.05 / 0.10 ms |
| render cpu (avg / p95) | 0.48 / 0.70 ms | 1.14 / 2.80 ms |
| gpu | n/a | n/a |
| creatures / alive player-enemy | 3 / 1-2 | 4 / 2-1 |
| display objects / update list | 113 / 20 | 129 / 23 |
| bodies / colliders / timers / tweens | 7 / 5 / 0 / 4 | 8 / 5 / 2 / 9 |
| listeners pre/update/post · EventBus | 3/9/1 · 51 | 3/9/1 · 56 |
| lights / textures | 4 / 428 | 4 / 442 |
| textures RGBA (estimated) | ~976.1 MB | ~976.1 MB |
| heap used / total (Chromium, approx.) | 102.9 / 151.3 MB | 97.7 / 161.1 MB |

**Open/close and restart hygiene.** The panel is hidden by default. Scene listener counts
(pre/update/post), EventBus listeners, timers and tweens in idle were identical at the
first enable (`3/9/1`, `51`, `0`, `4`), after 10 disable/enable cycles (`3/9/1`, `51`, `0`,
`4`) and after the scene restart that ends the soak (`3/9/1`, `51`, `0`, `4`). No console
logging from the monitor; the only console error in the session is an unrelated React
warning (`keepMounted` prop) from existing UI.

**100-round soak (speed 2×, base floor 2, default windows).** Status `completed`,
100 rounds, **50 victories / 50 defeats**, 99 forced, 0 against the plan, about 11.5 min of
wall time. The real save was not written during the soak (mid-soak `localStorage` equal to
the original), was identical after the soak, and a page reload in the middle of a second
soak left it untouched (no cleanup ran). The HUD showed the soak's gold (7) during the run
and the restored gold (4), floor (2) and lives (10) after the restart.

**Two tabs of the same origin** (`two-tabs.json`, script `two-tabs.mjs`, run with
`GF_SCRIPT=two-tabs.mjs`). Tab A starts a soak; tab B (shared `localStorage`) continues the
same run and plays a normal round, which saves. Then the soak in tab A ends, once by
completing and once with **cancel and reload save**:

| scenario | save at soak start | tab B saved | storage after the soak | tab A HUD after the soak | tab A after its next round |
| --- | --- | --- | --- | --- | --- |
| complete | floor 2, gold 4, lives 10 | floor 2, gold 5, lives 9 | floor 2, gold 5, lives 9 | floor 2, gold 5, lives 9 | floor 2, gold 6, lives 8 (saved) |
| cancel | floor 2, gold 6, lives 8 | floor 2, gold 7, lives 7 | floor 2, gold 7, lives 7 | floor 2, gold 7, lives 7 | floor 2, gold 8, lives 6 (saved) |

In both cases tab B's progress survives, tab A rehydrates from it, and tab A's writes work
again after the restart. The script writes `two-tabs.json` first and then exits non-zero,
naming the scenario and check, unless all four required checks (`storageKeepsTabBProgress`,
`hudShowsTabBProgress`, `tabAWritesAgain`, `tabAContinuesFromTabB`) are present and `true`
in both scenarios and every recorded check, including any additional one, is `true`; a
missing required check fails like a false one. `GF_VERIFY_ONLY=<two-tabs.json>`
re-checks a saved result without a browser, and `GF_SELF_TEST=1` proves the verifier rejects
a missing key, a false or non-boolean value, a false additional check next to four valid
required ones, empty checks and a missing scenario (both modes
run with plain `node`). The same flow is covered in Vitest by `SoakTwoTabs.test.ts`
(real `SoakRunner`, `GameSoakPort` and run writer over a shared storage).

Persistent growth flagged by the report:

| series | flagged | first → last |
| --- | --- | --- |
| idle | `displayObjects`, `renderCpuAverageMs` | 133 → 437 objects; 0.48 → 1.11 ms |
| combat | `displayObjects`, `renderCpuAverageMs`, `heapTotalBytes` | 147 → 448 objects; 0.72 → 1.26 ms |
| round end (victory) | `displayObjects`, `renderCpuAverageMs` | 147 → 442 objects |
| round end (defeat) | `displayObjects`, `renderCpuAverageMs`, `heapTotalBytes` | 153 → 446 objects |

**Known defect found:** the display list grows by exactly 3 objects per round (idle:
133, 167, 197, … 407, 437 every 10 rounds) while creatures, update list, bodies,
colliders, timers, tweens, lights and all listener counts stay flat. Something drawn per
round (not updated, no body) is never destroyed, and render CPU grows with it. Not fixed
here (out of scope); it needs its own task. Heap used was not flagged (noisy, oscillates
with GC); heap total growth needs confirmation with heap snapshots (section 5).

Automated coverage (Vitest): bounded frame window and percentiles from the raw frame
interval, unavailable metrics, trend detection, monitor listener cleanup across
enable/disable cycles, physics dispatcher forwarding, removal and lifecycle cleanup across
restarts, soak checkpoints and frame-window phases, outcome coverage (`incomplete`),
interruption, save isolation (no write-back, other-tab progress kept), last-round reward
suppression, cancel/dispose, seeded rebuilds, item `gameover` listeners released on sprite
destroy across rebuilds, and the UI wiring
contracts.

## 7. Crowd scenario (GRI-30)

Measures the movement and avoidance cost with many units. In the panel, **crowd test**:
pick `units` (10, 25, 50), `layout` (`dispersed`, `dense`, `corridor`, `edges`) and
`strategy` (`indexed` = the game, `legacy` = the algorithm before GRI-30, for a before/after
in the same build and browser), then **start crowd** (idle only, not during a soak).

The scenario suspends run writes like the soak, replaces both teams with the crowd in a fixed
disposition (same positions every time; `corridor` also adds a real wall band with a single
opening) and makes the units sturdy so the whole window is a fight. It measures a
**preparation** window (idle, crowd on the field), then starts the round, locks mana so spells
do not dominate, measures a fixed game-time **combat** window and restarts the scene from the
untouched save. Space and the `fight` button do nothing while it runs. **export report**
downloads the JSON: `config`, `environment`, `alive` (start/end), `endedEarly`, the
`preparation` and combat `snapshot`, `trajectory` (per team: units that arrived, in range with
no wall block in between; units that got into the corridor opening; retained units; plus
heading reversals and wall crossings, sampled every frame) and `movement` (queries, pairs,
rebuilds and allocations counted in the combat window).

The panel's **movement** group shows, per frame (avg / p95): neighbor queries, unit pairs
examined, proximity index rebuilds and objects created by the movement code (legacy vectors,
arrays and closures; proximity index buckets).
To compare: same layout, units, speed and browser; write down the display refresh rate (the
144 FPS target needs a 144 Hz display and WebGL).

Evidence recorded for GRI-30 (headless simulation and browser runs, all 24 combinations) is in
[`docs/evidence/gri-30/`](evidence/gri-30/README.md). The indexed avoidance examines 16–73% of
the legacy pairs in the headless simulation and about a quarter to a half of them in the game,
with a few dozen objects created over a whole run instead of millions. Units reach their
targets as before, with fewer heading reversals and no wall crossing. The agent machine has no
GPU nor display, so the 144 FPS target in preparation and combat still has to be measured on a
desktop browser with WebGL and a 144 Hz display.

## 8. Graphics presets (GRI-25)

The pause menu (Esc → **Qualidade gráfica**) switches between Econômico, Normal and Alto;
see `aicontext/game-graphics-quality.md` for what each preset controls. The monitor panel
shows the effective preset (`graphics preset`), the scene lights next to the FX/projectile
lights held by the preset budget (`lights / dynamic`), the display objects with a post
pipeline attached (`post FX objects`, i.e. glow passes) and the particle emitters with their
alive particles (`emitters / particles`). The soak report records the preset in
`environment.graphicsPreset`. Compare presets on the same scene, speed, browser and display.

### Evidence GRI-25

Historical measurements below include four fixed lights, removed in [GRI-172](evidence/gri-172/README.md). Current runs identify reference frames by the live boss and active beam. Compare total lights and budget use separately; combat effects can add lights even without scenery lights.

Recorded on 2026-12-15 by driving the real UI with Playwright (`docs/evidence/gri-25/evidence.mjs`,
run with `run-in-docker.sh` inside `mcr.microsoft.com/playwright:v1.65.1-noble` against the Vite
dev server). **Before** is `origin/main` at `937c138` (no presets), checked out in a separate
worktree. **After** is this branch after merging that same commit. Both are measured in the same
container image, browser and host, back to back, with the same instrument. Host load average was
about 1–12 during these runs. Results: `before-*.json` and `after-*.json` in `docs/evidence/gri-25/`.

**Scenario.** Every run seeds the same save before loading:
- boss floor 10, with the artifact prompt already claimed;
- Dranho with Arthas, Fandral, Yue and Vania, all at level 2;
- the four arena torches.

Each run records `boss: true` and `torches: 4`.

**Instrument (identical for both builds).** An init script exposes the running Phaser game. The
measurement listens to the game loop:
- frames the game actually draws (`postrender`), with page `requestAnimationFrame` counted in
  the same window;
- the interval between drawn frames and the render CPU of each frame (`prerender` → `postrender`);
- for every drawn frame, whether it is a **reference frame**: boss alive, the four torches on
  stage and Dranho's beam active (`channeling` with a live beam `Graphics`), plus the number of
  `Graphics` commands his channel renders.

Each window reports three separate sets in the JSONs (`frames.combat`, `frames.reference`,
`frames.overall`), and the tables below only use the first two for combat:
- **combat** (`combat`): frames drawn while the scene state is `fighting`. An interval enters this
  set only when both frames of the pair are combat frames, so the preparation after the fight never
  mixes in;
- **reference scene** (`reference`): combat frames with the boss alive, the four torches on stage
  and Dranho's beam active. Again, an interval enters only when both frames of the pair are
  reference frames, so no interval spans a frame without the beam;
- **whole window** (`overall`): every drawn frame of the window whatever the phase, kept in the
  JSON for completeness only (`notFightingFrames` says how many were not in combat).

The number of intervals is recorded as the sample size of each set.

Counts are read from the live scene: scene lights, budget lights, objects with a post pipeline
(glow passes), emitters/alive particles, tweens, scene `update` listeners and display list. The
idle window is taken before Space. The combat window only starts once the channel is confirmed
active (`channel.ok`).

**Environment and limits.**
- Headless Chromium 159 on Linux, DPR 1, viewport 1280×900, one canvas of 768×768 shown at
  900×900 CSS, speed 1×.
- No GPU: WebGL is SwiftShader (software) and the Canvas runs use `--disable-webgl`. Headless
  Chromium paces `requestAnimationFrame` at 60 Hz, so no run here can show 144 FPS.
- **The 144 FPS target (preparation and combat, every preset) on a 144 Hz display with a real GPU
  remains unverified and is an open item.** Run `evidence.mjs` (or the manual baseline of
  section 2) on that hardware with a 144 Hz display and record the same columns.

**WebGL (SwiftShader).** Windows of 40 s (idle and combat).

Reference scene (boss + four torches + beam active, consecutive pairs only):

| | before | Alto | Normal | Econômico |
| --- | --- | --- | --- | --- |
| intervals (samples) | 37 | 30 | 39 | 134 |
| frame interval avg / p95 | 1077 / 1278 ms | 339 / 399 ms | 367 / 519 ms | 49 / 81 ms |
| render CPU avg | 1.78 ms | 3.30 ms | 2.74 ms | 0.70 ms |
| Dranho channel `Graphics` commands per frame | 1291 | 1291 | 583 | 81 |

Combat (frames in `fighting` only, consecutive combat pairs, with and without the beam):

| | before | Alto | Normal | Econômico |
| --- | --- | --- | --- | --- |
| intervals (samples) | 37 | 108 | 117 | 513 |
| fps from the intervals | 0.93 | 2.69 | 2.90 | 18.79 |
| frame interval avg / p95 / p99 | 1077 / 1278 / 1297 ms | 371 / 515 / 606 ms | 345 / 467 / 519 ms | 53 / 88 / 110 ms |
| beam active, share of combat frames | 1.00 | 0.28 | 0.34 | 0.26 |
| frames of the window outside combat | 0 | 0 | 0 | 266 |

The Econômico fight ended inside the 40 s window (266 frames of preparation afterwards); those
frames are excluded from both tables above. The beam share drops after the change because the game
now advances many more frames per second, so the fight (and the channel on the first target)
progresses further inside the same window. That is why the reference scene is reported separately.

Idle (before Space) and scene counts:

| | before | Alto | Normal | Econômico |
| --- | --- | --- | --- | --- |
| drawn fps, idle | 0.93 | 4.56 | 5.58 | 20.08 |
| frame interval avg / p95, idle | 1078 / 1229 ms | 219 / 316 ms | 179 / 218 ms | 50 / 95 ms |
| post FX objects (glow passes), idle / combat | 8 / 8 | 1 / 2 | 1 / 2 | 0 / 0 |
| scene lights (budget), idle / combat | 6 / 6 | 6 (2) / 6 (2) | 6 (2) / 6 (2) | 4 (0) / 4 (0) |
| tweens, idle | 7 | 7 | 2 | 0 |
| scene `update` listeners | 11 | 7 | 7 | 5 |

The 8 permanent glow passes of the base build are each character's hover glow at strength 0, the
tavern, the shopkeeper and the boss aura. They are what makes every frame cost over a second in
software WebGL. After the change only the boss aura (Alto pulsing, Normal static) and transient
hovers/flashes keep a post pipeline. Econômico has none, keeps only the four torch lights and
draws about 6% of the channel commands of Alto.

**Canvas (software): same scenario.** Lights and post FX are not drawn in Canvas. Every preset
uses the Canvas profile: 4 torch lights, no FX lights, no glow, no light tweens. Windows are 6 s;
every Canvas combat window stayed in `fighting` from start to end.

| | before | Alto | Normal | Econômico |
| --- | --- | --- | --- | --- |
| reference scene: intervals / avg / p95 | 357 / 16.8 / 19.9 ms | 306 / 17.7 / 21.1 ms | 360 / 16.7 / 19.0 ms | 339 / 17.6 / 21.3 ms |
| reference scene: render CPU avg | 7.19 ms | 8.00 ms | 7.40 ms | 8.48 ms |
| combat: intervals / fps / avg / p95 | 357 / 59.7 / 16.8 / 19.9 ms | 340 / 56.8 / 17.6 / 21.0 ms | 360 / 59.7 / 16.7 / 19.0 ms | 339 / 56.7 / 17.6 / 21.3 ms |
| beam active, share of combat frames | 1.00 | 0.90 | 1.00 | 1.00 |
| channel commands per frame | 1291 | 1291 | 583 | 81 |
| idle: drawn fps / avg / p95 | 59.7 / 16.8 / 19.0 ms | 60.0 / 16.7 / 18.8 ms | 59.7 / 16.8 / 19.5 ms | 56.3 / 17.8 / 29.9 ms |
| tweens / `update` listeners, idle | 7 / 11 | 0 / 5 | 0 / 5 | 0 / 5 |

In Canvas every run sits at or near the 60 Hz headless pace, before and after, so frame timing
cannot separate the presets there (the ~1 ms differences go both ways between runs on a shared
host). The work counts (channel commands, tweens, listeners) are the reliable comparison.

**Flash fallback (Econômico, `flashCheck` in `after-webgl.json` and `after-canvas.json`, and
`after-*-flash.png`).** `glowTemporarily(0xffffff, …)` on a unit draws the white ring with a dark
outline, with no post pipeline attached. The pixels around the unit that became light during the
flash were 297 in WebGL and 296 in Canvas. The screenshots show the ring around the unit.

**Switching presets and reloading (Canvas run, `hygiene` in `after-canvas.json`).** In one run,
starting from Normal, the menu switched Econômico → Alto → Normal 5 times (15 switches). Lights,
budget lights, post FX objects, emitters, particles, tweens, `update` listeners and display list
were identical before and after (`sameAsFresh: true`). After choosing Econômico and reloading,
`graphics-preset` was `low` and the Econômico button was pressed in the menu. The Canvas note was
shown.

**Repeated fights.** Three consecutive rounds in the same run kept a single shared particle
emitter, which had 0 alive particles in idle after every round. The display list went 99 → 100 →
102; the GRI-22 notes already record a few objects gained per round in the base build.

**Gameplay unchanged.** Covered in Vitest. The same Dranho fight produces the same damage and the
same tick frames in every preset (`DranhoCombatFlow.test.ts`). Every beam stroke ends on the
current target, also after a target switch. Cheaper presets stroke fewer beam paths. The ally list
of the decoration is rebuilt on an interval. The channel rules module never reads the profile
(`DranhoChannelFx.test.ts`). Profiles, persistence and the Canvas resolution are covered by
`GraphicsQuality.test.ts`. Light budget, controller, torches, NPC glow, following lights, particle
pool and the "no direct `lights.addLight`" contract are covered by `GraphicsQualityController.test.ts`.
FX light budget, boss aura and flash glow per preset are covered by `GraphicsPresetEffects.test.ts`.
UI and scene wiring are covered by `GraphicsQualityUi.test.ts`.

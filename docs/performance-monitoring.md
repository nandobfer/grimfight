# Performance monitoring (GRI-22)

How to diagnose stutters and slow-downs that build up over a session, comparing
equivalent sessions with the debug performance monitor and the automated soak script.

## 1. The monitor

Open the debug menu (`</>` icon) and turn on **performance monitor**. It is off by
default and is not persisted: reloading the page or restarting the scene turns it off.
While it is off it registers no listeners and collects nothing.

The floating panel (bottom-left) refreshes at a limited rate and shows:

| Group | Metric | Source | Kind |
| --- | --- | --- | --- |
| frame | fps, avg, p95, p99, max | Phaser loop frame delta, fixed-size window, nearest-rank percentiles | measured |
| frame | loop fps | `game.loop.actualFps` (Phaser's smoothed rate) | measured |
| phases | logic + physics | game `prestep` → `poststep` (CPU) | measured |
| phases | physics | Arcade `world.update` + `world.postUpdate`, timed in their original loop slot | measured |
| phases | render cpu | game `prerender` → `postrender` (CPU time to submit the frame) | measured |
| phases | gpu | not exposed to page scripts | **n/a** |
| scene | creatures, player/enemy alive, projectiles, display/update list, bodies/colliders, tweens, lights, textures, bag items | scene state at sampling time | measured |
| scene | timers | Phaser Clock internal lists (no public API); `n/a` if the shape changes | measured / n/a |
| scene | pre/update/post listeners, EventBus listeners | listener counts | measured |
| memory | textures RGBA (est.) | width × height × 4 per texture source | **estimated** (`~`) |
| memory | heap used/total/limit | `performance.memory` (Chromium only, quantized) | measured / **n/a** |

`n/a` always means the browser or engine does not expose the value; hover a row to see the
reason or how it was measured. Nothing is guessed. The RGBA figure ignores mipmaps, driver
padding and compression, so treat it as a trend indicator, not the real GPU footprint.

"logic + physics" contains physics; "physics" is the Arcade part of it. Render CPU does
not include GPU execution: WebGL runs asynchronously.

The debug speed changes FPS and phase times. Record it (`state / speed` row) and compare
sessions at the same speed.

## 2. Baseline: idle and combat

1. Start from a run you can lose (the soak restores it anyway).
2. Place the composition to compare and keep it the same across sessions.
3. Pick a floor that is not a milestone (augment/anvil floors are suppressed during the
   soak, but staying away from them keeps manual baselines clean).
4. Turn on the monitor, wait in idle until `samples` fills, and note the idle readings.
5. Press Space and read the panel in the middle of the fight for the combat baseline.

## 3. Soak script (100 rounds)

In the panel, **soak test**: set `rounds` (default 100) and press **start** (idle only).

The script:
- backs up the run save (`progress`, `characters`, `bench`, `store`; history is untouched);
- keeps the floor fixed at the current one and the current composition;
- suppresses loot, augment/anvil prompts and enemy augments, refills lives before every
  round and never writes a run record;
- per round: waits in idle and records an **idle checkpoint**, starts the round, records a
  **combat checkpoint** mid-window, and if the fight is still running at the end of the
  window forces the planned result (alternating victory/defeat) by killing the losing side
  through the normal death path; the **round end** snapshot covers the whole fight;
- at the end (or on **cancel and restore save**) restores the save and restarts the scene,
  which rehydrates the original run and turns the monitor off.

Then press **export report** (panel) or **last report** (debug menu) to download the JSON.
The report is only kept in memory until the page reloads.

### Reading the report

- `environment`: app version, renderer (WebGL/Canvas), device pixel ratio, user agent.
- `totals`: rounds, victories, defeats, forced results.
- `rounds[]`: planned/actual outcome and the three snapshots.
- `trends.idle|combat|roundEnd`: per metric, the first and last value and whether it shows
  **persistent growth**: every value in the last window above every value in the first
  window. Windows tolerate oscillation (GC, transient FX).
- `persistentGrowth`: only the flagged metrics. They are listed even when the cause is a
  known defect; that is the point of the report.

Compare equivalent points only: idle with idle, combat with combat, same composition,
floor, speed and browser. Growth in listeners, timers, tweens, display/update list,
bodies or colliders between idle checkpoints is a strong leak signal. Heap growth is noisy;
confirm it with heap snapshots (below).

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

## 6. Evidence GRI-22

Status: **open** — this environment has no browser, so the baseline, the 100-round soak
and the listener checks around opening/closing the panel and restarting the scene still
have to be run in the preview. When run, attach the exported JSON and record here:

- browser, renderer and speed used;
- idle and combat baseline (fps, avg, p95, p99, phases, counts);
- `totals` and `persistentGrowth` of the 100-round report;
- listener counts (update/postupdate/EventBus) before enabling the monitor, after
  disabling it, and after a soak (scene restart): they must match.

Automated coverage (Vitest): bounded frame window and percentiles, unavailable metrics,
trend detection, monitor listener cleanup across enable/disable cycles, physics dispatcher
forwarding and removal, soak alternation/checkpoints/save restore/cancel/dispose, and the
UI wiring contracts.

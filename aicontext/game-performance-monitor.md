# Game Performance Monitor

## Features

### Performance Monitor
The Game scene owns a `PerformanceMonitor` (`src/game/systems/Performance/`). It is created disabled on every scene `create` and disposed with the scene bindings. While disabled it holds no listeners and collects nothing; it is never persisted, so a reload or a scene restart always starts with it off.

Enabling registers listeners on the game loop (`prestep`/`poststep`/`prerender`/`postrender`). Each frame only writes into fixed-capacity buffers (frame delta, step time, render CPU time, physics time). Resource counts and memory are read at a limited wall-clock rate, inside the render listener, through `GamePerformanceProbe`; the monitor itself is Phaser-free and receives the engine through a host interface. Snapshots are immutable and published with `subscribe`/`getState` for `useSyncExternalStore`. The monitor never logs.

Every metric is typed as measured, estimated or unavailable. Values the browser or engine does not expose (GPU time, heap outside Chromium, timer lists when the Phaser Clock internals change) are reported unavailable with a reason, never guessed. Texture memory is an RGBA estimate from texture source sizes.

### Physics Timing
Arcade registers its world update and post update on the scene events by function reference when the scene starts. `PhysicsTimingDispatcher` is installed at the very start of `Game.create`, before any game listener: it disables Arcade's automatic update, removes the post-update registration and takes the same queue slots, always forwarding to the world. It only reads the clock while the monitor is enabled. It reports whether it could confirm it took Arcade's slot. It is removed on scene shutdown/destroy (not by `disposeSceneBindings`, which quitting calls a little before the scene goes away); Arcade registers itself again when the scene restarts.

### Soak Script
`SoakRunner` is a Phaser-free controller that talks to the scene through `GameSoakPort`. Starting it (idle only) backs up the run storage keys, turns on `Game.soakSession`, enables the monitor and listens to the scene `round-resolved` event, which the Game emits after a round's victory or defeat has been applied.

While `soakSession` is active the Game skips loot rewards, augment and anvil milestone prompts, enemy augments and run record writes. Before each round the port refills lives and rebuilds the base floor when a victory advanced it, so rounds stay comparable.

Each round records an idle checkpoint, starts the round, records a combat checkpoint mid-window and, if the fight is still running at the end of the window, forces the planned result (alternating victory and defeat) by killing the losing side through `Creature.die()`; the force is retried only for the same round. The round-end snapshot covers the whole fight.

Finishing or cancelling cancels the runner's timers and listeners, ends the session, stores the report in an in-memory store (so it survives the restart), restores the backed-up storage and restarts the scene. `Game.create` resets runtime run state (state, floor, gold, lives, inventory, claimed floors) before loading progress, because class fields are not re-initialized on restart. When the scene shuts down during a soak, `dispose` restores the storage without restarting.

The report compares equivalent checkpoints with `ResourceTrend`: a metric is flagged with persistent growth when its last window of checkpoints is entirely above its first window. Heap metrics carry a noisy note.

### Run Storage Keys
`src/game/tools/RunStorage.ts` owns the list of run keys shared by the main menu (saved run detection and new run cleanup) and the soak backup/restore. Run history is not part of it.

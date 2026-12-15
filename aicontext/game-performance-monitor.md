# Game Performance Monitor

## Features

### Performance Monitor
The Game scene owns a `PerformanceMonitor` (`src/game/systems/Performance/`). It is created disabled on every scene `create` and disposed with the scene bindings. While disabled it holds no listeners and collects nothing; it is never persisted, so a reload or a scene restart always starts with it off.

Enabling registers listeners on the game loop (`prestep`/`poststep`/`prerender`/`postrender`). Each frame only writes into fixed-capacity buffers (frame interval, step time, render CPU time, physics time). The frame interval is the loop's raw delta: the game enables smooth stepping, and the smoothed delta replaces spikes with history values, which would hide the stutters being measured. Resource counts and memory are read at a limited wall-clock rate, inside the render listener, through `GamePerformanceProbe`; the monitor itself is Phaser-free and receives the engine through a host interface. Snapshots are immutable and published with `subscribe`/`getState` for `useSyncExternalStore`. The monitor never logs.

Every metric is typed as measured, estimated or unavailable. Values the browser or engine does not expose (GPU time, heap outside Chromium, timer lists when the Phaser Clock internals change) are reported unavailable with a reason, never guessed. Texture memory is an RGBA estimate from texture source sizes.

### Physics Timing
Arcade registers its world update and post update on the scene events by function reference when the scene starts. `PhysicsTimingDispatcher` is installed at the very start of `Game.create`, before any game listener: it disables Arcade's automatic update, removes the post-update registration and takes the same queue slots, always forwarding to the world. It only reads the clock while the monitor is enabled. It reports whether it could confirm it took Arcade's slot. It is removed on scene shutdown or destroy, whichever comes first, through `bindLifecycle`, which removes both lifecycle subscriptions together so restarts do not accumulate stale listeners (not by `disposeSceneBindings`, which quitting calls a little before the scene goes away); Arcade registers itself again when the scene restarts.

### Soak Script
`SoakRunner` is a Phaser-free controller that talks to the scene through `GameSoakPort`. Starting it (idle only) suspends run storage writes, saves Phaser's global random state, turns on `Game.soakSession`, enables the monitor and listens to the scene `round-resolved` event, which the Game emits when a round's outcome is decided, before rewards or penalties change the floor.

While `soakSession` is active the Game skips loot rewards, augment and anvil milestone prompts, enemy augments and run record writes, and Space does not start rounds; the debug menu locks its run commands. Before every round, the first included, the port refills lives, re-seeds the global random generator from the base floor (`SoakSeed`) and rebuilds the base floor, so every round fights the same encounter with the same enemy items.

Each round restarts the frame window on idle entry and records an idle checkpoint after the settle time, starts the round, records a combat checkpoint mid-window and, if the fight is still running at the end of the window, forces the planned result by killing the losing side through `Creature.die()`; the force is retried only for the same round. The planned result is the outcome exercised less so far, so early natural endings cannot starve one of them. The round-end snapshot is taken on the resolution event (same floor for both outcomes) and covers the whole fight. Everything after it (next round, or finishing and restarting) is deferred until the resolution has finished applying rewards or penalties, so the session still suppresses milestone rewards for the last round.

If a round leaves combat without a resolution (manual reset, floor change), the runner waits a grace period that tolerates the normal resolution delay and then cancels with a reason. When all rounds ran but one outcome never happened, the report is `incomplete` and lists the missing outcome.

Finishing or cancelling cancels the runner's timers and listeners, stores the report in an in-memory store (so it survives the restart), ends the session (restoring the random state) and restarts the scene, which rehydrates the run from the current save. Nothing is written back to storage: the soak never wrote the run keys, and a snapshot restore would overwrite progress another tab of the same origin saved meanwhile. Run writes stay suspended until the restarted scene resets its runtime state. `Game.create` resets runtime run state (state, floor, gold, lives, inventory, claimed floors) before loading progress, because class fields are not re-initialized on restart, and publishes the loaded progress to the overlay so the HUD reflects the reloaded save. When the scene shuts down during a soak, `dispose` ends the session and resumes writes without restarting.

Rebuilding an equipped encounter every round creates and destroys item copies repeatedly; each item releases its scene `gameover` subscription when its sprite is destroyed (`ItemSpriteLifecycle`), so rebuilds do not accumulate listeners.

The resource counts also report `sceneEventListeners` (every scene event, not only the update phases), `creatureListeners` (listeners on the Creature objects of the display list: combat events, input, destroy) and `modifierScopes` (item, trait and aura resource scopes held by those creatures, `Creature.resourceScopes`). With a fixed team and equipment, these stay flat across soak rounds; persistent growth means a modifier is stacking registrations instead of renewing its scope.

The report compares equivalent checkpoints with `ResourceTrend`: idle with idle, combat with combat, and round ends split by outcome. A metric is flagged with persistent growth when its last window of checkpoints is entirely above its first window. Heap metrics carry a noisy note.

### Run Storage Keys
`src/game/tools/RunStorage.ts` owns the list of run keys shared by the main menu (saved run detection and new run cleanup) and the single run writer. Run history is not part of it. Every run write (scene progress and characters, character store, bench) goes through `writeRunStorage`, which drops writes while they are suspended; the flag is module state, so a page reload always starts with writes enabled and the untouched save.

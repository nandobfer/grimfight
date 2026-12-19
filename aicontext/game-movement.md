# Game Movement

## Freeze

`Creature.frozen` stops velocity, resets the Arcade body to the captured sprite position and suspends movement while keeping hit detection enabled. Dashes, pounces and pulls cancel on entry. Teleports and external pulls cannot move a frozen target. Thaw restores the previous physics flags and invalidates steering via `markMovedOutsidePhysics`; the next movement uses the current target and position.

`resolveSpawn` usa as extensões reais do corpo, os limites da [arena](game-arena.md) e os obstáculos estáticos. Sem ponto livre, descarta a instância parcial antes de integrá-la ao grupo.

## Features

### Combat Proximity Index
`Game.combatProximity` (`src/game/systems/Movement/CombatProximity.ts`) indexes the real combat positions of every combatant of both teams, summons included, in a uniform spatial hash (`src/game/tools/SpatialHash.ts`). Both are Phaser-free.

- The index is rebuilt lazily, at most once per game loop frame, the first time a creature asks for neighbors. Only active units are indexed and queries also filter by `active`, so a unit that dies mid-frame is never returned.
- Queries visit every cell touched by the query circle plus a small margin, and filter candidates by their live position with squared distances, so neighbors across cell borders are always found.
- Changes outside the physics step mark the index dirty, so the next query rebuilds it even within the same frame: `CreatureGroup.add/remove/clear` (summons, split clones, spawned units, removed units) and `Creature.markMovedOutsidePhysics`, called by `teleportTo`, `dashTo` (start and end), `pounceToTarget` (start and end), `die`, `revive` and `reset`.
- `clear()` drops everything on every state change (`changeState`, so each round start and return to idle), on `clearFloor` (floor rebuilds and `gameOver`) and on scene shutdown, so a new round never sees neighbors from the previous one.
- Buckets and the output arrays are reused: a steady-state rebuild + query cycle creates no objects; a bucket is only created the first time a cell is touched.
- The index keeps cumulative counters (queries, candidates examined, rebuilds, buckets created) plus the obstacle checks done by the steering code, read by the performance monitor.

### Avoidance
`CreatureSteering` (`src/game/creature/CreatureSteering.ts`, Phaser-free) holds the decision used by `Creature.avoidOtherCharacters`:

- keep the straight line to the target while it is clear;
- otherwise steer to the side feeler with more clearance, breaking ties by the smaller turn from the current heading, plus a separation push away from units that are too close.

The query radius (`avoidanceQueryRadius`) is derived from the feeler lengths, the safety pad and the largest indexed unit, so every unit that can change the decision is examined. A feeler's clearance is capped at its own length; this never changes the choice of side, and the tests compare it with the original whole-field algorithm (`LegacyAvoidance`) on random scenes. Straight-line and separation checks use squared distances; results are written into objects owned by the creature (`AvoidanceController`), so steering allocates nothing per frame.

### Decision Cadence
The full side decision (side + separation) is taken again at a fixed interval of simulated combat time (`scene.combatClock`, `src/game/systems/CombatClock.ts`, which follows the game speed like physics and timers; `scene.time.now` does not), with a per-unit phase derived from its id so units do not all decide on the same frame. Between decisions the velocity is rebuilt every frame from the current direction to the target plus the cached side and separation, so movement stays fluid and follows moving targets. A decision is taken immediately when:

- there is no decision yet, or the unit moved outside physics (`markMovedOutsidePhysics`);
- the target changed;
- the unit did not steer on the previous frame (it was attacking, locked, frozen or idle);
- the straight line opened or closed (checked every frame on the neighbors);
- the unit is held in place: it kept steering while physics moved bodies but covered much less ground than its speed allows over that physics time (pressed against a wall or held by the crowd). Progress is measured on completed Arcade steps (`Game.physicsProgress`, `src/game/systems/Movement/PhysicsProgress.ts`, fed by the world's step event): a rendered frame without a physics step, common on displays faster than the fixed step, is never read as "held".

The interval is a named constant next to the steering code; tests derive their expectations from it.

### Target Choice and Range
`TargetDistance` picks the closest (or farthest) active, targetable enemy scanning the team and then its minions, keeping the earlier unit on ties, and checks attack range with squared distances. No arrays are built per call.

### Physics
Units do not push each other: there are no team-vs-team Arcade overlaps (they had no callback and only cost CPU). Every combatant group, `playerTeam.minions` and `enemyTeam.minions` included, collides with the arena walls through `shouldCollideWithArenaWall` (Saulo stays exempt).

`Game.arenaBounds` holds the inner limits of the walls, read from their static bodies when the arena is built. `Summon.summon` keeps the summon's whole body inside them (`bodyExtentsOf` + `clampBodyInsideArena`, `src/game/systems/Movement/ArenaBounds.ts`). The extents are measured from the sprite's origin (creatures use an origin below their center), the body's source size and offset, at the scale the summon's reset applied, so a summon cast by a master standing by any wall never overlaps it.

### Legacy Strategy and Crowd Scenario
`LegacyAvoidance` is a faithful Phaser-free copy of the original algorithm with counters for pairs examined and objects created. It is the oracle of the steering tests, the baseline of the headless benchmark and the `legacy` strategy of the debug crowd scenario. `Game.movementStrategy` is always `indexed` except while the crowd scenario runs with `legacy`; the runtime state reset puts it back to `indexed`.

The headless benchmark (`CrowdSimulation`, `CrowdLayouts`) reproduces the movement loop for fixed dispositions (`dispersed`, `dense`, `corridor`, `edges`) and measures pairs examined, objects created, movement time per step (average / P95) and decisions. The `corridor` disposition has a real wall band with a single opening (`crowdObstacles`): the simulation pushes bodies out of it and the game scenario adds it as static wall bodies. `TrajectoryTracker` samples every frame, after physics moved bodies, per team: units that arrived (in attack range with no wall block between unit and target, both judged on the same positions), units that got into the opening or beyond it, units retained (neither), plus heading reversals and wall crossings (outside the walls, inside a wall block or switching sides of one away from its opening). Without pathfinding, units pressed against the band may never pass it, in the legacy and the indexed version alike. Deciding every step (`decisionIntervalMs: 0` in the simulation), the indexed avoidance takes exactly the legacy path; with the cadence a single disposition may differ by about one unit per team, and the tests compare both versions team by team over several dispositions. The debug crowd scenario (`CrowdScenario` + `GameCrowdPort`) runs the same dispositions in the real game; see `aicontext/game-performance-monitor.md` and `docs/performance-monitoring.md`.

## Tests
`__tests__/game-movement/` covers the spatial hash against brute force, the steering against the legacy algorithm, the cadence triggers and the combat clock, the proximity lifecycle through the real `Creature`, `CreatureGroup` and `Summon` code (`MovementLifecycleFlows.test.ts`: teleport, dash, pounce, death, revive, summon, removal, team clear; `MovementSplitRestartFlows.test.ts`: a real `Slime.castAbility` split, a real `Game.startRound` with the real `EnemyTeam.reset` removing the last fight's split clones, and the physics progress installed by a real `Game.create()` and fed by world steps (`MovementSceneCreate.test.ts`); each hook is caught if removed), the summon spawn at each wall and scale, the trajectory tracker, the crowd behaviour for 10, 25 and 50 units in every disposition, the crowd scenario flow, the movement metrics of the monitor and the source contracts. `CrowdEvidence.test.ts` is opt-in (`GF_CROWD_EVIDENCE=1`) and writes `docs/evidence/gri-30/headless.json`.

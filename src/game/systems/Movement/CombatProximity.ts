/**
 * Proximity index of the combatants on the field (Phaser-free).
 *
 * Owned by the Game scene. The index is rebuilt lazily, at most once per frame, the
 * first time a creature asks for its neighbors; it is also marked dirty whenever the
 * set of combatants or their positions change outside physics (a unit joins a team,
 * is summoned, splits, teleports, dashes, pounces, dies, revives or resets), so the
 * next query sees the change even within the same frame. `clear()` drops everything
 * on state changes, floor rebuilds, game over and shutdown, so a new round never sees
 * neighbors from the previous one.
 *
 * Queries return only active combatants and filter by live position.
 */

import { avoidanceQueryRadius, SteeringObstacle } from "../../creature/CreatureSteering"
import { SpatialHash, SpatialHashStats } from "../../tools/SpatialHash"

export interface ProximityCombatant extends SteeringObstacle {
    active: boolean
}

export interface CombatProximitySource<T extends ProximityCombatant> {
    /** Current game loop frame; one rebuild per frame unless invalidated. */
    currentFrame(): number
    /** Visit every combatant of both teams, minions included (inactive ones are skipped by the index). */
    forEachCombatant(visit: (combatant: T) => void): void
}

/**
 * `indexed`: neighbor queries + CreatureSteering (the game). `legacy`: the pre-GRI-30
 * whole-field scan (LegacyAvoidance), selectable only by the debug crowd scenario.
 */
export type MovementStrategy = "indexed" | "legacy"

/** Cell size of the index (px), about one board cell. */
export const PROXIMITY_CELL_SIZE = 64

/**
 * Extra cells visited around a query for units that moved since the rebuild within
 * the same frame (tween-driven dashes advance before the next rebuild).
 */
export const PROXIMITY_MOVE_MARGIN = 32

export class CombatProximity<T extends ProximityCombatant> {
    private readonly source: CombatProximitySource<T>
    private readonly hash = new SpatialHash<T>(PROXIMITY_CELL_SIZE)
    private builtFrame = Number.NaN
    private dirty = true
    private invalidationCount = 0
    /** Obstacle checks done by the steering code on the returned neighbors (cumulative). */
    readonly steeringCounter = { pairs: 0 }

    constructor(source: CombatProximitySource<T>) {
        this.source = source
    }

    /** Cumulative counters (monotonic, live object), read by the performance monitor. */
    get stats(): Readonly<SpatialHashStats> {
        return this.hash.stats
    }

    get invalidations(): number {
        return this.invalidationCount
    }

    get size(): number {
        return this.hash.size
    }

    /** The set of combatants or a position changed outside physics: rebuild on next query. */
    invalidate(): void {
        this.dirty = true
        this.invalidationCount += 1
    }

    /** Drop every indexed combatant (new round, floor rebuild, shutdown). */
    clear(): void {
        this.hash.clear()
        this.dirty = true
        this.builtFrame = Number.NaN
    }

    private readonly insertActive = (combatant: T) => {
        if (combatant.active) this.hash.insert(combatant, combatant.avoidanceRadius)
    }

    private ensureFresh(): void {
        const frame = this.source.currentFrame()
        if (!this.dirty && frame === this.builtFrame) return

        this.hash.clear()
        this.source.forEachCombatant(this.insertActive)
        this.hash.stats.rebuilds += 1
        this.builtFrame = frame
        this.dirty = false
    }

    private readonly isActive = (combatant: T) => combatant.active
    private readonly isObstacle = (combatant: T) => combatant.active && combatant.avoidanceRadius > 0

    /** Active combatants within `radius` of (x, y), written into `out`. */
    queryCircle(x: number, y: number, radius: number, out: T[]): T[] {
        this.ensureFresh()
        return this.hash.queryCircle(x, y, radius, out, PROXIMITY_MOVE_MARGIN, this.isActive)
    }

    /** Neighbors that can affect the avoidance decision of a unit at (x, y). */
    queryAvoidanceNeighbors(x: number, y: number, out: T[]): T[] {
        this.ensureFresh()
        const radius = avoidanceQueryRadius(this.hash.maxRadius)
        return this.hash.queryCircle(x, y, radius, out, PROXIMITY_MOVE_MARGIN, this.isObstacle)
    }
}

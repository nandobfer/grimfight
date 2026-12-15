/**
 * Watches unit trajectories during a crowd measurement (Phaser-free), sampled every frame:
 *
 * - `reachedRange`: units of each team that were inside attack range of their target at
 *   least once;
 * - `reversals`: heading changes above 90° between two consecutive moving samples of the
 *   same unit ("tremor");
 * - `wallCrossings`: samples where a unit's center is outside the arena walls or inside an
 *   obstacle, or where it switched sides of an obstacle band away from its openings
 *   (tunneling through it).
 */

import type { ArenaBounds } from "./ArenaBounds"
import { isInsideArena } from "./ArenaBounds"

export type TrackedTeam = "player" | "enemy"

/** Axis-aligned wall block. */
export interface CrowdObstacle {
    left: number
    top: number
    width: number
    height: number
}

export interface TrajectorySummary {
    samples: number
    units: { player: number; enemy: number }
    reachedRange: { player: number; enemy: number }
    reversals: number
    wallCrossings: number
}

interface UnitTrack {
    team: TrackedTeam
    reached: boolean
    moving: boolean
    heading: number
    x: number
    y: number
}

/** Speed below which a unit counts as standing still (px/s). */
const MOVING_SPEED = 1

export function isInsideObstacle(x: number, y: number, obstacle: CrowdObstacle): boolean {
    return x > obstacle.left && x < obstacle.left + obstacle.width && y > obstacle.top && y < obstacle.top + obstacle.height
}

export class TrajectoryTracker<T> {
    private readonly bounds: ArenaBounds
    private readonly obstacles: readonly CrowdObstacle[]
    private readonly tracks = new Map<T, UnitTrack>()
    private samples = 0
    private reversals = 0
    private wallCrossings = 0

    constructor(bounds: ArenaBounds, obstacles: readonly CrowdObstacle[] = []) {
        this.bounds = bounds
        this.obstacles = obstacles
    }

    sample(unit: T, team: TrackedTeam, x: number, y: number, vx: number, vy: number, inRange: boolean): void {
        this.samples += 1
        let track = this.tracks.get(unit)
        if (!track) {
            track = { team, reached: false, moving: false, heading: 0, x, y }
            this.tracks.set(unit, track)
        } else if (this.crossedObstacle(track.x, track.y, x, y)) {
            this.wallCrossings += 1
        }

        if (!isInsideArena(x, y, this.bounds) || this.obstacles.some((obstacle) => isInsideObstacle(x, y, obstacle))) this.wallCrossings += 1
        if (inRange) track.reached = true

        const moving = vx * vx + vy * vy > MOVING_SPEED * MOVING_SPEED
        if (moving) {
            const heading = Math.atan2(vy, vx)
            if (track.moving) {
                let turn = Math.abs(heading - track.heading)
                if (turn > Math.PI) turn = Math.PI * 2 - turn
                if (turn > Math.PI / 2) this.reversals += 1
            }
            track.heading = heading
        }
        track.moving = moving
        track.x = x
        track.y = y
    }

    /** The unit was standing (attacking, locked) or teleported: the next move starts a new path. */
    interrupt(unit: T): void {
        const track = this.tracks.get(unit)
        if (track) track.moving = false
    }

    /** Teleport-like moves are not walking through walls. */
    relocate(unit: T, x: number, y: number): void {
        const track = this.tracks.get(unit)
        if (!track) return
        track.x = x
        track.y = y
        track.moving = false
    }

    summary(): TrajectorySummary {
        const units = { player: 0, enemy: 0 }
        const reachedRange = { player: 0, enemy: 0 }
        for (const track of this.tracks.values()) {
            units[track.team] += 1
            if (track.reached) reachedRange[track.team] += 1
        }
        return { samples: this.samples, units, reachedRange, reversals: this.reversals, wallCrossings: this.wallCrossings }
    }

    /** Moved from one side of an obstacle to the other while overlapping its span on the other axis. */
    private crossedObstacle(fromX: number, fromY: number, toX: number, toY: number): boolean {
        for (const obstacle of this.obstacles) {
            const right = obstacle.left + obstacle.width
            const bottom = obstacle.top + obstacle.height
            const vertical = (fromY <= obstacle.top && toY >= bottom) || (fromY >= bottom && toY <= obstacle.top)
            if (vertical && segmentSpanOverlaps(fromX, toX, obstacle.left, right)) return true
            const horizontal = (fromX <= obstacle.left && toX >= right) || (fromX >= right && toX <= obstacle.left)
            if (horizontal && segmentSpanOverlaps(fromY, toY, obstacle.top, bottom)) return true
        }
        return false
    }
}

function segmentSpanOverlaps(a: number, b: number, min: number, max: number): boolean {
    return Math.max(a, b) > min && Math.min(a, b) < max
}

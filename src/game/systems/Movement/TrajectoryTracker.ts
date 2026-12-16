/**
 * Watches unit trajectories during a crowd measurement (Phaser-free), sampled every frame:
 *
 * - `reachedRange`: units of each team that were inside attack range of their target at
 *   least once with nothing of the walls between them (range across a wall block is not an
 *   arrival);
 * - `passedOpening`: with wall blocks, units of each team that got into the opening (the
 *   rows of the wall band, where only the opening is walkable) or beyond it, to the other
 *   side;
 * - `held`: units of each team that neither arrived nor got into the opening (retained);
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

export interface TeamCounts {
    player: number
    enemy: number
}

export interface TrajectorySummary {
    samples: number
    units: TeamCounts
    reachedRange: TeamCounts
    passedOpening: TeamCounts
    held: TeamCounts
    reversals: number
    wallCrossings: number
}

interface UnitTrack {
    team: TrackedTeam
    reached: boolean
    /** Side of the wall band the unit started on (-1 above, 1 below, 0 unknown yet). */
    startSide: number
    /** Got into the opening or beyond it. */
    passed: boolean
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

/** Whether the segment between two points goes through the block (Liang–Barsky clipping). */
export function segmentHitsObstacle(x1: number, y1: number, x2: number, y2: number, obstacle: CrowdObstacle): boolean {
    const dx = x2 - x1
    const dy = y2 - y1
    let t0 = 0
    let t1 = 1
    const edges: Array<[number, number]> = [
        [-dx, x1 - obstacle.left],
        [dx, obstacle.left + obstacle.width - x1],
        [-dy, y1 - obstacle.top],
        [dy, obstacle.top + obstacle.height - y1],
    ]
    for (const [p, q] of edges) {
        if (p === 0) {
            if (q <= 0) return false
            continue
        }
        const t = q / p
        if (p < 0) {
            if (t > t1) return false
            if (t > t0) t0 = t
        } else {
            if (t < t0) return false
            if (t < t1) t1 = t
        }
    }
    return t0 < t1
}

export class TrajectoryTracker<T> {
    private readonly bounds: ArenaBounds
    private readonly obstacles: readonly CrowdObstacle[]
    /** Vertical span of the wall band (all blocks), when there are blocks. */
    private readonly band?: { top: number; bottom: number }
    private readonly tracks = new Map<T, UnitTrack>()
    private samples = 0
    private reversals = 0
    private wallCrossings = 0

    constructor(bounds: ArenaBounds, obstacles: readonly CrowdObstacle[] = []) {
        this.bounds = bounds
        this.obstacles = obstacles
        if (obstacles.length > 0) {
            this.band = {
                top: Math.min(...obstacles.map((obstacle) => obstacle.top)),
                bottom: Math.max(...obstacles.map((obstacle) => obstacle.top + obstacle.height)),
            }
        }
    }

    /**
     * One frame of one unit. `inRange`: in attack range of its target this frame; the target
     * position, when given, is used to discard range across a wall block.
     */
    sample(unit: T, team: TrackedTeam, x: number, y: number, vx: number, vy: number, inRange: boolean, targetX?: number, targetY?: number): void {
        this.samples += 1
        let track = this.tracks.get(unit)
        if (!track) {
            track = { team, reached: false, startSide: 0, passed: false, moving: false, heading: 0, x, y }
            this.tracks.set(unit, track)
        } else if (this.crossedObstacle(track.x, track.y, x, y)) {
            this.wallCrossings += 1
        }

        if (!isInsideArena(x, y, this.bounds) || this.obstacles.some((obstacle) => isInsideObstacle(x, y, obstacle))) this.wallCrossings += 1
        if (inRange && !this.blocked(x, y, targetX, targetY)) track.reached = true

        if (this.band) {
            const side = this.sideOf(y)
            if (track.startSide === 0) track.startSide = side
            if (side === 0 || side === -track.startSide) track.passed = true
        }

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
        const passedOpening = { player: 0, enemy: 0 }
        const held = { player: 0, enemy: 0 }
        for (const track of this.tracks.values()) {
            units[track.team] += 1
            if (track.reached) reachedRange[track.team] += 1
            if (track.passed) passedOpening[track.team] += 1
            if (!track.reached && !track.passed) held[track.team] += 1
        }
        return { samples: this.samples, units, reachedRange, passedOpening, held, reversals: this.reversals, wallCrossings: this.wallCrossings }
    }

    /** -1 above the wall band, 1 below it, 0 inside its rows (or no band). */
    private sideOf(y: number): number {
        if (!this.band) return 0
        if (y < this.band.top) return -1
        if (y > this.band.bottom) return 1
        return 0
    }

    private blocked(x: number, y: number, targetX: number | undefined, targetY: number | undefined): boolean {
        if (targetX === undefined || targetY === undefined) return false
        return this.obstacles.some((obstacle) => segmentHitsObstacle(x, y, targetX, targetY, obstacle))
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

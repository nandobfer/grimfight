/**
 * Reference copy of the avoidance algorithm used before GRI-30 (Phaser-free).
 *
 * It scans every combatant on the field for every moving unit and allocates vectors
 * and closures per call. It is kept, unchanged in behavior, as the oracle for the
 * steering tests, the baseline of the crowd benchmark and the "legacy" strategy of
 * the debug crowd scenario. The game itself steers with `CreatureSteering`.
 *
 * Counters mirror the old cost: `pairs` counts obstacle checks (every loop over the
 * field), `allocations` counts objects the old code created (vectors, arrays and
 * closures).
 */

import { AVOIDANCE_TUNING, SteeringObstacle, SteeringResult, SteeringSide } from "./CreatureSteering"

export interface LegacyAvoidanceCounters {
    pairs: number
    allocations: number
}

export interface LegacyAvoidanceInput {
    x: number
    y: number
    targetX: number
    targetY: number
    speed: number
    /** Angle of the current body velocity (`Vector2.angle()`), or undefined without a body. */
    velocityAngle?: number
}

/** Same operations and in-place semantics as Phaser.Math.Vector2 for the methods used. */
class CountedVector {
    x: number
    y: number

    constructor(counters: LegacyAvoidanceCounters, x = 0, y = 0) {
        this.x = x
        this.y = y
        counters.allocations += 1
        this.counters = counters
    }

    private readonly counters: LegacyAvoidanceCounters

    clone() {
        return new CountedVector(this.counters, this.x, this.y)
    }

    add(other: CountedVector) {
        this.x += other.x
        this.y += other.y
        return this
    }

    subtract(other: CountedVector) {
        this.x -= other.x
        this.y -= other.y
        return this
    }

    scale(value: number) {
        this.x *= value
        this.y *= value
        return this
    }

    dot(other: CountedVector) {
        return this.x * other.x + this.y * other.y
    }

    lengthSq() {
        return this.x * this.x + this.y * this.y
    }

    length() {
        return Math.sqrt(this.lengthSq())
    }

    distance(other: CountedVector) {
        const dx = other.x - this.x
        const dy = other.y - this.y
        return Math.sqrt(dx * dx + dy * dy)
    }

    normalize() {
        const len = this.lengthSq()
        if (len > 0) {
            const inv = 1 / Math.sqrt(len)
            this.x *= inv
            this.y *= inv
        }
        return this
    }
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))

/** Phaser.Math.Angle.Wrap */
export function wrapAngle(angle: number): number {
    const min = -Math.PI
    const range = Math.PI * 2
    return min + ((((angle - min) % range) + range) % range)
}

export interface LegacyCombatant extends SteeringObstacle {
    active: boolean
}

/**
 * Old `avoidOtherCharacters` body. `field` is every combatant of both teams
 * (minions included, self included, dead included), exactly what the old code
 * collected; it filters them itself.
 */
export function legacyAvoidance(
    self: LegacyCombatant,
    input: LegacyAvoidanceInput,
    field: readonly LegacyCombatant[],
    counters: LegacyAvoidanceCounters
): SteeringResult {
    const { FRONT_PROBE, SIDE_PROBE, SIDE_ANGLE, CLEAR_PAD, SEP_RANGE, SEP_WEIGHT } = AVOIDANCE_TUNING

    const pos = new CountedVector(counters, input.x, input.y)
    const angToTarget = Math.atan2(input.targetY - input.y, input.targetX - input.x)
    const fwd = new CountedVector(counters, Math.cos(angToTarget), Math.sin(angToTarget))

    // [...player.getChildren(true), ...enemy.getChildren(true)] built 2 team arrays
    // (each one with its own spread), the spread result and the filtered result.
    counters.allocations += 4
    const all: LegacyCombatant[] = []
    for (const c of field) {
        counters.pairs += 1
        if (c !== self && c.active) all.push(c)
    }

    // radiusOf, segDist and clearanceScore closures
    counters.allocations += 3
    const radiusOf = (c: SteeringObstacle) => c.avoidanceRadius

    const segDist = (p: CountedVector, q: CountedVector, s: CountedVector) => {
        const pq = q.clone().subtract(p)
        const ps = s.clone().subtract(p)
        const len2 = Math.max(1e-6, pq.lengthSq())
        const t = clamp(ps.dot(pq) / len2, 0, 1)
        const proj = p.clone().add(pq.scale(t))
        return proj.distance(s)
    }

    const clearanceScore = (angle: number, probeDist: number) => {
        const dir = new CountedVector(counters, Math.cos(angle), Math.sin(angle))
        const to = pos.clone().add(dir.scale(probeDist))
        let minClear = Number.POSITIVE_INFINITY
        let any = false

        for (const o of all) {
            counters.pairs += 1
            const toO = new CountedVector(counters, o.x - input.x, o.y - input.y)
            if (toO.dot(dir) < -8) continue

            const d = segDist(pos, to, new CountedVector(counters, o.x, o.y))
            const needed = radiusOf(o) + CLEAR_PAD
            const clear = d - needed
            if (clear < minClear) minClear = clear
            any = true
        }

        return any ? minClear : probeDist
    }

    const straightClear = clearanceScore(angToTarget, FRONT_PROBE)
    if (straightClear > 0) {
        const vel = fwd.scale(input.speed)
        return { vx: vel.x, vy: vel.y, side: "straight" }
    }

    const leftAng = angToTarget - SIDE_ANGLE
    const rightAng = angToTarget + SIDE_ANGLE
    const leftScore = clearanceScore(leftAng, SIDE_PROBE)
    const rightScore = clearanceScore(rightAng, SIDE_PROBE)

    let steerAng: number
    let side: SteeringSide
    if (leftScore === rightScore) {
        const curVelAng = input.velocityAngle ?? angToTarget
        const dl = Math.abs(wrapAngle(leftAng - curVelAng))
        const dr = Math.abs(wrapAngle(rightAng - curVelAng))
        side = dl <= dr ? "left" : "right"
    } else {
        side = leftScore > rightScore ? "left" : "right"
    }
    steerAng = side === "left" ? leftAng : rightAng

    const steer = new CountedVector(counters, Math.cos(steerAng), Math.sin(steerAng)).scale(input.speed)

    const sep = new CountedVector(counters)
    for (const o of all) {
        counters.pairs += 1
        const to = new CountedVector(counters, input.x - o.x, input.y - o.y)
        const d = to.length()
        if (d > 1 && d < SEP_RANGE) {
            sep.add(to.scale((SEP_RANGE - d) / SEP_RANGE / d))
        }
    }
    if (sep.lengthSq() > 0) {
        sep.normalize().scale(input.speed * SEP_WEIGHT)
        steer.add(sep)
    }

    return { vx: steer.x, vy: steer.y, side }
}

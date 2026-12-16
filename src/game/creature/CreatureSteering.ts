/**
 * Local avoidance for moving creatures (Phaser-free).
 *
 * Same decision as the original `avoidOtherCharacters`:
 * - keep the straight line to the target while it is clear;
 * - otherwise pick the side feeler (left/right) with more clearance, breaking ties by
 *   the smaller turn from the current heading;
 * - add a little separation so units do not stick together.
 *
 * Differences from the original (see LegacyAvoidance.ts):
 * - only the neighbors returned by a proximity query are examined; the query radius
 *   (`avoidanceQueryRadius`) covers every obstacle that can change the decision;
 * - a feeler's clearance is capped at its own length, so obstacles outside the query never
 *   matter. This does not change any choice: a blocked straight line is always seen by at
 *   least one feeler with less clearance than its length, so the other side wins either way
 *   (checked against LegacyAvoidance over the whole field in the tests);
 * - scalar math with squared distances where only a comparison is needed, results written
 *   into caller-owned objects: no allocation per call.
 */

export interface SteeringObstacle {
    x: number
    y: number
    /** Collision radius of the obstacle (half of the larger body side). */
    readonly avoidanceRadius: number
}

export type SteeringSide = "straight" | "left" | "right"

export interface SteeringResult {
    vx: number
    vy: number
    side: SteeringSide
}

/** Cached outcome of the last full decision, reused between decisions. */
export interface AvoidanceDecision {
    side: SteeringSide
    /** Unit separation direction (0,0 when none). */
    sepX: number
    sepY: number
}

export interface SteeringInput {
    x: number
    y: number
    targetX: number
    targetY: number
    speed: number
    /** Angle of the current body velocity, used only to break left/right ties. */
    velocityAngle?: number
}

export const AVOIDANCE_TUNING = {
    /** How far ahead the straight line is checked (px). */
    FRONT_PROBE: 56,
    /** Length of the side feelers (px). */
    SIDE_PROBE: 72,
    /** Spread of the side feelers (rad). */
    SIDE_ANGLE: (45 * Math.PI) / 180,
    /** Extra safety radius around obstacles (px). */
    CLEAR_PAD: 8,
    /** Units closer than this push each other apart (px). */
    SEP_RANGE: 30,
    /** Strength of the separation push relative to speed (0..1). */
    SEP_WEIGHT: 0.6,
    /** Obstacles this far behind a feeler (projected on its full length) are ignored. */
    BEHIND_TOLERANCE: 8,
} as const

/** Radius used when a creature has no body, as in the original code. */
export const DEFAULT_OBSTACLE_RADIUS = 16

/** Game time between two full avoidance decisions of the same creature (ms). */
export const AVOIDANCE_DECISION_INTERVAL_MS = 80

export function obstacleRadius(body: { width: number; height: number } | null | undefined): number {
    return body ? Math.max(body.width, body.height) / 2 : DEFAULT_OBSTACLE_RADIUS
}

/**
 * Query radius around the moving unit that contains every obstacle able to change
 * its decision: an obstacle whose center is farther than this has a clearance of at
 * least the feeler length on every feeler (capped away) and is out of separation range.
 */
export function avoidanceQueryRadius(largestObstacleRadius: number): number {
    const { FRONT_PROBE, SIDE_PROBE, CLEAR_PAD, SEP_RANGE } = AVOIDANCE_TUNING
    const probe = Math.max(FRONT_PROBE, SIDE_PROBE)
    return Math.max(2 * probe + CLEAR_PAD + Math.max(0, largestObstacleRadius), SEP_RANGE)
}

/**
 * Clearance along a feeler: min over the obstacles in front of (distance from the
 * feeler segment − obstacle radius − pad), capped at the feeler length.
 */
export function feelerClearance(
    x: number,
    y: number,
    angle: number,
    probe: number,
    obstacles: readonly SteeringObstacle[],
    self: unknown,
    counter?: { pairs: number }
): number {
    const { CLEAR_PAD, BEHIND_TOLERANCE } = AVOIDANCE_TUNING
    const dirX = Math.cos(angle)
    const dirY = Math.sin(angle)
    // segment p -> q with q = p + dir * probe
    const pqX = dirX * probe
    const pqY = dirY * probe
    const len2 = Math.max(1e-6, pqX * pqX + pqY * pqY)
    let minClear = probe

    for (let index = 0; index < obstacles.length; index++) {
        const o = obstacles[index]
        if (o === self) continue
        if (counter) counter.pairs += 1

        const psX = o.x - x
        const psY = o.y - y
        const along = psX * pqX + psY * pqY
        // the original compared against the feeler scaled to its full length
        if (along < -BEHIND_TOLERANCE) continue

        const t = along / len2
        const clampedT = t < 0 ? 0 : t > 1 ? 1 : t
        const dx = psX - pqX * clampedT
        const dy = psY - pqY * clampedT
        const needed = o.avoidanceRadius + CLEAR_PAD
        const reach = minClear + needed
        const distSq = dx * dx + dy * dy
        // only take the square root when this obstacle can lower the minimum
        if (distSq >= reach * reach) continue
        const clear = Math.sqrt(distSq) - needed
        if (clear < minClear) minClear = clear
    }

    return minClear
}

/** True when no obstacle in front touches the straight probe (sign-only, squared). */
export function isStraightClear(
    x: number,
    y: number,
    angle: number,
    obstacles: readonly SteeringObstacle[],
    self: unknown,
    counter?: { pairs: number }
): boolean {
    const { FRONT_PROBE, CLEAR_PAD, BEHIND_TOLERANCE } = AVOIDANCE_TUNING
    const pqX = Math.cos(angle) * FRONT_PROBE
    const pqY = Math.sin(angle) * FRONT_PROBE
    const len2 = Math.max(1e-6, pqX * pqX + pqY * pqY)

    for (let index = 0; index < obstacles.length; index++) {
        const o = obstacles[index]
        if (o === self) continue
        if (counter) counter.pairs += 1

        const psX = o.x - x
        const psY = o.y - y
        const along = psX * pqX + psY * pqY
        if (along < -BEHIND_TOLERANCE) continue

        const t = along / len2
        const clampedT = t < 0 ? 0 : t > 1 ? 1 : t
        const dx = psX - pqX * clampedT
        const dy = psY - pqY * clampedT
        const needed = o.avoidanceRadius + CLEAR_PAD
        if (dx * dx + dy * dy <= needed * needed) return false
    }

    return true
}

/** Unit separation direction from close neighbors, written into `out` (0,0 when none). */
export function separationDirection(x: number, y: number, obstacles: readonly SteeringObstacle[], self: unknown, out: AvoidanceDecision, counter?: { pairs: number }) {
    const { SEP_RANGE } = AVOIDANCE_TUNING
    const rangeSq = SEP_RANGE * SEP_RANGE
    let sx = 0
    let sy = 0

    for (let index = 0; index < obstacles.length; index++) {
        const o = obstacles[index]
        if (o === self) continue
        if (counter) counter.pairs += 1

        const dx = x - o.x
        const dy = y - o.y
        const dSq = dx * dx + dy * dy
        if (dSq <= 1 || dSq >= rangeSq) continue
        const d = Math.sqrt(dSq)
        const weight = (SEP_RANGE - d) / SEP_RANGE / d
        sx += dx * weight
        sy += dy * weight
    }

    const lenSq = sx * sx + sy * sy
    if (lenSq > 0) {
        const inv = 1 / Math.sqrt(lenSq)
        out.sepX = sx * inv
        out.sepY = sy * inv
    } else {
        out.sepX = 0
        out.sepY = 0
    }
}

function wrap(angle: number): number {
    const range = Math.PI * 2
    return -Math.PI + ((((angle + Math.PI) % range) + range) % range)
}

/**
 * Full avoidance decision: straight when clear, otherwise the side feeler with more
 * clearance plus separation. Writes the decision into `decision`.
 */
export function decideAvoidance(
    input: SteeringInput,
    obstacles: readonly SteeringObstacle[],
    self: unknown,
    decision: AvoidanceDecision,
    counter?: { pairs: number },
    /** Result of `isStraightClear` when the caller already computed it this frame. */
    knownStraightClear?: boolean
): AvoidanceDecision {
    const { SIDE_PROBE, SIDE_ANGLE } = AVOIDANCE_TUNING
    const angToTarget = Math.atan2(input.targetY - input.y, input.targetX - input.x)
    const straightClear = knownStraightClear ?? isStraightClear(input.x, input.y, angToTarget, obstacles, self, counter)

    if (straightClear) {
        decision.side = "straight"
        decision.sepX = 0
        decision.sepY = 0
        return decision
    }

    const leftAng = angToTarget - SIDE_ANGLE
    const rightAng = angToTarget + SIDE_ANGLE
    const leftScore = feelerClearance(input.x, input.y, leftAng, SIDE_PROBE, obstacles, self, counter)
    const rightScore = feelerClearance(input.x, input.y, rightAng, SIDE_PROBE, obstacles, self, counter)

    if (leftScore === rightScore) {
        const heading = input.velocityAngle ?? angToTarget
        const dl = Math.abs(wrap(leftAng - heading))
        const dr = Math.abs(wrap(rightAng - heading))
        decision.side = dl <= dr ? "left" : "right"
    } else {
        decision.side = leftScore > rightScore ? "left" : "right"
    }

    separationDirection(input.x, input.y, obstacles, self, decision, counter)
    return decision
}

/** Velocity for a decision toward the target's current direction, written into `out`. */
export function applyAvoidanceDecision(input: SteeringInput, decision: AvoidanceDecision, out: SteeringResult): SteeringResult {
    const { SIDE_ANGLE, SEP_WEIGHT } = AVOIDANCE_TUNING
    const angToTarget = Math.atan2(input.targetY - input.y, input.targetX - input.x)
    out.side = decision.side

    if (decision.side === "straight") {
        out.vx = Math.cos(angToTarget) * input.speed
        out.vy = Math.sin(angToTarget) * input.speed
        return out
    }

    const steerAng = decision.side === "left" ? angToTarget - SIDE_ANGLE : angToTarget + SIDE_ANGLE
    out.vx = Math.cos(steerAng) * input.speed + decision.sepX * input.speed * SEP_WEIGHT
    out.vy = Math.sin(steerAng) * input.speed + decision.sepY * input.speed * SEP_WEIGHT
    return out
}

/** One-shot avoidance (decision + velocity). */
export function steerAround(
    input: SteeringInput,
    obstacles: readonly SteeringObstacle[],
    self: unknown,
    decision: AvoidanceDecision,
    out: SteeringResult,
    counter?: { pairs: number }
): SteeringResult {
    decideAvoidance(input, obstacles, self, decision, counter)
    return applyAvoidanceDecision(input, decision, out)
}

export function createAvoidanceDecision(): AvoidanceDecision {
    return { side: "straight", sepX: 0, sepY: 0 }
}

export function createSteeringResult(): SteeringResult {
    return { vx: 0, vy: 0, side: "straight" }
}

// ---------------------------------------------------------------------------
// Decision cadence
// ---------------------------------------------------------------------------

/** Stable phase in [0, interval) derived from an id, so creatures do not all decide on the same frame. */
export function avoidancePhase(id: string, interval = AVOIDANCE_DECISION_INTERVAL_MS): number {
    let hash = 2166136261
    for (let index = 0; index < id.length; index++) {
        hash ^= id.charCodeAt(index)
        hash = Math.imul(hash, 16777619)
    }
    return ((hash >>> 0) % 1000) / 1000 * interval
}

/** Next decision time: the first boundary of this creature's phase grid strictly after `now`. */
export function nextAvoidanceDecisionAt(now: number, phase: number, interval = AVOIDANCE_DECISION_INTERVAL_MS): number {
    return (Math.floor((now - phase) / interval) + 1) * interval + phase
}

export interface AvoidanceCadenceState {
    /** Game time of the next scheduled full decision. */
    nextDecisionAt: number
    /** Target the cached decision was made for. */
    decidedFor: unknown
    /** Set when the unit moved outside physics (teleport, dash, pounce). */
    forceDecision: boolean
    /** Frame of the last avoidance call; a gap means the unit stopped and resumed. */
    lastFrame: number
    /** Whether a decision is cached. */
    hasDecision: boolean
    /**
     * Position and physics time of the last sample taken after physics moved bodies, to
     * notice a unit held in place (wall, crowd).
     */
    lastX: number
    lastY: number
    lastPhysicsMs: number
}

export function createAvoidanceCadence(): AvoidanceCadenceState {
    return {
        nextDecisionAt: Number.NEGATIVE_INFINITY,
        decidedFor: undefined,
        forceDecision: true,
        lastFrame: Number.NEGATIVE_INFINITY,
        hasDecision: false,
        lastX: 0,
        lastY: 0,
        lastPhysicsMs: Number.NaN,
    }
}

/** Fraction of the expected walk below which a steering unit counts as held in place. */
export const AVOIDANCE_BLOCKED_PROGRESS = 0.5

/**
 * The unit kept steering while physics moved bodies, but covered much less ground than its
 * speed allows over that physics time (pressed against a wall or held by the crowd): its
 * cached side no longer works.
 *
 * `physicsMs` is the cumulative time simulated by completed physics steps. A rendered
 * frame without a physics step (fixed-step physics on a faster display) advances nothing
 * and is never read as "held": progress is judged only across completed steps.
 */
export function isHeldInPlace(state: AvoidanceCadenceState, x: number, y: number, frame: number, speed: number, physicsMs: number | undefined): boolean {
    if (physicsMs === undefined || !Number.isFinite(state.lastPhysicsMs)) return false
    if (frame - state.lastFrame !== 1) return false
    const elapsed = physicsMs - state.lastPhysicsMs
    if (!(elapsed > 0) || !(speed > 0)) return false
    const expected = (speed * elapsed) / 1000 * AVOIDANCE_BLOCKED_PROGRESS
    const dx = x - state.lastX
    const dy = y - state.lastY
    return dx * dx + dy * dy < expected * expected
}

/**
 * Moves the progress baseline: on the first sample, after a pause in steering, or once
 * physics advanced. Between physics steps the baseline stays, so the next step is
 * measured from the last position physics produced.
 */
function updateProgressBaseline(state: AvoidanceCadenceState, x: number, y: number, frame: number, physicsMs: number | undefined): void {
    if (physicsMs === undefined) {
        state.lastPhysicsMs = Number.NaN
        return
    }
    const resumed = frame - state.lastFrame !== 1
    if (resumed || !Number.isFinite(state.lastPhysicsMs) || physicsMs > state.lastPhysicsMs) {
        state.lastX = x
        state.lastY = y
        state.lastPhysicsMs = physicsMs
    }
}

/**
 * Whether the cached decision must be replaced now: no decision yet, forced (moved
 * outside physics), target changed, the unit did not steer on the previous frame
 * (it was attacking, locked or frozen), the straight line changed state, the unit is
 * held in place, or the scheduled time arrived.
 */
export function shouldRecomputeAvoidance(
    state: AvoidanceCadenceState,
    now: number,
    frame: number,
    target: unknown,
    cachedSide: SteeringSide,
    straightClear: boolean,
    heldInPlace = false
): boolean {
    if (!state.hasDecision || state.forceDecision) return true
    if (state.decidedFor !== target) return true
    if (frame - state.lastFrame > 1) return true
    if ((cachedSide === "straight") !== straightClear) return true
    if (heldInPlace) return true
    return now >= state.nextDecisionAt
}

// ---------------------------------------------------------------------------
// Per-creature controller (shared by Creature and the headless crowd simulation)
// ---------------------------------------------------------------------------

export interface SteeringTarget {
    x: number
    y: number
}

/**
 * Owns one creature's avoidance scratch and cadence. `steer` runs every frame the unit
 * walks: a cheap straight-line check on the given neighbors, a full decision only when
 * `shouldRecomputeAvoidance` says so, and the velocity toward the target's current
 * direction. Allocates nothing per call.
 */
export class AvoidanceController {
    readonly decision = createAvoidanceDecision()
    readonly velocity = createSteeringResult()
    readonly cadence = createAvoidanceCadence()
    private readonly input: SteeringInput = { x: 0, y: 0, targetX: 0, targetY: 0, speed: 0, velocityAngle: undefined }
    /** Full decisions taken so far (diagnostics). */
    decisions = 0
    /** Game time between scheduled decisions; zero decides every frame (the legacy rhythm). */
    readonly decisionIntervalMs: number

    constructor(decisionIntervalMs = AVOIDANCE_DECISION_INTERVAL_MS) {
        this.decisionIntervalMs = Math.max(0, decisionIntervalMs)
    }

    /** Moved outside physics or (re)appeared: decide again on the next move. */
    markMoved(): void {
        this.cadence.forceDecision = true
        this.cadence.decidedFor = undefined
    }

    steer(
        self: unknown,
        x: number,
        y: number,
        target: SteeringTarget,
        speed: number,
        velocityAngle: number | undefined,
        neighbors: readonly SteeringObstacle[],
        now: number,
        frame: number,
        id: string,
        counter?: { pairs: number },
        /** Cumulative time simulated by completed physics steps (enables the held-in-place trigger). */
        physicsMs?: number
    ): SteeringResult {
        const input = this.input
        input.x = x
        input.y = y
        input.targetX = target.x
        input.targetY = target.y
        input.speed = speed
        input.velocityAngle = velocityAngle

        const angToTarget = Math.atan2(target.y - y, target.x - x)
        const straightClear = isStraightClear(x, y, angToTarget, neighbors, self, counter)
        const cadence = this.cadence

        const held = isHeldInPlace(cadence, x, y, frame, speed, physicsMs)
        if (shouldRecomputeAvoidance(cadence, now, frame, target, this.decision.side, straightClear, held)) {
            decideAvoidance(input, neighbors, self, this.decision, counter, straightClear)
            this.decisions += 1
            cadence.hasDecision = true
            cadence.forceDecision = false
            cadence.decidedFor = target
            cadence.nextDecisionAt =
                this.decisionIntervalMs > 0 ? nextAvoidanceDecisionAt(now, avoidancePhase(id, this.decisionIntervalMs), this.decisionIntervalMs) : now
        }
        updateProgressBaseline(cadence, x, y, frame, physicsMs)
        cadence.lastFrame = frame

        return applyAvoidanceDecision(input, this.decision, this.velocity)
    }
}

/** Phaser's `Vector2.angle()`: atan2 normalized to [0, 2π). */
export function headingOf(vx: number, vy: number): number {
    const heading = Math.atan2(vy, vx)
    return heading < 0 ? heading + Math.PI * 2 : heading
}

import { describe, expect, it } from "vitest"
import {
    AVOIDANCE_DECISION_INTERVAL_MS,
    AVOIDANCE_TUNING,
    AvoidanceController,
    avoidancePhase,
    avoidanceQueryRadius,
    createAvoidanceDecision,
    createSteeringResult,
    feelerClearance,
    nextAvoidanceDecisionAt,
    obstacleRadius,
    SteeringObstacle,
    steerAround,
} from "../../src/game/creature/CreatureSteering"
import { LegacyCombatant, legacyAvoidance } from "../../src/game/creature/LegacyAvoidance"
import { RNG } from "../../src/game/tools/RNG"
import { CombatClock } from "../../src/game/systems/CombatClock"

const SELF_RADIUS = 20
const SPEED = 60

const obstacle = (x: number, y: number, avoidanceRadius = SELF_RADIUS): LegacyCombatant => ({ x, y, avoidanceRadius, active: true })

function steer(obstacles: SteeringObstacle[], targetX = 300, targetY = 0, velocityAngle?: number) {
    const self = obstacle(0, 0)
    return steerAround({ x: 0, y: 0, targetX, targetY, speed: SPEED, velocityAngle }, obstacles, self, createAvoidanceDecision(), createSteeringResult())
}

function speedOf(result: { vx: number; vy: number }) {
    return Math.hypot(result.vx, result.vy)
}

describe("CreatureSteering decision", () => {
    it("walks straight at full speed toward the target while the line is clear", () => {
        const result = steer([obstacle(0, 200), obstacle(-100, 0)], 300, 300)
        expect(result.side).toBe("straight")
        expect(speedOf(result)).toBeCloseTo(SPEED, 9)
        expect(Math.atan2(result.vy, result.vx)).toBeCloseTo(Math.PI / 4, 9)
    })

    it("detours to the side with more clearance", () => {
        // blocker ahead, slightly above the line (the left feeler goes up on screen)
        const result = steer([obstacle(30, -12), obstacle(50, -60)])
        expect(result.side).toBe("right")
        expect(result.vy).toBeGreaterThan(0)

        const mirrored = steer([obstacle(30, 12), obstacle(50, 60)])
        expect(mirrored.side).toBe("left")
        expect(mirrored.vy).toBeLessThan(0)
    })

    it("breaks equal clearance by the smaller turn from the current heading", () => {
        const blocker = [obstacle(30, 0)]
        expect(steer(blocker, 300, 0, 0).side).toBe("left")
        expect(steer(blocker, 300, 0, 0.5).side).toBe("right")
        expect(steer(blocker, 300, 0, -0.5).side).toBe("left")
    })

    it("adds separation away from units that are too close", () => {
        const neighbor = obstacle(-5, -AVOIDANCE_TUNING.SEP_RANGE / 2)
        const decision = createAvoidanceDecision()
        steerAround({ x: 0, y: 0, targetX: 300, targetY: 0, speed: SPEED }, [obstacle(30, 0), neighbor], {}, decision, createSteeringResult())
        // pushed away from the neighbor (which is above): separation points down
        expect(decision.sepY).toBeGreaterThan(0)
        expect(Math.hypot(decision.sepX, decision.sepY)).toBeCloseTo(1, 9)
    })

    it("is finite and deterministic", () => {
        const scene = [obstacle(30, 0), obstacle(25, 10), obstacle(10, -20)]
        const a = steer(scene)
        const b = steer(scene)
        expect(a).toEqual(b)
        expect(Number.isFinite(a.vx) && Number.isFinite(a.vy)).toBe(true)
        expect(speedOf(a)).toBeLessThanOrEqual(SPEED * (1 + AVOIDANCE_TUNING.SEP_WEIGHT) + 1e-9)
    })

    it("writes into the caller's objects instead of creating new ones", () => {
        const decision = createAvoidanceDecision()
        const out = createSteeringResult()
        const result = steerAround({ x: 0, y: 0, targetX: 100, targetY: 0, speed: SPEED }, [obstacle(30, 0)], {}, decision, out)
        expect(result).toBe(out)
    })

    it("caps a feeler's clearance at its own length", () => {
        const probe = AVOIDANCE_TUNING.SIDE_PROBE
        expect(feelerClearance(0, 0, 0, probe, [], {})).toBe(probe)
        expect(feelerClearance(0, 0, 0, probe, [obstacle(1000, 0)], {})).toBe(probe)
        expect(feelerClearance(0, 0, 0, probe, [obstacle(40, 0)], {})).toBeLessThan(0)
    })

    it("uses the body size of each obstacle, with the original default without a body", () => {
        expect(obstacleRadius({ width: 30, height: 50 })).toBe(25)
        expect(obstacleRadius(undefined)).toBeGreaterThan(0)
    })
})

describe("CreatureSteering vs the legacy algorithm", () => {
    it("decides exactly like the legacy scan when every obstacle is within the side feeler length", () => {
        const rng = new RNG(42)
        const probe = AVOIDANCE_TUNING.SIDE_PROBE
        let detours = 0

        for (let scene = 0; scene < 500; scene++) {
            const self = obstacle(0, 0)
            const field: LegacyCombatant[] = [self]
            const count = 1 + rng.int(8)
            for (let index = 0; index < count; index++) {
                const angle = rng.next() * Math.PI * 2
                const distance = 2 + rng.next() * (probe - 2)
                field.push(obstacle(Math.cos(angle) * distance, Math.sin(angle) * distance, 12 + rng.next() * 16))
            }
            const targetAngle = rng.next() * Math.PI * 2
            const input = { x: 0, y: 0, targetX: Math.cos(targetAngle) * 400, targetY: Math.sin(targetAngle) * 400, speed: SPEED, velocityAngle: rng.next() * Math.PI * 2 }

            const legacy = legacyAvoidance(self, input, field, { pairs: 0, allocations: 0 })
            const indexed = steerAround(input, field, self, createAvoidanceDecision(), createSteeringResult())

            expect(indexed.side).toBe(legacy.side)
            expect(indexed.vx).toBeCloseTo(legacy.vx, 9)
            expect(indexed.vy).toBeCloseTo(legacy.vy, 9)
            if (legacy.side !== "straight") detours += 1
        }

        // the sample must exercise detours, not only straight lines
        expect(detours).toBeGreaterThan(50)
    })

    it("ignores dead units and itself, like the legacy scan", () => {
        const self = obstacle(0, 0)
        const dead = { ...obstacle(30, 0), active: false }
        const input = { x: 0, y: 0, targetX: 300, targetY: 0, speed: SPEED }
        expect(legacyAvoidance(self, input, [self, dead], { pairs: 0, allocations: 0 }).side).toBe("straight")
        expect(steerAround(input, [self], self, createAvoidanceDecision(), createSteeringResult()).side).toBe("straight")
    })

    it("decides like the legacy whole-field scan while only looking at the units inside the query radius", () => {
        const rng = new RNG(99)
        for (let scene = 0; scene < 400; scene++) {
            const self = obstacle(0, 0)
            const field: LegacyCombatant[] = [self]
            let largest = SELF_RADIUS
            for (let index = 0; index < 2 + rng.int(20); index++) {
                const radius = 10 + rng.next() * 30
                largest = Math.max(largest, radius)
                const angle = rng.next() * Math.PI * 2
                // a mix of close units and units far across the arena
                const distance = rng.next() < 0.5 ? rng.next() * 100 : 100 + rng.next() * 800
                field.push(obstacle(Math.cos(angle) * distance, Math.sin(angle) * distance, radius))
            }
            const reach = avoidanceQueryRadius(largest)
            const neighbors = field.filter((unit) => unit !== self && Math.hypot(unit.x, unit.y) <= reach)
            const targetAngle = rng.next() * Math.PI * 2
            const input = { x: 0, y: 0, targetX: Math.cos(targetAngle) * 400, targetY: Math.sin(targetAngle) * 400, speed: SPEED, velocityAngle: rng.next() * Math.PI * 2 }

            const legacy = legacyAvoidance(self, input, field, { pairs: 0, allocations: 0 })
            const indexed = steerAround(input, neighbors, self, createAvoidanceDecision(), createSteeringResult())
            expect(indexed.side).toBe(legacy.side)
            expect(indexed.vx).toBeCloseTo(legacy.vx, 9)
            expect(indexed.vy).toBeCloseTo(legacy.vy, 9)
        }
    })

    it("never changes its decision because of obstacles beyond the query radius", () => {
        const rng = new RNG(7)
        for (let scene = 0; scene < 300; scene++) {
            const near: LegacyCombatant[] = []
            let largest = 0
            for (let index = 0; index < 1 + rng.int(6); index++) {
                const radius = 10 + rng.next() * 30
                largest = Math.max(largest, radius)
                const angle = rng.next() * Math.PI * 2
                const distance = rng.next() * 120
                near.push(obstacle(Math.cos(angle) * distance, Math.sin(angle) * distance, radius))
            }
            const reach = avoidanceQueryRadius(largest)
            const far: LegacyCombatant[] = []
            for (let index = 0; index < 6; index++) {
                const angle = rng.next() * Math.PI * 2
                const distance = reach + 1 + rng.next() * 300
                far.push(obstacle(Math.cos(angle) * distance, Math.sin(angle) * distance, 10 + rng.next() * largest))
            }
            const targetAngle = rng.next() * Math.PI * 2
            const input = { x: 0, y: 0, targetX: Math.cos(targetAngle) * 500, targetY: Math.sin(targetAngle) * 500, speed: SPEED, velocityAngle: rng.next() * 6 }

            const local = steerAround(input, near, {}, createAvoidanceDecision(), createSteeringResult())
            const everything = steerAround(input, [...near, ...far], {}, createAvoidanceDecision(), createSteeringResult())
            expect(everything).toEqual(local)
        }
    })

    it("examines far fewer pairs than the legacy whole-field scan", () => {
        const counters = { pairs: 0, allocations: 0 }
        const self = obstacle(0, 0)
        const field = [self, obstacle(30, 0), ...Array.from({ length: 50 }, (_, index) => obstacle(500 + index * 40, 400))]
        legacyAvoidance(self, { x: 0, y: 0, targetX: 300, targetY: 0, speed: SPEED }, field, counters)
        expect(counters.pairs).toBeGreaterThan(field.length)
        expect(counters.allocations).toBeGreaterThan(field.length)
    })
})

describe("Avoidance cadence", () => {
    // blockers stay in the same place relative to the walking unit, so the line stays blocked
    const blockers = [obstacle(30, 0), obstacle(40, -30)]
    const target = { x: 3000, y: 0 }

    /**
     * A unit that walks with the velocity it was given, like the physics step does. By default
     * every frame runs one physics step covering the frame time; `physicsStep: false` renders a
     * frame with no step (bodies do not move), `pinned` runs the step but the unit cannot move.
     */
    function walker(id = "unit-a") {
        const controller = new AvoidanceController()
        const position = { x: 0, y: 0 }
        let lastNow: number | undefined
        let physicsMs = 0
        const step = (
            frame: number,
            now: number,
            relative: SteeringObstacle[] = blockers,
            aim: { x: number; y: number } = target,
            pinned = false,
            physicsStep = true
        ) => {
            if (lastNow !== undefined && physicsStep) {
                const elapsed = now - lastNow
                physicsMs += elapsed
                if (!pinned) {
                    position.x += (controller.velocity.vx * elapsed) / 1000
                    position.y += (controller.velocity.vy * elapsed) / 1000
                }
            }
            if (physicsStep) lastNow = now
            const neighbors = relative.map((o) => obstacle(position.x + o.x, position.y + o.y))
            return { ...controller.steer({}, position.x, position.y, aim, SPEED, 0, neighbors, now, frame, id, undefined, physicsMs) }
        }
        return { controller, step }
    }

    it("takes at most one full decision per interval while nothing changes", () => {
        const { controller, step } = walker()
        const frameMs = 1000 / 144
        const frames = Math.ceil((AVOIDANCE_DECISION_INTERVAL_MS * 10) / frameMs)
        for (let frame = 1; frame <= frames; frame++) step(frame, frame * frameMs)

        expect(controller.decisions).toBeGreaterThan(1)
        expect(controller.decisions).toBeLessThanOrEqual(Math.ceil((frames * frameMs) / AVOIDANCE_DECISION_INTERVAL_MS) + 1)
        expect(controller.decisions).toBeLessThan(frames)
    })

    it("keeps the same cadence per simulated second at any game speed (combat clock)", () => {
        const decisionsAt = (speed: number) => {
            const clock = new CombatClock()
            clock.setSpeed(speed)
            const { controller, step } = walker()
            const rawFrameMs = 1000 / 144
            const frames = Math.ceil((AVOIDANCE_DECISION_INTERVAL_MS * 20) / (rawFrameMs * speed))
            for (let frame = 1; frame <= frames; frame++) {
                clock.advance(rawFrameMs)
                step(frame, clock.nowMs)
            }
            return controller.decisions
        }
        const normal = decisionsAt(1)
        const fast = decisionsAt(2)
        expect(Math.abs(fast - normal)).toBeLessThanOrEqual(1)
    })

    it("decides again right away when the target changes, after moving outside physics or after a pause", () => {
        const { controller, step } = walker()
        step(1, 0)
        step(2, 1)
        const settled = controller.decisions

        const other = { x: 3000, y: 1 }
        step(3, 2, blockers, other)
        expect(controller.decisions).toBe(settled + 1)

        controller.markMoved()
        step(4, 3, blockers, other)
        expect(controller.decisions).toBe(settled + 2)

        // skipped frame 5: the unit was attacking, locked or frozen
        step(6, 4, blockers, other)
        expect(controller.decisions).toBe(settled + 3)
    })

    it("decides again every frame while it is held in place (wall, crowd)", () => {
        const { controller, step } = walker()
        step(1, 0)
        const first = controller.decisions
        for (let frame = 2; frame <= 5; frame++) step(frame, frame * 2, blockers, target, true)
        expect(controller.decisions).toBe(first + 4)
    })

    it("frames without a physics step are not read as held; only a step without progress is", () => {
        // a 144 Hz display over fixed 60 Hz physics: most frames run no step
        const frameMs = 1000 / 144
        const sparse = walker()
        const everyFrame = walker()
        let frame = 0
        // frames with and without a step, unit walking; the control runs a step every frame
        const frames = Math.ceil((AVOIDANCE_DECISION_INTERVAL_MS * 3) / frameMs)
        for (let index = 0; index <= frames; index++) {
            frame += 1
            sparse.step(frame, frame * frameMs, blockers, target, false, index % 3 === 0)
            everyFrame.step(frame, frame * frameMs)
        }
        // only the scheduled decisions: as many as the control, far fewer than frames
        expect(sparse.controller.decisions).toBe(everyFrame.controller.decisions)
        expect(sparse.controller.decisions).toBeLessThan(frames / 4)

        // a step runs but the unit did not move: held, decided right away
        const before = sparse.controller.decisions
        frame += 1
        sparse.step(frame, frame * frameMs, blockers, target, true, true)
        expect(sparse.controller.decisions).toBe(before + 1)
    })

    it("switches to the straight line as soon as it opens, and back to a detour as soon as it closes", () => {
        const { step } = walker()
        expect(step(1, 0).side).not.toBe("straight")
        expect(step(2, 1, []).side).toBe("straight")
        expect(step(3, 2).side).not.toBe("straight")
    })

    it("follows a moving target every frame between decisions", () => {
        const { controller, step } = walker()
        const moving = { x: 3000, y: 0 }
        const before = step(1, 0, blockers, moving)
        const decisions = controller.decisions

        // same target object moving: no new decision, but the velocity turns with it
        moving.y = 2000
        const turned = step(2, 1, blockers, moving)
        expect(controller.decisions).toBe(decisions)
        expect(Math.atan2(turned.vy, turned.vx)).not.toBeCloseTo(Math.atan2(before.vy, before.vx), 3)
    })

    it("schedules the next decision on a per-unit phase within one interval", () => {
        const phaseA = avoidancePhase("unit-a")
        const phaseB = avoidancePhase("unit-b")
        expect(phaseA).not.toBe(phaseB)
        for (const now of [0, 13.7, 1000, 12345.6]) {
            for (const phase of [phaseA, phaseB]) {
                const next = nextAvoidanceDecisionAt(now, phase)
                expect(next).toBeGreaterThan(now)
                expect(next).toBeLessThanOrEqual(now + AVOIDANCE_DECISION_INTERVAL_MS + 1e-9)
            }
        }
    })
})

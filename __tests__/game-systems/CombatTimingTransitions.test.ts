import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { CombatClock } from "../../src/game/systems/CombatClock"
import { applyPhysicsTimeScale, rescaleFixedStepRemainder } from "../../src/game/systems/PhysicsSpeedTransition"
import { TweenPauseCompensator } from "../../src/game/systems/TweenPauseCompensator"

const phaserRoot = join(process.cwd(), "node_modules/phaser/src")

/**
 * Line-for-line mirror of the fixed-step accumulator of Arcade `World.update` (Phaser 3.90):
 * `_elapsed += delta`, steps of `_frameTimeMS * timeScale` raw ms, each simulating
 * `_frameTimeMS` of motion. The source guard below fails if Phaser changes that contract.
 */
class ArcadeStepMirror {
    readonly fps = 60
    readonly _frameTimeMS = 1000 / this.fps
    timeScale = 1
    _elapsed = 0
    position = 0

    constructor(readonly velocity: number) {}

    update(delta: number) {
        const msPerFrame = this._frameTimeMS * this.timeScale
        this._elapsed += delta
        while (this._elapsed >= msPerFrame) {
            this._elapsed -= msPerFrame
            this.position += this.velocity * (this._frameTimeMS / 1000)
        }
    }

    /** Physics time simulated so far, including the pending fraction of a step. */
    get simulatedMs() {
        return (this.position / this.velocity) * 1000 + this._elapsed / this.timeScale
    }
}

/**
 * Mirror of TweenManager.getDelta (Phaser 3.90) with an injected clock: the manager reads
 * `Date.now()` against `prevTime`/`startTime`, with lag smoothing.
 */
class TweenManagerMirror {
    startTime: number
    prevTime: number
    time = 0
    nextTime: number
    readonly maxLag = 500
    readonly lagSkip = 33
    readonly gap = 1000 / 240
    timeScale = 1
    progressMs = 0

    constructor(private readonly now: () => number) {
        this.startTime = now()
        this.prevTime = this.startTime
        this.nextTime = this.gap
    }

    update() {
        const elapsed = this.now() - this.prevTime
        if (elapsed > this.maxLag) this.startTime += elapsed - this.lagSkip
        this.prevTime += elapsed
        let time = this.prevTime - this.startTime
        const overlap = time - this.nextTime
        let delta = time - this.time * 1000
        if (overlap > 0) {
            time /= 1000
            this.time = time
            this.nextTime += overlap + (overlap >= this.gap ? 4 : this.gap - overlap)
        } else {
            delta = 0
        }
        if (delta > 0) this.progressMs += delta * this.timeScale
    }
}

describe("Phaser timing contracts mirrored by these tests", () => {
    it("Arcade World keeps a raw-ms accumulator consumed in steps scaled by timeScale", () => {
        const source = readFileSync(join(phaserRoot, "physics/arcade/World.js"), "utf8")
        expect(source).toContain("var msPerFrame = this._frameTimeMS * this.timeScale;")
        expect(source).toContain("this._elapsed += delta;")
        expect(source).toContain("while (this._elapsed >= msPerFrame)")
    })

    it("TweenManager measures its delta with Date.now against prevTime and startTime", () => {
        const source = readFileSync(join(phaserRoot, "tweens/TweenManager.js"), "utf8")
        expect(source).toContain("var elapsed = Date.now() - this.prevTime;")
        expect(source).toContain("this.prevTime += elapsed;")
        expect(source).toContain("var time = this.prevTime - this.startTime;")
    })
})

describe("physics across a speed change", () => {
    const VELOCITY = 120

    function run(frames: number[], switchAfter: number, nextSpeed: number, preserve: boolean) {
        const clock = new CombatClock()
        const world = new ArcadeStepMirror(VELOCITY)
        frames.forEach((frame, index) => {
            if (index === switchAfter) {
                clock.setSpeed(nextSpeed)
                if (preserve) applyPhysicsTimeScale(world, 1 / nextSpeed)
                else world.timeScale = 1 / nextSpeed
            }
            clock.advance(frame)
            world.update(frame)
        })
        return { clock, world }
    }

    it("does not replay the pending real time at the new speed (reviewer scenario)", () => {
        const frames = [7, 7, 7]
        const { clock, world } = run(frames, 2, 4, true)
        const step = world._frameTimeMS

        // Motion never runs ahead of the combat clock, and lags it by less than one physics step.
        const moved = (world.position / VELOCITY) * 1000
        expect(moved).toBeLessThanOrEqual(clock.nowMs + 1e-9)
        expect(clock.nowMs - moved).toBeLessThan(step)
        expect(world.simulatedMs).toBeCloseTo(clock.nowMs)

        // Without the conversion the same frames move a body well past the clock.
        const naive = run(frames, 2, 4, false)
        expect((naive.world.position / VELOCITY) * 1000 - naive.clock.nowMs).toBeGreaterThan(step)
    })

    it.each([60, 144])("keeps displacement on the combat clock through repeated changes at %s Hz", (hz) => {
        const frame = 1000 / hz
        const clock = new CombatClock()
        const world = new ArcadeStepMirror(VELOCITY)
        const speeds = [1, 4, 2, 1, 3]

        for (let i = 0; i < hz * 5; i++) {
            if (i % Math.round(hz / 3) === 0) {
                const speed = speeds[(i / Math.round(hz / 3)) % speeds.length]
                clock.setSpeed(speed)
                applyPhysicsTimeScale(world, 1 / speed)
            }
            clock.advance(frame)
            world.update(frame)
            expect(world.simulatedMs).toBeCloseTo(clock.nowMs, 6)
        }
    })

    it("rescales the pending fraction and ignores invalid scales", () => {
        expect(rescaleFixedStepRemainder(14, 1, 0.25)).toBeCloseTo(3.5)
        expect(rescaleFixedStepRemainder(3.5, 0.25, 1)).toBeCloseTo(14)
        expect(rescaleFixedStepRemainder(10, 0, 1)).toBe(10)
        expect(rescaleFixedStepRemainder(Number.NaN, 1, 2)).toBe(0)
        const world: { timeScale: number; _elapsed?: number } = { timeScale: 1 }
        applyPhysicsTimeScale(world, 0.5)
        expect(world).toEqual({ timeScale: 0.5 })
    })
})

describe("tweens across a pause", () => {
    const FRAME = 1000 / 144
    const PAUSE_MS = 300

    function scenario(compensate: boolean) {
        let wall = 1_000_000
        const now = () => wall
        const manager = new TweenManagerMirror(now)
        const clock = new CombatClock()
        const compensator = new TweenPauseCompensator(now)
        const frame = () => {
            wall += FRAME
            clock.advance(FRAME)
            manager.update()
        }

        for (let i = 0; i < 20; i++) frame()
        const before = { tween: manager.progressMs, clock: clock.nowMs }

        // Menu open: Phaser delivers no frames, the wall clock keeps going.
        if (compensate) compensator.suspend()
        wall += PAUSE_MS
        if (compensate) compensator.resume(manager)
        frame()

        return {
            tweenGain: manager.progressMs - before.tween,
            clockGain: clock.nowMs - before.clock,
        }
    }

    it("a resumed tween advances one frame, like the combat clock", () => {
        const { tweenGain, clockGain } = scenario(true)
        expect(Math.abs(tweenGain - clockGain)).toBeLessThanOrEqual(FRAME)
    })

    it("without compensation the tween would consume the paused interval", () => {
        const { tweenGain, clockGain } = scenario(false)
        expect(tweenGain - clockGain).toBeGreaterThan(PAUSE_MS / 2)
    })

    it("keeps tracking when a hidden tab becomes visible while the menu still pauses the game", () => {
        let wall = 0
        const compensator = new TweenPauseCompensator(() => wall)
        const manager = { startTime: 0, prevTime: 0 }

        compensator.suspend()
        wall += 100
        expect(compensator.resume(manager, true)).toBe(100)
        expect(compensator.isSuspended).toBe(true)
        wall += 50
        expect(compensator.resume(manager)).toBe(50)
        expect(manager).toEqual({ startTime: 150, prevTime: 150 })
        expect(compensator.isSuspended).toBe(false)
        expect(compensator.resume(manager)).toBe(0)
    })
})

import { EventEmitter } from "node:events"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { CombatClock } from "../../src/game/systems/CombatClock"
import { applyPhysicsTimeScale, pendingPhysicsMs, rescaleFixedStepRemainder } from "../../src/game/systems/PhysicsSpeedTransition"
import { TweenClockResync } from "../../src/game/systems/Performance/TweenClockResync"
import { ArcadeWorldMirror, TweenManagerMirror, type MirrorBody } from "../support/phaserTimingMirrors"

const phaserRoot = join(process.cwd(), "node_modules/phaser/src")

/** One moving body on the shared Arcade mirror (see support/phaserTimingMirrors). */
class ArcadeStepMirror extends ArcadeWorldMirror {
    private readonly body: MirrorBody

    constructor(readonly velocity: number) {
        super()
        this.body = this.addBody(velocity)
    }

    get position() {
        return this.body.position
    }
}

it("pendingPhysicsMs bounds the motion of the frame with the balance really pending, in simulated time", () => {
    // The balance counts whole, even when longer than a step at the current rate, and is converted by the game speed.
    expect(pendingPhysicsMs({ timeScale: 1, _elapsed: 16.4 }, 9, 8)).toBeCloseTo(25.4)
    expect(pendingPhysicsMs({ timeScale: 0.5, _elapsed: 4 }, 18, 8)).toBeCloseTo(26)
    expect(pendingPhysicsMs({ timeScale: 1, _elapsed: 0 }, 9, 8)).toBe(9)
    // No readable balance: the fallback stands in.
    expect(pendingPhysicsMs(undefined, 9, 8)).toBe(17)
    expect(pendingPhysicsMs({ timeScale: 1 }, 9, 8)).toBe(17)
})

describe("Phaser timing contracts mirrored by these tests", () => {
    it("Group.preUpdate updates active children with the time and delta the group receives", () => {
        const source = readFileSync(join(phaserRoot, "gameobjects/group/Group.js"), "utf8")
        expect(source).toContain("if (!this.runChildUpdate || this.children.size === 0)")
        expect(source).toContain("item.update(time, delta);")
    })

    it("UPDATE listeners run groups, then timers and tweens (registered on scene start), before physics", () => {
        const updateList = readFileSync(join(phaserRoot, "gameobjects/UpdateList.js"), "utf8")
        const clock = readFileSync(join(phaserRoot, "time/Clock.js"), "utf8")
        const tweens = readFileSync(join(phaserRoot, "tweens/TweenManager.js"), "utf8")
        const systems = readFileSync(join(phaserRoot, "scene/Systems.js"), "utf8")
        expect(updateList).toContain("eventEmitter.on(SceneEvents.UPDATE, this.sceneUpdate, this);")
        expect(clock).toContain("eventEmitter.on(SceneEvents.UPDATE, this.update, this);")
        expect(tweens).toContain("this.events.on(SceneEvents.UPDATE, this.update, this);")
        // PRE_UPDATE (combat clock) -> UPDATE (listeners) -> Scene.update (Game.update).
        expect(systems.indexOf("events.emit(Events.PRE_UPDATE, time, delta);")).toBeLessThan(systems.indexOf("events.emit(Events.UPDATE, time, delta);"))
        expect(systems.indexOf("events.emit(Events.UPDATE, time, delta);")).toBeLessThan(systems.indexOf("this.sceneUpdate.call(this.scene, time, delta);"))
    })

    it("Expo.easeOut used by Creature.dashTo matches the mirrored ease", () => {
        const source = readFileSync(join(phaserRoot, "math/easing/expo/Out.js"), "utf8")
        expect(source).toContain("return 1 - Math.pow(2, -10 * v);")
    })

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
            world.update(0, frame)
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
            world.update(0, frame)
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
        const gameEvents = new EventEmitter()
        // The scene's own tween clock resync (GRI-23), listening for the game's resume.
        if (compensate) new TweenClockResync(gameEvents as never, () => manager, now)
        const frame = () => {
            wall += FRAME
            clock.advance(FRAME)
            manager.update()
        }

        for (let i = 0; i < 20; i++) frame()
        const before = { tween: manager.progressMs, clock: clock.nowMs }

        // Menu open: Phaser delivers no frames, the wall clock keeps going.
        wall += PAUSE_MS
        gameEvents.emit("resume")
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

    it("without the resync the tween would consume the paused interval", () => {
        const { tweenGain, clockGain } = scenario(false)
        expect(tweenGain - clockGain).toBeGreaterThan(PAUSE_MS / 2)
    })

    it("also excludes the hidden-tab interval when the tab becomes visible", () => {
        let wall = 0
        const gameEvents = new EventEmitter()
        const manager = { startTime: 0, prevTime: 0 }
        new TweenClockResync(gameEvents as never, () => manager, () => wall)

        wall += 100
        gameEvents.emit("visible")

        expect(manager).toEqual({ startTime: 100, prevTime: 100 })
    })
})

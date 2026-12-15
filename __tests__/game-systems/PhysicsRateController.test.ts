import { describe, expect, it, vi } from "vitest"
import { DEFAULT_PHYSICS_HZ, MAX_PHYSICS_HZ, MIN_PHYSICS_HZ } from "../../src/game/systems/Performance/FramePacing"
import {
    GAME_PAUSE_EVENTS,
    GAME_POST_STEP_EVENT,
    PhysicsRateController,
    physicsRateFor,
    SCENE_DESTROY_EVENT,
    SCENE_SHUTDOWN_EVENT,
} from "../../src/game/systems/Performance/PhysicsRateController"
import { defaultRefreshRateEstimatorOptions, RefreshRateEstimator } from "../../src/game/systems/Performance/RefreshRateEstimator"

type Fn = (...args: never[]) => void

class FakeEmitter {
    private readonly map = new Map<string, Fn[]>()

    on(event: string, fn: Fn) {
        this.map.set(event, [...(this.map.get(event) ?? []), fn])
        return this
    }

    once(event: string, fn: Fn) {
        const wrapper = ((...args: never[]) => {
            this.off(event, wrapper)
            fn(...args)
        }) as Fn & { original?: Fn }
        wrapper.original = fn
        return this.on(event, wrapper)
    }

    off(event: string, fn?: Fn) {
        this.map.set(
            event,
            (this.map.get(event) ?? []).filter((entry) => entry !== fn && (entry as Fn & { original?: Fn }).original !== fn)
        )
        return this
    }

    emit(event: string, ...args: never[]) {
        for (const fn of [...(this.map.get(event) ?? [])]) fn(...args)
    }

    total() {
        let count = 0
        for (const list of this.map.values()) count += list.length
        return count
    }
}

function makeHost() {
    const gameEvents = new FakeEmitter()
    const loop = { rawDelta: 0 }
    const world = {
        fps: DEFAULT_PHYSICS_HZ,
        setFPS: vi.fn(function (this: { fps: number }, hz: number) {
            world.fps = hz
        }),
    }
    return { gameEvents, loop, world }
}

const windowFrames = defaultRefreshRateEstimatorOptions.warmupFrames + defaultRefreshRateEstimatorOptions.window

function runFrames(host: ReturnType<typeof makeHost>, hz: number, frames: number) {
    for (let index = 0; index < frames; index++) {
        host.loop.rawDelta = 1000 / hz
        host.gameEvents.emit(GAME_POST_STEP_EVENT)
    }
}

describe("physicsRateFor", () => {
    it("uses the default rate until the display rate is known and clamps the result", () => {
        expect(physicsRateFor(null)).toBe(DEFAULT_PHYSICS_HZ)
        expect(physicsRateFor(144)).toBe(144)
        expect(physicsRateFor(MAX_PHYSICS_HZ * 2)).toBe(MAX_PHYSICS_HZ)
        expect(physicsRateFor(MIN_PHYSICS_HZ / 2)).toBe(MIN_PHYSICS_HZ)
    })
})

describe("PhysicsRateController", () => {
    it("applies the measured display rate once, only when it changes", () => {
        const host = makeHost()
        const controller = new PhysicsRateController(host)
        expect(host.world.setFPS).not.toHaveBeenCalled()

        runFrames(host, 144, windowFrames)
        expect(host.world.setFPS).toHaveBeenCalledTimes(1)
        expect(host.world.fps).toBe(144)
        expect(controller.refreshHz).toBe(144)
        expect(controller.physicsHz).toBe(144)

        // Same rate, more windows: nothing to apply.
        runFrames(host, 144, defaultRefreshRateEstimatorOptions.window * 4)
        expect(host.world.setFPS).toHaveBeenCalledTimes(1)
    })

    it.each(GAME_PAUSE_EVENTS)("restarts the window on %s so the gap never becomes a rate", (event) => {
        const host = makeHost()
        new PhysicsRateController(host)
        runFrames(host, 144, windowFrames)
        host.world.setFPS.mockClear()

        host.gameEvents.emit(event)
        // The browser ramps up after coming back: those first frames look like a slower
        // display. Exactly enough of them to confirm a new rate if they were counted.
        const { window: windowSize, confirmations } = defaultRefreshRateEstimatorOptions
        runFrames(host, 60, windowSize * confirmations)

        expect(host.world.setFPS).not.toHaveBeenCalled()
        expect(host.world.fps).toBe(144)
    })

    it("starts a restarted scene at the rate already measured by the shared estimator", () => {
        const estimator = new RefreshRateEstimator()
        const first = makeHost()
        const measuring = new PhysicsRateController(first, estimator)
        runFrames(first, 144, windowFrames)
        measuring.dispose()

        // New scene, new physics world at the default step.
        const second = makeHost()
        new PhysicsRateController(second, estimator)
        expect(second.world.fps).toBe(144)
    })

    it("removes every listener on dispose and does not accumulate across restarts", () => {
        const host = makeHost()
        const baseline = host.gameEvents.total()

        for (let cycle = 0; cycle < 5; cycle++) {
            const lifecycle = new FakeEmitter()
            const controller = new PhysicsRateController(host)
            controller.bindLifecycle(lifecycle)
            expect(host.gameEvents.total()).toBeGreaterThan(baseline)

            lifecycle.emit(cycle % 2 === 0 ? SCENE_SHUTDOWN_EVENT : SCENE_DESTROY_EVENT)
            expect(controller.isInstalled).toBe(false)
            expect(host.gameEvents.total()).toBe(baseline)
            // Both lifecycle subscriptions go away together.
            expect(lifecycle.total()).toBe(0)
        }
    })

    it("stops measuring after dispose", () => {
        const host = makeHost()
        const controller = new PhysicsRateController(host)
        controller.dispose()
        runFrames(host, 144, windowFrames)
        expect(host.world.setFPS).not.toHaveBeenCalled()
    })
})

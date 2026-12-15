import { afterEach, describe, expect, it, vi } from "vitest"
import {
    defaultPerformanceMonitorOptions,
    GAME_POST_RENDER_EVENT,
    GAME_POST_STEP_EVENT,
    GAME_PRE_RENDER_EVENT,
    GAME_PRE_STEP_EVENT,
    PerformanceMonitor,
    PerformanceMonitorHost,
} from "../../src/game/systems/Performance/PerformanceMonitor"
import { measured, metricNumber, ResourceCounts } from "../../src/game/systems/Performance/PerformanceMetrics"
import {
    PhysicsTimingDispatcher,
    SCENE_DESTROY_EVENT,
    SCENE_POST_UPDATE_EVENT,
    SCENE_SHUTDOWN_EVENT,
    SCENE_UPDATE_EVENT,
} from "../../src/game/systems/Performance/PhysicsTimingDispatcher"

type Fn = (...args: never[]) => void

/** Minimal ordered event emitter matching the parts of Phaser's emitter in use. */
class FakeEmitter {
    private readonly map = new Map<string, Array<{ fn: Fn; context?: unknown; once?: boolean }>>()

    on(event: string, fn: Fn, context?: unknown) {
        const list = this.map.get(event) ?? []
        list.push({ fn, context })
        this.map.set(event, list)
        return this
    }

    once(event: string, fn: Fn, context?: unknown) {
        const list = this.map.get(event) ?? []
        list.push({ fn, context, once: true })
        this.map.set(event, list)
        return this
    }

    off(event: string, fn?: Fn, context?: unknown) {
        const list = this.map.get(event) ?? []
        this.map.set(
            event,
            list.filter((entry) => !(entry.fn === fn && (context === undefined || entry.context === context)))
        )
        return this
    }

    emit(event: string, ...args: unknown[]) {
        const entries = [...(this.map.get(event) ?? [])]
        this.map.set(
            event,
            (this.map.get(event) ?? []).filter((entry) => !entry.once)
        )
        for (const entry of entries) (entry.fn as (...a: unknown[]) => void).apply(entry.context, args)
    }

    listeners(event: string): Function[] {
        return (this.map.get(event) ?? []).map((entry) => entry.fn)
    }

    listenerCount(event: string) {
        return this.map.get(event)?.length ?? 0
    }

    total() {
        let count = 0
        for (const list of this.map.values()) count += list.length
        return count
    }
}

const counts = (): ResourceCounts => {
    const one = measured(1)
    return {
        creatures: one,
        playerCreatures: one,
        enemyCreatures: one,
        projectiles: one,
        displayObjects: one,
        updateListObjects: one,
        physicsBodies: one,
        colliders: one,
        timers: one,
        tweens: one,
        preUpdateListeners: one,
        updateListeners: one,
        postUpdateListeners: one,
        eventBusListeners: one,
        sceneEventListeners: one,
        creatureListeners: one,
        modifierScopes: one,
        lights: one,
        dynamicLights: one,
        postFxObjects: one,
        particleEmitters: one,
        aliveParticles: one,
        textures: one,
        inventoryItems: one,
    }
}

function makeHost() {
    const gameEvents = new FakeEmitter()
    const clock = { now: 0 }
    const collectCounts = vi.fn(counts)
    const host: PerformanceMonitorHost = {
        gameEvents,
        loop: { rawDelta: 16, actualFps: 60 },
        collectCounts,
        collectTextureSources: () => [{ width: 2, height: 2 }],
        readState: () => ({ gameState: "idle", gameSpeed: 1 }),
        performance: {},
        now: () => clock.now,
    }
    return { host, gameEvents, clock, collectCounts }
}

/** Run one frame through the four game-loop events. */
function frame(events: FakeEmitter, clock: { now: number }, stepMs = 2, renderMs = 3, frameMs = 16) {
    events.emit(GAME_PRE_STEP_EVENT)
    clock.now += stepMs
    events.emit(GAME_POST_STEP_EVENT)
    events.emit(GAME_PRE_RENDER_EVENT)
    clock.now += renderMs
    events.emit(GAME_POST_RENDER_EVENT)
    clock.now += frameMs - stepMs - renderMs
}

afterEach(() => {
    vi.restoreAllMocks()
})

describe("PerformanceMonitor", () => {
    it("is disabled by default and registers nothing", () => {
        const { host, gameEvents, collectCounts } = makeHost()
        const monitor = new PerformanceMonitor(host)

        expect(monitor.isEnabled).toBe(false)
        expect(monitor.getState()).toEqual({ enabled: false, snapshot: null })
        expect(gameEvents.total()).toBe(0)
        expect(collectCounts).not.toHaveBeenCalled()
    })

    it("returns to the initial listener count after repeated enable/disable cycles", () => {
        const { host, gameEvents } = makeHost()
        const monitor = new PerformanceMonitor(host)
        const initial = gameEvents.total()

        for (let cycle = 0; cycle < 5; cycle++) {
            monitor.enable()
            expect(gameEvents.total()).toBeGreaterThan(initial)
            monitor.disable()
            expect(gameEvents.total()).toBe(initial)
        }
    })

    it("does not duplicate listeners when enabled twice", () => {
        const { host, gameEvents } = makeHost()
        const monitor = new PerformanceMonitor(host)

        monitor.enable()
        const afterFirst = gameEvents.total()
        monitor.enable()

        expect(gameEvents.total()).toBe(afterFirst)
    })

    it("removes everything on dispose and cannot be re-enabled", () => {
        const { host, gameEvents } = makeHost()
        const monitor = new PerformanceMonitor(host)
        const listener = vi.fn()
        monitor.subscribe(listener)

        monitor.enable()
        monitor.dispose()
        monitor.dispose()
        listener.mockClear()
        monitor.enable()

        expect(gameEvents.total()).toBe(0)
        expect(monitor.isEnabled).toBe(false)
        expect(listener).not.toHaveBeenCalled()
    })

    it("stops collecting once disabled", () => {
        const { host, gameEvents, clock, collectCounts } = makeHost()
        const monitor = new PerformanceMonitor(host)

        monitor.enable()
        monitor.disable()
        collectCounts.mockClear()
        for (let index = 0; index < 10; index++) {
            clock.now += defaultPerformanceMonitorOptions.sampleIntervalMs
            frame(gameEvents, clock)
        }

        expect(collectCounts).not.toHaveBeenCalled()
        expect(monitor.getState().snapshot).toBeNull()
    })

    it("never logs to the console", () => {
        const log = vi.spyOn(console, "log")
        const warn = vi.spyOn(console, "warn")
        const { host, gameEvents, clock } = makeHost()
        const monitor = new PerformanceMonitor(host)

        monitor.enable()
        for (let index = 0; index < 100; index++) frame(gameEvents, clock)
        monitor.disable()

        expect(log).not.toHaveBeenCalled()
        expect(warn).not.toHaveBeenCalled()
    })

    it("publishes snapshots at most once per sampling interval", () => {
        const { host, gameEvents, clock } = makeHost()
        const options = { frameCapacity: 32, sampleIntervalMs: 100 }
        const monitor = new PerformanceMonitor(host, options)
        const listener = vi.fn()
        monitor.subscribe(listener)
        monitor.enable()
        listener.mockClear()

        const frames = 40
        for (let index = 0; index < frames; index++) frame(gameEvents, clock)

        const elapsed = clock.now
        const maxPublications = Math.ceil(elapsed / options.sampleIntervalMs) + 1
        expect(listener.mock.calls.length).toBeGreaterThan(0)
        expect(listener.mock.calls.length).toBeLessThanOrEqual(maxPublications)
        expect(listener.mock.calls.length).toBeLessThan(frames)
    })

    it("separates step and render timings and keeps the frame window bounded", () => {
        const { host, gameEvents, clock } = makeHost()
        const options = { frameCapacity: 8, sampleIntervalMs: 1 }
        const monitor = new PerformanceMonitor(host, options)
        monitor.enable()

        for (let index = 0; index < 20; index++) frame(gameEvents, clock, 2, 5)
        const snapshot = monitor.capture()

        expect(snapshot.frame.samples).toBe(options.frameCapacity)
        expect(metricNumber(snapshot.phases.logic.average)).toBeCloseTo(2)
        expect(metricNumber(snapshot.phases.renderCpu.average)).toBeCloseTo(5)
        expect(snapshot.phases.gpu.status).toBe("unavailable")
        expect(snapshot.phases.physics.average.status).toBe("unavailable")
        expect(snapshot.memory.textureRgbaBytes.status).toBe("estimated")
        expect(snapshot.memory.heapUsedBytes.status).toBe("unavailable")
    })

    it("measures the raw frame interval so smoothing cannot hide a stutter", () => {
        const { host, gameEvents, clock } = makeHost()
        const loop = { rawDelta: 16, delta: 16, actualFps: 60 }
        const monitor = new PerformanceMonitor({ ...host, loop }, { frameCapacity: 64, sampleIntervalMs: 1 })
        monitor.enable()

        const spike = 250
        for (let index = 0; index < 40; index++) {
            // Phaser's smoothStep keeps `delta` normal while `rawDelta` carries the real pause.
            loop.rawDelta = index === 20 ? spike : 16
            loop.delta = 16
            frame(gameEvents, clock)
        }

        const snapshot = monitor.capture()
        expect(metricNumber(snapshot.frame.max)).toBe(spike)
        expect(metricNumber(snapshot.frame.average)).toBeGreaterThan(16)
    })

    it("reports frame metrics unavailable before any frame was sampled", () => {
        const { host } = makeHost()
        const snapshot = new PerformanceMonitor(host).capture()

        expect(snapshot.frame.fps.status).toBe("unavailable")
        expect(snapshot.frame.p99.status).toBe("unavailable")
    })
})

describe("PhysicsTimingDispatcher", () => {
    function makeScene() {
        const events = new FakeEmitter()
        const world = {
            update: vi.fn(function (this: unknown, _time: number, _delta: number) {}),
            postUpdate: vi.fn(),
        }
        const physics = {
            world,
            disableUpdate: vi.fn(() => {
                events.off(SCENE_UPDATE_EVENT, world.update as Fn, world)
            }),
        }
        // Arcade registers its listeners when the scene starts.
        events.on(SCENE_UPDATE_EVENT, world.update as Fn, world)
        events.on(SCENE_POST_UPDATE_EVENT, world.postUpdate as Fn, world)
        return { events, world, physics }
    }

    it("takes Arcade's place in the queue and always forwards to the world", () => {
        const { events, world, physics } = makeScene()
        const dispatcher = new PhysicsTimingDispatcher(events, physics, () => 0)

        expect(dispatcher.orderPreserved).toBe(true)
        expect(events.listenerCount(SCENE_UPDATE_EVENT)).toBe(1)
        expect(events.listenerCount(SCENE_POST_UPDATE_EVENT)).toBe(1)

        events.emit(SCENE_UPDATE_EVENT, 100, 16)
        events.emit(SCENE_POST_UPDATE_EVENT)

        expect(world.update).toHaveBeenCalledWith(100, 16)
        expect(world.update.mock.contexts[0]).toBe(world)
        expect(world.postUpdate).toHaveBeenCalledOnce()
    })

    it("only reads the clock while timing is enabled", () => {
        const { events, physics } = makeScene()
        const now = vi.fn(() => 0)
        const dispatcher = new PhysicsTimingDispatcher(events, physics, now)

        events.emit(SCENE_UPDATE_EVENT, 0, 16)
        events.emit(SCENE_POST_UPDATE_EVENT)
        expect(now).not.toHaveBeenCalled()
        expect(dispatcher.takeFrameTime()).toBe(0)

        let clock = 0
        now.mockImplementation(() => (clock += 3))
        dispatcher.setTiming(true)
        events.emit(SCENE_UPDATE_EVENT, 0, 16)
        events.emit(SCENE_POST_UPDATE_EVENT)

        expect(dispatcher.takeFrameTime()).toBeGreaterThan(0)
        expect(dispatcher.takeFrameTime()).toBe(0)
    })

    it("reports when it could not take the last slot of the queue", () => {
        const { events, physics } = makeScene()
        events.on(SCENE_UPDATE_EVENT, () => {})

        expect(new PhysicsTimingDispatcher(events, physics, () => 0).orderPreserved).toBe(false)
    })

    it("removes its own listeners on uninstall", () => {
        const { events, world, physics } = makeScene()
        const dispatcher = new PhysicsTimingDispatcher(events, physics, () => 0)

        dispatcher.uninstall()
        dispatcher.uninstall()
        events.emit(SCENE_UPDATE_EVENT, 0, 16)

        expect(events.listenerCount(SCENE_UPDATE_EVENT)).toBe(0)
        expect(events.listenerCount(SCENE_POST_UPDATE_EVENT)).toBe(0)
        expect(world.update).not.toHaveBeenCalled()
    })

    it("removes both lifecycle subscriptions on shutdown across restart cycles", () => {
        const lifecycle = new FakeEmitter()

        for (let cycle = 0; cycle < 4; cycle++) {
            // Arcade re-registers on every scene start; the scene installs a new dispatcher.
            const { events, physics } = makeScene()
            const dispatcher = new PhysicsTimingDispatcher(events, physics, () => 0)
            const uninstalled = vi.fn()
            dispatcher.bindLifecycle(lifecycle, uninstalled)

            lifecycle.emit(SCENE_SHUTDOWN_EVENT)

            expect(uninstalled).toHaveBeenCalledOnce()
            expect(dispatcher.isInstalled).toBe(false)
            expect(lifecycle.listenerCount(SCENE_SHUTDOWN_EVENT)).toBe(0)
            expect(lifecycle.listenerCount(SCENE_DESTROY_EVENT)).toBe(0)
        }
    })

    it("uninstalls once when the scene is destroyed without a shutdown", () => {
        const lifecycle = new FakeEmitter()
        const { events, physics } = makeScene()
        const dispatcher = new PhysicsTimingDispatcher(events, physics, () => 0)
        const uninstalled = vi.fn()
        dispatcher.bindLifecycle(lifecycle, uninstalled)

        lifecycle.emit(SCENE_DESTROY_EVENT)
        lifecycle.emit(SCENE_SHUTDOWN_EVENT)

        expect(uninstalled).toHaveBeenCalledOnce()
        expect(lifecycle.total()).toBe(0)
    })

    it("feeds physics time into the monitor while enabled", () => {
        const scene = makeScene()
        let physicsClock = 0
        const dispatcher = new PhysicsTimingDispatcher(scene.events, scene.physics, () => (physicsClock += 1))
        const { host, gameEvents, clock } = makeHost()
        const monitor = new PerformanceMonitor({ ...host, physicsTiming: dispatcher })

        monitor.enable()
        expect(dispatcher.isTiming).toBe(true)
        gameEvents.emit(GAME_PRE_STEP_EVENT)
        scene.events.emit(SCENE_UPDATE_EVENT, 0, 16)
        scene.events.emit(SCENE_POST_UPDATE_EVENT)
        gameEvents.emit(GAME_POST_STEP_EVENT)
        frame(gameEvents, clock)

        expect(monitor.capture().phases.physics.average.status).toBe("measured")
        monitor.disable()
        expect(dispatcher.isTiming).toBe(false)
    })
})

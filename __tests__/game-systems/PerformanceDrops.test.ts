import { describe, expect, it } from "vitest"
import { droppedFrameThresholdMs, frameBudgetMs } from "../../src/game/systems/Performance/FramePacing"
import { FrameSampleBuffer } from "../../src/game/systems/Performance/FrameSampleBuffer"
import { PhysicsRateController } from "../../src/game/systems/Performance/PhysicsRateController"
import {
    applyDeclaredRefreshRateInput,
    MAX_DECLARED_REFRESH_HZ,
    MIN_DECLARED_REFRESH_HZ,
    parseDeclaredRefreshRate,
} from "../../src/ui/DebugMenu/performanceFormat"
import { defaultRefreshRateEstimatorOptions } from "../../src/game/systems/Performance/RefreshRateEstimator"
import { measured, metricNumber, ResourceCounts } from "../../src/game/systems/Performance/PerformanceMetrics"
import {
    GAME_POST_RENDER_EVENT,
    GAME_POST_STEP_EVENT,
    GAME_PRE_RENDER_EVENT,
    PacingSourceLike,
    PerformanceMonitor,
    PerformanceMonitorHost,
} from "../../src/game/systems/Performance/PerformanceMonitor"

type Fn = (...args: never[]) => void

class FakeEmitter {
    private readonly map = new Map<string, Fn[]>()
    on(event: string, fn: Fn) {
        this.map.set(event, [...(this.map.get(event) ?? []), fn])
        return this
    }
    off(event: string, fn?: Fn) {
        this.map.set(event, (this.map.get(event) ?? []).filter((entry) => entry !== fn))
        return this
    }
    emit(event: string) {
        for (const fn of [...(this.map.get(event) ?? [])]) fn()
    }
}

const counts = (): ResourceCounts => {
    const one = measured(1)
    const keys = [
        "creatures", "playerCreatures", "enemyCreatures", "projectiles", "displayObjects", "updateListObjects", "physicsBodies", "colliders",
        "timers", "tweens", "preUpdateListeners", "updateListeners", "postUpdateListeners", "eventBusListeners", "lights", "textures", "inventoryItems",
    ] as const
    return Object.fromEntries(keys.map((key) => [key, one])) as unknown as ResourceCounts
}

function makeMonitor(pacing?: PacingSourceLike) {
    const gameEvents = new FakeEmitter()
    const loop = { rawDelta: 0, actualFps: 0 }
    let now = 0
    const host: PerformanceMonitorHost = {
        gameEvents,
        loop,
        pacing: pacing ? () => pacing : undefined,
        collectCounts: counts,
        collectTextureSources: () => [],
        readState: () => ({ gameState: "idle", gameSpeed: 1 }),
        now: () => now,
    }
    const monitor = new PerformanceMonitor(host, { frameCapacity: 32, sampleIntervalMs: 1_000_000 })
    const frame = (intervalMs: number) => {
        loop.rawDelta = intervalMs
        gameEvents.emit(GAME_PRE_RENDER_EVENT)
        now += intervalMs
        gameEvents.emit(GAME_POST_RENDER_EVENT)
    }
    return { monitor, frame }
}

describe("FrameSampleBuffer.countAbove", () => {
    it("counts only samples strictly above the threshold in the window", () => {
        const buffer = new FrameSampleBuffer(4)
        for (const value of [1, 5, 9, 5, 12]) buffer.push(value)
        // Oldest sample (1) was overwritten: window is 5, 9, 5, 12.
        expect(buffer.countAbove(5)).toBe(2)
        buffer.clear()
        expect(buffer.countAbove(0)).toBe(0)
    })
})

describe("PerformanceMonitor pacing", () => {
    it("reports budget and dropped frames from the estimated refresh rate and raw intervals", () => {
        const hz = 144
        const { monitor, frame } = makeMonitor({ refreshHz: hz, referenceHz: hz, physicsHz: hz })
        monitor.enable()

        const slow = droppedFrameThresholdMs(hz) + 1
        const fast = frameBudgetMs(hz)
        const pattern = [fast, fast, slow, fast]
        for (let index = 0; index < 16; index++) frame(pattern[index % pattern.length])

        const { pacing } = monitor.capture()
        expect(metricNumber(pacing.refreshRate)).toBe(hz)
        expect(metricNumber(pacing.budget)).toBeCloseTo(frameBudgetMs(hz))
        expect(metricNumber(pacing.droppedFrames)).toBe(4)
        expect(metricNumber(pacing.droppedRatio)).toBeCloseTo(4 / 16)
        expect(metricNumber(pacing.physicsRate)).toBe(hz)
    })

    it("uses the threshold of the reported rate (the same frame is a drop at 144 Hz, not at 60 Hz)", () => {
        const interval = (droppedFrameThresholdMs(144) + droppedFrameThresholdMs(60)) / 2
        for (const [hz, dropped] of [[144, 1], [60, 0]] as const) {
            const { monitor, frame } = makeMonitor({ refreshHz: hz, referenceHz: hz, physicsHz: hz })
            monitor.enable()
            frame(interval)
            expect(metricNumber(monitor.capture().pacing.droppedFrames)).toBe(dropped)
        }
    })

    it("clears dropped frames with the frame window", () => {
        const { monitor, frame } = makeMonitor({ refreshHz: 144, referenceHz: 144, physicsHz: 144 })
        monitor.enable()
        frame(droppedFrameThresholdMs(144) * 2)
        monitor.resetFrameWindow()
        expect(monitor.capture().pacing.droppedFrames.status).toBe("unavailable")
    })

    it("reports unavailable instead of guessing while the rate is unknown or there is no controller", () => {
        const measuring = makeMonitor({ refreshHz: null, referenceHz: null, physicsHz: 60 })
        measuring.monitor.enable()
        measuring.frame(10)
        const pacing = measuring.monitor.capture().pacing
        expect(pacing.refreshRate.status).toBe("unavailable")
        expect(pacing.droppedFrames.status).toBe("unavailable")
        expect(metricNumber(pacing.physicsRate)).toBe(60)

        const none = makeMonitor()
        none.monitor.enable()
        expect(none.monitor.capture().pacing.physicsRate.status).toBe("unavailable")
    })

    it("keeps counting drops when the game sustains every other refresh (reference stays the display rate)", () => {
        const gameEvents = new FakeEmitter()
        const loop = { rawDelta: 0, actualFps: 0 }
        const world = { fps: 60, setFPS: (hz: number) => void (world.fps = hz) }
        const controller = new PhysicsRateController({ gameEvents, loop, world })
        let now = 0
        const monitor = new PerformanceMonitor(
            {
                gameEvents,
                loop,
                pacing: () => controller,
                collectCounts: counts,
                collectTextureSources: () => [],
                readState: () => ({ gameState: "fighting", gameSpeed: 1 }),
                now: () => now,
            },
            { frameCapacity: 64, sampleIntervalMs: 1_000_000 }
        )
        const frame = (intervalMs: number) => {
            loop.rawDelta = intervalMs
            gameEvents.emit(GAME_POST_STEP_EVENT)
            gameEvents.emit(GAME_PRE_RENDER_EVENT)
            now += intervalMs
            gameEvents.emit(GAME_POST_RENDER_EVENT)
        }
        const { warmupFrames, window: windowSize, confirmations } = defaultRefreshRateEstimatorOptions
        const display = 144

        // The display rate is confirmed while the game keeps up.
        for (let index = 0; index < warmupFrames + windowSize; index++) frame(frameBudgetMs(display))
        expect(controller.referenceHz).toBe(display)

        // Then it sustains one frame every two refreshes: the delivered cadence drops...
        monitor.enable()
        for (let index = 0; index < windowSize * (confirmations + 1); index++) frame(frameBudgetMs(display) * 2)
        expect(controller.refreshHz).toBeLessThan(display)

        // ...but budget and drops stay measured against the display, so every frame is a drop.
        const { pacing, frame: frameMetrics } = monitor.capture()
        expect(metricNumber(pacing.refreshRate)).toBe(display)
        expect(metricNumber(pacing.cadence)).toBe(controller.refreshHz)
        expect(metricNumber(pacing.budget)).toBeCloseTo(frameBudgetMs(display))
        expect(metricNumber(pacing.droppedFrames)).toBe(frameMetrics.samples)
        expect(metricNumber(pacing.droppedRatio)).toBe(1)
    })

    it("counts drops in a session that starts and stays at every other refresh when the monitor rate is declared", () => {
        const display = 144
        const gameEvents = new FakeEmitter()
        const loop = { rawDelta: 0, actualFps: 0 }
        const world = { fps: 60, setFPS: (hz: number) => void (world.fps = hz) }
        const controller = new PhysicsRateController({ gameEvents, loop, world })
        let now = 0
        const monitor = new PerformanceMonitor(
            {
                gameEvents,
                loop,
                pacing: () => controller,
                collectCounts: counts,
                collectTextureSources: () => [],
                readState: () => ({ gameState: "idle", gameSpeed: 1 }),
                now: () => now,
            },
            { frameCapacity: 64, sampleIntervalMs: 1_000_000 }
        )
        const frame = (intervalMs: number) => {
            loop.rawDelta = intervalMs
            gameEvents.emit(GAME_POST_STEP_EVENT)
            gameEvents.emit(GAME_PRE_RENDER_EVENT)
            now += intervalMs
            gameEvents.emit(GAME_POST_RENDER_EVENT)
        }
        const { warmupFrames, window: windowSize, confirmations } = defaultRefreshRateEstimatorOptions

        // From the very first frame the game only delivers every other refresh.
        monitor.enable()
        for (let index = 0; index < warmupFrames + windowSize * (confirmations + 1); index++) frame(frameBudgetMs(display) * 2)

        // Observed only: the session never reached the display rate, so the reference is the slow
        // cadence itself and the drops are hidden. The panel says where the reference comes from.
        const observed = monitor.capture().pacing
        expect(metricNumber(observed.refreshRate)).toBeLessThan(display)
        expect(observed.refreshRate.status).toBe("estimated")
        expect(metricNumber(observed.droppedFrames)).toBe(0)

        // Declared monitor rate: every delivered frame is a drop against its budget.
        monitor.setDeclaredReferenceHz(display)
        const declared = monitor.capture()
        expect(metricNumber(declared.pacing.refreshRate)).toBe(display)
        expect(declared.pacing.refreshRate.status).toBe("measured")
        expect(metricNumber(declared.pacing.budget)).toBeCloseTo(frameBudgetMs(display))
        expect(metricNumber(declared.pacing.droppedFrames)).toBe(declared.frame.samples)
        expect(metricNumber(declared.pacing.droppedRatio)).toBe(1)
        // The delivered cadence is still reported separately.
        expect(metricNumber(declared.pacing.cadence)).toBe(controller.refreshHz)

        // Clearing it goes back to the observed reference; invalid values are ignored.
        monitor.setDeclaredReferenceHz(Number.NaN)
        expect(monitor.declaredReferenceHz).toBeNull()
        monitor.setDeclaredReferenceHz(display)
        monitor.setDeclaredReferenceHz(null)
        expect(metricNumber(monitor.capture().pacing.droppedFrames)).toBe(0)
    })

    it("uses a declared monitor rate even without a physics rate controller", () => {
        const { monitor, frame } = makeMonitor()
        monitor.enable()
        monitor.setDeclaredReferenceHz(144)
        frame(frameBudgetMs(144) * 2)
        frame(frameBudgetMs(144))
        const { pacing } = monitor.capture()
        expect(metricNumber(pacing.droppedFrames)).toBe(1)
        expect(pacing.physicsRate.status).toBe("unavailable")
    })

    it("lets the debug panel declare the monitor rate", async () => {
        const { readFileSync } = await import("node:fs")
        const panel = readFileSync("src/ui/DebugMenu/PerformancePanel.tsx", "utf8")
        // The field goes through the tested input path, with the whole text (no character stripping).
        expect(panel).toContain("applyDeclaredRefreshRateInput(next, game.performanceMonitor)")
        expect(panel).toContain("onChange={(ev) => apply(ev.target.value)}")
        const input = panel.slice(panel.indexOf("const ReferenceRateInput"), panel.indexOf("const SnapshotView"))
        expect(input).not.toContain("replace(")
        expect(panel).toContain("<ReferenceRateInput game={game} />")
    })

    describe("monitor Hz input", () => {
        const reference = (text: string, monitor = makeMonitor({ refreshHz: null, referenceHz: null, physicsHz: 60 }).monitor) => {
            const result = applyDeclaredRefreshRateInput(text, monitor)
            return { result, monitor, pacing: monitor.capture().pacing }
        }

        it.each(["143.98", "143,98", " 143.98 "])("keeps the decimals of %j, so the budget matches the monitor", (text) => {
            const { result, monitor, pacing } = reference(text)
            expect(result).toEqual({ kind: "declared", hz: 143.98 })
            expect(monitor.declaredReferenceHz).toBe(143.98)
            expect(metricNumber(pacing.budget)).toBeCloseTo(frameBudgetMs(143.98))
        })

        it("a normal frame at the declared rate is not a drop", () => {
            const { monitor, frame } = makeMonitor({ refreshHz: null, referenceHz: null, physicsHz: 60 })
            monitor.enable()
            applyDeclaredRefreshRateInput("143.98", monitor)
            for (let index = 0; index < 10; index++) frame(frameBudgetMs(143.98))
            expect(metricNumber(monitor.capture().pacing.droppedFrames)).toBe(0)
        })

        it.each(["14398", "143.98.1", "abc", "144hz", "-144", "0", "1e3"])("rejects %j and keeps the current reference", (text) => {
            const { monitor } = makeMonitor({ refreshHz: null, referenceHz: null, physicsHz: 60 })
            applyDeclaredRefreshRateInput("144", monitor)

            const { result, pacing } = reference(text, monitor)
            expect(result.kind).toBe("invalid")
            expect(monitor.declaredReferenceHz).toBe(144)
            expect(metricNumber(pacing.budget)).toBeCloseTo(frameBudgetMs(144))
        })

        it("accepts the whole range of real displays and clears to the observed reference when empty", () => {
            expect(parseDeclaredRefreshRate(String(MIN_DECLARED_REFRESH_HZ)).kind).toBe("declared")
            expect(parseDeclaredRefreshRate(String(MAX_DECLARED_REFRESH_HZ)).kind).toBe("declared")
            expect(parseDeclaredRefreshRate(String(MAX_DECLARED_REFRESH_HZ + 1)).kind).toBe("invalid")

            const { monitor } = makeMonitor({ refreshHz: null, referenceHz: null, physicsHz: 60 })
            applyDeclaredRefreshRateInput("144", monitor)
            expect(reference("", monitor).result).toEqual({ kind: "observed" })
            expect(monitor.declaredReferenceHz).toBeNull()
        })
    })

    it("shows the pacing rows in the debug panel", async () => {
        const { readFileSync } = await import("node:fs")
        const panel = readFileSync("src/ui/DebugMenu/PerformancePanel.tsx", "utf8")
        for (const field of ["pacing.refreshRate", "pacing.cadence", "pacing.budget", "pacing.droppedFrames", "pacing.droppedRatio", "pacing.physicsRate"]) {
            expect(panel).toContain(field)
        }
    })
})

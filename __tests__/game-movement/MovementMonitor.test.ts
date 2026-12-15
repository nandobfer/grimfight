import { describe, expect, it } from "vitest"
import { GAME_POST_RENDER_EVENT, PerformanceMonitor, PerformanceMonitorHost } from "../../src/game/systems/Performance/PerformanceMonitor"
import { measured, metricNumber, MovementCounterTotals, ResourceCounts } from "../../src/game/systems/Performance/PerformanceMetrics"

type Fn = (...args: never[]) => void

function host(totals?: MovementCounterTotals) {
    const listeners = new Map<string, Fn>()
    const counts = new Proxy({}, { get: () => measured(0) }) as ResourceCounts
    let clock = 0
    const value: PerformanceMonitorHost = {
        gameEvents: {
            on: (event, fn) => listeners.set(event, fn),
            off: (event) => listeners.delete(event),
        },
        loop: { rawDelta: 7, actualFps: 144 },
        collectCounts: () => counts,
        collectTextureSources: () => [],
        readState: () => ({ gameState: "fighting", gameSpeed: 1 }),
        now: () => (clock += 1),
        ...(totals ? { readMovementTotals: () => totals } : {}),
    }
    const frame = () => (listeners.get(GAME_POST_RENDER_EVENT) as () => void)()
    return { value, frame }
}

describe("movement metrics in the performance monitor", () => {
    it("reports per-frame queries, pairs, rebuilds and allocations from the cumulative counters", () => {
        const totals: MovementCounterTotals = { strategy: "indexed", queries: 100, pairs: 1000, rebuilds: 10, allocations: 0 }
        const { value, frame } = host(totals)
        const monitor = new PerformanceMonitor(value, { frameCapacity: 16, sampleIntervalMs: 1e9 })
        monitor.enable()

        const perFrame = [
            { queries: 20, pairs: 200, rebuilds: 1 },
            { queries: 20, pairs: 400, rebuilds: 1 },
            { queries: 20, pairs: 300, rebuilds: 2 },
        ]
        for (const step of perFrame) {
            totals.queries += step.queries
            totals.pairs += step.pairs
            totals.rebuilds += step.rebuilds
            frame()
        }

        const movement = monitor.capture().movement!
        expect(movement.strategy).toBe("indexed")
        expect(metricNumber(movement.queries.average)).toBe(20)
        expect(metricNumber(movement.pairs.average)).toBe(300)
        expect(metricNumber(movement.pairs.p95)).toBe(400)
        expect(metricNumber(movement.rebuilds.p95)).toBe(2)
        expect(metricNumber(movement.allocations.average)).toBe(0)
        monitor.dispose()
    })

    it("restarts the per-frame deltas with the frame window", () => {
        const totals: MovementCounterTotals = { strategy: "legacy", queries: 0, pairs: 0, rebuilds: 0, allocations: 0 }
        const { value, frame } = host(totals)
        const monitor = new PerformanceMonitor(value, { frameCapacity: 16, sampleIntervalMs: 1e9 })
        monitor.enable()
        totals.pairs += 5000
        monitor.resetFrameWindow()
        totals.pairs += 10
        frame()
        expect(metricNumber(monitor.capture().movement!.pairs.average)).toBe(10)
        monitor.dispose()
    })

    it("omits the movement group when the host has no counters", () => {
        const { value } = host()
        const monitor = new PerformanceMonitor(value)
        expect(monitor.capture().movement).toBeUndefined()
    })
})

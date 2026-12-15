import { describe, expect, it } from "vitest"
import { CrowdGamePort, CrowdReport, CrowdScenario, CrowdScenarioConfig, defaultCrowdScenarioConfig } from "../../src/game/systems/Performance/CrowdScenario"
import type { MovementCounterTotals, PerformanceSnapshot } from "../../src/game/systems/Performance/PerformanceMetrics"

class FakePort implements CrowdGamePort {
    idle = true
    fighting = false
    calls: string[] = []
    totals: MovementCounterTotals = { strategy: "indexed", queries: 0, pairs: 0, rebuilds: 0, allocations: 0 }
    timers: Array<{ at: number; callback: () => void; cancelled: boolean }> = []
    now = 0
    config?: CrowdScenarioConfig

    isIdle() {
        return this.idle
    }
    isFighting() {
        return this.fighting
    }
    beginSession(config: CrowdScenarioConfig) {
        this.calls.push("begin")
        this.config = config
        this.idle = false
    }
    endSession(resumeWrites: boolean) {
        this.calls.push(`end:${resumeWrites}`)
    }
    setup() {
        this.calls.push("setup")
    }
    startRound() {
        this.calls.push("start")
        this.fighting = true
    }
    aliveCounts() {
        return { player: 13, enemy: 12 }
    }
    enableMonitor() {
        this.calls.push("monitor")
    }
    resetFrameWindow() {
        this.calls.push("window")
    }
    capture() {
        this.calls.push("capture")
        return { timestamp: this.now } as PerformanceSnapshot
    }
    movementTotals() {
        return { ...this.totals }
    }
    trajectory() {
        return { samples: 10, units: { player: 13, enemy: 12 }, reachedRange: { player: 13, enemy: 12 }, reversals: 2, wallCrossings: 0 }
    }
    reloadScene() {
        this.calls.push("reload")
    }
    schedule(delayMs: number, callback: () => void) {
        const timer = { at: this.now + delayMs, callback, cancelled: false }
        this.timers.push(timer)
        return () => {
            timer.cancelled = true
        }
    }
    environment() {
        return { appVersion: "test", renderer: "Canvas", devicePixelRatio: 1, userAgent: "vitest" }
    }
    isoNow() {
        return new Date(this.now).toISOString()
    }
    advance(ms: number) {
        const until = this.now + ms
        for (;;) {
            const next = this.timers.filter((timer) => !timer.cancelled && timer.at <= until).sort((a, b) => a.at - b.at)[0]
            if (!next) break
            next.cancelled = true
            this.now = next.at
            next.callback()
        }
        this.now = until
    }
}

function setup() {
    const port = new FakePort()
    const reports: Array<CrowdReport | null> = []
    const scenario = new CrowdScenario(port, { set: (report) => reports.push(report) })
    return { port, scenario, reports }
}

describe("CrowdScenario", () => {
    it("builds the crowd, fights for the configured window and reports the movement counted in it", () => {
        const { port, scenario, reports } = setup()
        expect(scenario.start({ units: 50, layout: "corridor", strategy: "legacy" })).toBe(true)
        // the preparation window starts once the crowd is on the field
        expect(port.calls).toEqual(["begin", "monitor", "setup", "window"])
        expect(scenario.getState().status).toBe("running")

        port.totals = { strategy: "legacy", queries: 5, pairs: 100, rebuilds: 1, allocations: 50 }
        port.advance(defaultCrowdScenarioConfig.settleMs)
        // preparation checkpoint, then the combat window
        expect(port.calls.slice(-3)).toEqual(["capture", "start", "window"])

        port.totals = { strategy: "legacy", queries: 25, pairs: 1100, rebuilds: 3, allocations: 950 }
        port.advance(defaultCrowdScenarioConfig.durationMs)

        expect(port.calls.slice(-3)).toEqual(["capture", "end:false", "reload"])
        const report = reports.at(-1)!
        expect(report.status).toBe("completed")
        expect(report.config).toMatchObject({ units: 50, layout: "corridor", strategy: "legacy" })
        expect(report.movement).toEqual({ strategy: "legacy", queries: 20, pairs: 1000, rebuilds: 2, allocations: 900 })
        expect(report.endedEarly).toBe(false)
        expect(report.snapshot).not.toBeNull()
        expect(report.preparation).not.toBeNull()
        expect(report.preparation).not.toBe(report.snapshot)
        expect(report.trajectory).toMatchObject({ reachedRange: { player: 13, enemy: 12 }, wallCrossings: 0 })
        expect(scenario.getState().status).toBe("completed")
    })

    it("refuses to start outside idle, twice, or with fewer than two units", () => {
        const { port, scenario } = setup()
        port.idle = false
        expect(scenario.start()).toBe(false)

        port.idle = true
        expect(scenario.start({ units: 1 })).toBe(false)
        expect(scenario.start()).toBe(true)
        port.idle = true
        expect(scenario.start()).toBe(false)
    })

    it("flags a window that ended without the fight", () => {
        const { port, scenario, reports } = setup()
        scenario.start()
        port.advance(defaultCrowdScenarioConfig.settleMs)
        port.fighting = false
        port.advance(defaultCrowdScenarioConfig.durationMs)
        expect(reports.at(-1)!.endedEarly).toBe(true)
    })

    it("cancels with a reload of the save and runs nothing afterwards", () => {
        const { port, scenario, reports } = setup()
        scenario.start()
        scenario.cancel()
        expect(port.calls.slice(-2)).toEqual(["end:false", "reload"])
        expect(reports.at(-1)!.status).toBe("cancelled")

        const before = port.calls.length
        port.advance(defaultCrowdScenarioConfig.settleMs + defaultCrowdScenarioConfig.durationMs)
        expect(port.calls).toHaveLength(before)
    })

    it("on scene shutdown stops without reloading and resumes writes", () => {
        const { port, scenario } = setup()
        scenario.start()
        port.advance(defaultCrowdScenarioConfig.settleMs)
        scenario.dispose()
        expect(port.calls.at(-1)).toBe("end:true")
        expect(port.calls).not.toContain("reload")
        port.idle = true
        expect(scenario.start()).toBe(false)
    })
})

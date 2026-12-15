import { describe, expect, it, vi } from "vitest"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import {
    defaultSoakConfig,
    snapshotTrendPoint,
    SoakGamePort,
    SoakOutcome,
    SoakReport,
    SoakRunner,
} from "../../src/game/systems/Performance/SoakRunner"
import { measured, PerformanceSnapshot, unavailable } from "../../src/game/systems/Performance/PerformanceMetrics"
import type { RunStorageBackup } from "../../src/game/tools/RunStorage"

const root = process.cwd()

class ReportStoreStub {
    report: SoakReport | null = null
    readonly subscribe = () => () => {}
    readonly get = () => this.report
    set(report: SoakReport | null) {
        this.report = report
    }
}

function snapshot(displayObjects: number, gameState = "idle"): PerformanceSnapshot {
    const one = measured(1)
    const missing = unavailable("not measured in tests")
    return {
        timestamp: 0,
        gameState,
        gameSpeed: 1,
        frame: { fps: one, loopFps: one, average: one, p95: one, p99: one, max: one, samples: 1 },
        phases: { logic: { average: one, p95: one }, physics: { average: one, p95: one }, renderCpu: { average: one, p95: one }, gpu: missing },
        counts: {
            creatures: one,
            playerCreatures: one,
            enemyCreatures: one,
            projectiles: one,
            displayObjects: measured(displayObjects),
            updateListObjects: one,
            physicsBodies: one,
            colliders: one,
            timers: one,
            tweens: one,
            preUpdateListeners: one,
            updateListeners: one,
            postUpdateListeners: one,
            eventBusListeners: one,
            lights: one,
            textures: one,
            inventoryItems: one,
        },
        memory: { textureRgbaBytes: one, heapUsedBytes: missing, heapTotalBytes: missing, heapLimitBytes: missing },
    }
}

/**
 * Fake Game: rounds only resolve when the runner forces them, so the test
 * exercises the forced-outcome path deterministically. Timers run on a manual clock.
 */
class FakeGame implements SoakGamePort {
    state: "idle" | "fighting" = "idle"
    floor = 7
    captures = 0
    leakPerCapture = 0
    timers: Array<{ at: number; callback: () => void; cancelled: boolean }> = []
    clock = 0
    roundListeners = new Set<(outcome: SoakOutcome) => void>()
    backup: RunStorageBackup = { progress: "p", characters: "c", bench: null, store: "s" }

    backupStorage = vi.fn(() => this.backup)
    restoreStorage = vi.fn((_backup: RunStorageBackup) => {})
    beginSession = vi.fn((_floor: number) => {})
    endSession = vi.fn(() => {})
    prepareRound = vi.fn((baseFloor: number) => {
        this.floor = baseFloor
    })
    startRound = vi.fn(() => {
        this.state = "fighting"
    })
    resistForces = 0
    forceOutcome = vi.fn((outcome: SoakOutcome) => {
        if (this.resistForces > 0) {
            // e.g. a death spawned new units and the fight goes on
            this.resistForces -= 1
            return
        }
        this.state = "idle"
        if (outcome === "victory") this.floor += 1
        for (const listener of Array.from(this.roundListeners)) listener(outcome)
    })
    enableMonitor = vi.fn(() => {})
    resetFrameWindow = vi.fn(() => {})
    reloadScene = vi.fn(() => {})
    saveRecord = vi.fn(() => {})

    isIdle = () => this.state === "idle"
    isFighting = () => this.state === "fighting"
    currentFloor = () => this.floor
    capture = () => {
        this.captures += 1
        return snapshot(100 + this.captures * this.leakPerCapture, this.state)
    }
    onRoundResolved(listener: (outcome: SoakOutcome) => void) {
        this.roundListeners.add(listener)
        return () => {
            this.roundListeners.delete(listener)
        }
    }
    schedule(delayMs: number, callback: () => void) {
        const timer = { at: this.clock + delayMs, callback, cancelled: false }
        this.timers.push(timer)
        return () => {
            timer.cancelled = true
        }
    }
    environment = () => ({ appVersion: "test", renderer: "WebGL", devicePixelRatio: 1, userAgent: null })
    isoNow = () => new Date(0).toISOString()

    pendingTimers() {
        return this.timers.filter((timer) => !timer.cancelled)
    }

    /** Advance the manual clock, running due timers in order. */
    advance(ms: number) {
        const target = this.clock + ms
        for (;;) {
            const next = this.pendingTimers()
                .filter((timer) => timer.at <= target)
                .sort((a, b) => a.at - b.at)[0]
            if (!next) break
            this.clock = Math.max(this.clock, next.at)
            next.cancelled = true
            next.callback()
        }
        this.clock = target
    }

    runAll() {
        let guard = 0
        while (this.pendingTimers().length && guard++ < 10_000) {
            const next = this.pendingTimers().sort((a, b) => a.at - b.at)[0]
            this.advance(Math.max(0, next.at - this.clock))
        }
    }
}

const config = { rounds: 4, idleSettleMs: 10, combatWindowMs: 100 }

describe("SoakRunner", () => {
    it("alternates forced victories and defeats on the base floor", () => {
        const game = new FakeGame()
        const store = new ReportStoreStub()
        const runner = new SoakRunner(game, store as never)

        expect(runner.start(config)).toBe(true)
        game.runAll()

        const outcomes = game.forceOutcome.mock.calls.map(([outcome]) => outcome)
        expect(outcomes).toEqual(["victory", "defeat", "victory", "defeat"])
        expect(game.prepareRound.mock.calls.every(([floor]) => floor === 7)).toBe(true)
        expect(store.report?.totals).toMatchObject({ rounds: config.rounds, victories: config.rounds / 2, defeats: config.rounds / 2, forced: config.rounds })
        expect(store.report?.baseFloor).toBe(7)
    })

    it("records one idle and one combat checkpoint per round", () => {
        const game = new FakeGame()
        const store = new ReportStoreStub()
        new SoakRunner(game, store as never).start(config)
        game.runAll()

        const rounds = store.report!.rounds
        expect(rounds).toHaveLength(config.rounds)
        for (const round of rounds) {
            expect(round.idle.gameState).toBe("idle")
            expect(round.combat?.gameState).toBe("fighting")
            expect(round.roundEnd).not.toBeNull()
        }
    })

    it("restores the save and reloads the scene when it completes", () => {
        const game = new FakeGame()
        const runner = new SoakRunner(game, new ReportStoreStub() as never)

        runner.start(config)
        game.runAll()

        expect(runner.getState().status).toBe("completed")
        expect(game.restoreStorage).toHaveBeenCalledWith(game.backup)
        expect(game.endSession).toHaveBeenCalledOnce()
        expect(game.reloadScene).toHaveBeenCalledOnce()
        expect(game.roundListeners.size).toBe(0)
        expect(game.pendingTimers()).toHaveLength(0)
    })

    it("restores the save and stops scheduling when cancelled mid-round", () => {
        const game = new FakeGame()
        const store = new ReportStoreStub()
        const runner = new SoakRunner(game, store as never)

        runner.start(config)
        game.advance(config.idleSettleMs + 1)
        expect(game.state).toBe("fighting")
        runner.cancel()

        expect(store.report?.status).toBe("cancelled")
        expect(game.restoreStorage).toHaveBeenCalledWith(game.backup)
        expect(game.reloadScene).toHaveBeenCalledOnce()
        expect(game.pendingTimers()).toHaveLength(0)

        game.runAll()
        expect(game.forceOutcome).not.toHaveBeenCalled()
    })

    it("never asks the game to write a run record", () => {
        const game = new FakeGame()
        const runner = new SoakRunner(game, new ReportStoreStub() as never)
        runner.start(config)
        game.runAll()

        expect(game.saveRecord).not.toHaveBeenCalled()
        const source = readFileSync(join(root, "src/game/systems/Performance/SoakRunner.ts"), "utf8")
        expect(source).not.toMatch(/saveRecord/)
    })

    it("does nothing after dispose and restores the save without reloading", () => {
        const game = new FakeGame()
        const runner = new SoakRunner(game, new ReportStoreStub() as never)

        runner.start(config)
        game.advance(config.idleSettleMs + 1)
        runner.dispose()
        game.runAll()

        expect(game.restoreStorage).toHaveBeenCalledOnce()
        expect(game.reloadScene).not.toHaveBeenCalled()
        expect(game.forceOutcome).not.toHaveBeenCalled()
        expect(runner.start(config)).toBe(false)
    })

    it("refuses to start during combat or twice", () => {
        const game = new FakeGame()
        const runner = new SoakRunner(game, new ReportStoreStub() as never)

        game.state = "fighting"
        expect(runner.start(config)).toBe(false)
        game.state = "idle"
        expect(runner.start(config)).toBe(true)
        expect(runner.start(config)).toBe(false)
        expect(game.backupStorage).toHaveBeenCalledOnce()
    })

    it("flags persistent growth between equivalent checkpoints", () => {
        const game = new FakeGame()
        game.leakPerCapture = 1
        const store = new ReportStoreStub()
        new SoakRunner(game, store as never).start({ ...config, rounds: 20 })
        game.runAll()

        expect(store.report?.persistentGrowth.idle).toContain("displayObjects")
        expect(store.report?.persistentGrowth.idle).not.toContain("creatures")
    })

    it("does not flag stable resources", () => {
        const game = new FakeGame()
        const store = new ReportStoreStub()
        new SoakRunner(game, store as never).start({ ...config, rounds: 20 })
        game.runAll()

        expect(store.report?.persistentGrowth.idle).toEqual([])
    })

    it("retries the forced outcome only while the same round is still fighting", () => {
        const game = new FakeGame()
        game.resistForces = 1
        const store = new ReportStoreStub()
        new SoakRunner(game, store as never).start(config)
        game.runAll()

        expect(game.forceOutcome).toHaveBeenCalledTimes(config.rounds + 1)
        expect(store.report?.rounds.every((round) => round.combat !== null)).toBe(true)
        expect(store.report?.totals.rounds).toBe(config.rounds)
    })

    it("uses a non-trivial default script with wins and losses", () => {
        expect(defaultSoakConfig.rounds).toBeGreaterThan(1)
        expect(defaultSoakConfig.combatWindowMs).toBeGreaterThan(0)
    })

    it("flattens snapshots without inventing unavailable values", () => {
        const point = snapshotTrendPoint(snapshot(5))
        expect(point.displayObjects).toBe(5)
        expect(point.heapUsedBytes).toBeNull()
    })
})

import { describe, expect, it, vi } from "vitest"
import { readFileSync } from "node:fs"
import { join } from "node:path"
// @ts-expect-error untyped CommonJS module; the real Phaser RND used by the game
import RandomDataGenerator from "phaser/src/math/random-data-generator/RandomDataGenerator.js"
import {
    defaultSoakConfig,
    plannedOutcome,
    snapshotTrendPoint,
    SoakGamePort,
    SoakOutcome,
    SoakReport,
    SoakRunner,
} from "../../src/game/systems/Performance/SoakRunner"
import { reseedForSoak, SeedableRandom } from "../../src/game/systems/Performance/SoakSeed"
import { measured, metricNumber, PerformanceSnapshot, unavailable } from "../../src/game/systems/Performance/PerformanceMetrics"

const root = process.cwd()

class ReportStoreStub {
    report: SoakReport | null = null
    set(report: SoakReport | null) {
        this.report = report
    }
}

interface FakeCapture {
    gameState: string
    floor: number
    /** Game states seen in the frame window since the last reset. */
    windowStates: string[]
    displayObjects: number
}

function snapshot(capture: FakeCapture): PerformanceSnapshot {
    const one = measured(1)
    const missing = unavailable("not measured in tests")
    return {
        timestamp: 0,
        gameState: capture.gameState,
        gameSpeed: 1,
        frame: { fps: one, loopFps: one, average: one, p95: one, p99: one, max: one, samples: 1 },
        pacing: { refreshRate: one, cadence: one, budget: one, droppedFrames: one, droppedRatio: one, physicsRate: one },
        phases: { logic: { average: one, p95: one }, physics: { average: one, p95: one }, renderCpu: { average: one, p95: one }, gpu: missing },
        counts: {
            creatures: one,
            playerCreatures: one,
            enemyCreatures: measured(capture.floor),
            projectiles: one,
            displayObjects: measured(capture.displayObjects),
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
            textures: measured(new Set(capture.windowStates).size),
            inventoryItems: one,
        },
        memory: { textureRgbaBytes: one, heapUsedBytes: missing, heapTotalBytes: missing, heapLimitBytes: missing },
    }
}

/**
 * Fake Game on a manual clock. By default rounds only resolve when forced; `natural`
 * makes every fight end on its own with that result before the force window.
 * Like the real scene, the outcome is announced before a victory advances the floor.
 */
class FakeGame implements SoakGamePort {
    state: "idle" | "fighting" = "idle"
    floor = 7
    captures = 0
    leakPerCapture = 0
    resistForces = 0
    natural?: { outcome: SoakOutcome; afterMs: number }
    windowStates: string[] = ["idle"]
    timers: Array<{ at: number; callback: () => void; cancelled: boolean }> = []
    clock = 0
    roundListeners = new Set<(outcome: SoakOutcome) => void>()
    calls: string[] = []
    sessionActive = false
    /** Whether the soak session was still on while each resolution applied its rewards/penalties. */
    rewardPhases: Array<{ floor: number; outcome: SoakOutcome; sessionActive: boolean }> = []

    beginSession = vi.fn((_floor: number) => {
        this.sessionActive = true
    })
    endSession = vi.fn((_resumeWrites: boolean) => {
        this.sessionActive = false
    })
    prepareRound = vi.fn((baseFloor: number) => {
        this.calls.push("prepareRound")
        this.floor = baseFloor
    })
    startRound = vi.fn(() => {
        this.setState("fighting")
        if (this.natural) {
            const { outcome, afterMs } = this.natural
            this.schedule(afterMs, () => this.resolve(outcome))
        }
    })
    forceOutcome = vi.fn((outcome: SoakOutcome) => {
        if (this.resistForces > 0) {
            // e.g. a death spawned new units and the fight goes on
            this.resistForces -= 1
            return
        }
        this.resolve(outcome)
    })
    enableMonitor = vi.fn(() => {})
    resetFrameWindow = vi.fn(() => {
        this.calls.push("resetFrameWindow")
        this.windowStates = [this.state]
    })
    reloadScene = vi.fn(() => {})
    saveRecord = vi.fn(() => {})

    isIdle = () => this.state === "idle"
    isFighting = () => this.state === "fighting"
    currentFloor = () => this.floor
    capture = () => {
        this.calls.push(`capture:${this.state}`)
        this.captures += 1
        return snapshot({ gameState: this.state, floor: this.floor, windowStates: this.windowStates, displayObjects: 100 + this.captures * this.leakPerCapture })
    }

    setState(state: "idle" | "fighting") {
        this.state = state
        this.windowStates.push(state)
    }

    /** Leave combat without a result, like the debug menu's reset round. */
    interruptRound() {
        this.setState("idle")
    }

    resolve(outcome: SoakOutcome) {
        if (this.state !== "fighting") return
        this.setState("idle")
        for (const listener of Array.from(this.roundListeners)) listener(outcome)
        // Like Game.finishRoundNow: rewards/penalties run right after the event, synchronously.
        this.rewardPhases.push({ floor: this.floor, outcome, sessionActive: this.sessionActive })
        if (outcome === "victory") this.floor += 1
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

function run(game: FakeGame, overrides: Partial<typeof config> = {}) {
    const store = new ReportStoreStub()
    const runner = new SoakRunner(game, store)
    expect(runner.start({ ...config, ...overrides })).toBe(true)
    game.runAll()
    return { store, runner, report: store.report! }
}

describe("SoakRunner", () => {
    it("alternates forced victories and defeats on the base floor", () => {
        const game = new FakeGame()
        const { report } = run(game)

        const outcomes = game.forceOutcome.mock.calls.map(([outcome]) => outcome)
        expect(outcomes).toEqual(["victory", "defeat", "victory", "defeat"])
        expect(game.prepareRound.mock.calls.every(([floor]) => floor === 7)).toBe(true)
        expect(report.status).toBe("completed")
        expect(report.totals).toMatchObject({ rounds: config.rounds, victories: config.rounds / 2, defeats: config.rounds / 2, forced: config.rounds })
        expect(report.baseFloor).toBe(7)
    })

    it("keeps planning the missing outcome when fights end early with the other result", () => {
        const game = new FakeGame()
        // Every fight is won before the force window: forcing never gets a chance.
        game.natural = { outcome: "victory", afterMs: config.combatWindowMs / 4 }
        const { report } = run(game)

        expect(report.rounds.slice(1).every((round) => round.planned === "defeat")).toBe(true)
        expect(report.totals.unplanned).toBeGreaterThan(0)
        expect(report.status).toBe("incomplete")
        expect(report.coverage.missing).toEqual(["defeat"])
        expect(report.reason).toContain("defeat")
    })

    it("only reports completed when both outcomes were exercised", () => {
        const game = new FakeGame()
        const { report } = run(game)

        expect(report.coverage.missing).toEqual([])
        expect(plannedOutcome(0, 0)).not.toBe(plannedOutcome(1, 0))
        expect(plannedOutcome(5, 0)).toBe("defeat")
        expect(plannedOutcome(0, 5)).toBe("victory")
    })

    it("records one idle and one combat checkpoint per round", () => {
        const game = new FakeGame()
        const { report } = run(game)

        expect(report.rounds).toHaveLength(config.rounds)
        for (const round of report.rounds) {
            expect(round.idle.gameState).toBe("idle")
            expect(round.combat?.gameState).toBe("fighting")
            expect(round.roundEnd).not.toBeNull()
        }
    })

    it("restarts the frame window on idle entry so idle checkpoints hold no combat frames", () => {
        const game = new FakeGame()
        const { report } = run(game)

        for (const round of report.rounds) {
            // textures = distinct game states seen in the frame window (see snapshot()).
            expect(metricNumber(round.idle.counts.textures)).toBe(1)
        }
        // Every idle capture is preceded by the rebuild and a window reset.
        const idleCaptures = game.calls.flatMap((call, index) => (call === "capture:idle" ? [index] : []))
        for (const index of idleCaptures.slice(0, config.rounds)) {
            const previous = game.calls.slice(0, index)
            expect(previous.lastIndexOf("resetFrameWindow")).toBeGreaterThan(previous.lastIndexOf("prepareRound"))
            expect(previous.lastIndexOf("prepareRound")).toBeGreaterThanOrEqual(0)
        }
    })

    it("captures the round end on the base floor for both outcomes and compares them separately", () => {
        const game = new FakeGame()
        const { report } = run(game, { rounds: 6 })

        for (const round of report.rounds) {
            expect(metricNumber(round.roundEnd!.counts.enemyCreatures)).toBe(report.baseFloor)
        }
        expect(report.trends.roundEndVictory.length).toBeGreaterThan(0)
        expect(report.trends.roundEndDefeat.length).toBeGreaterThan(0)
        expect(report.trends).not.toHaveProperty("roundEnd")
    })

    it("rebuilds the base floor before every round, including the first", () => {
        const game = new FakeGame()
        run(game)

        expect(game.prepareRound).toHaveBeenCalledTimes(config.rounds)
        expect(game.calls.indexOf("prepareRound")).toBeLessThan(game.calls.indexOf("capture:idle"))
    })

    it("keeps writes suspended and reloads the scene from the current save when it completes", () => {
        const game = new FakeGame()
        const { runner } = run(game)

        expect(runner.getState().status).toBe("completed")
        expect(game.endSession).toHaveBeenCalledWith(false)
        expect(game.reloadScene).toHaveBeenCalledOnce()
        expect(game.endSession.mock.invocationCallOrder[0]).toBeLessThan(game.reloadScene.mock.invocationCallOrder[0])
        expect(game.roundListeners.size).toBe(0)
        expect(game.pendingTimers()).toHaveLength(0)
    })

    it("never writes a snapshot back, so progress saved by another tab survives the soak", () => {
        const game = new FakeGame()
        // The port has no way to write storage at all: the runner can only end the session and reload.
        expect(Object.keys(game).some((key) => /storage|backup|restore/i.test(key))).toBe(false)
        const otherTabStorage = new Map([["progress", "before the soak"]])

        const runner = new SoakRunner(game, new ReportStoreStub())
        runner.start(config)
        game.advance(config.idleSettleMs * 3)
        otherTabStorage.set("progress", "other tab won a floor")
        game.runAll()

        expect(runner.getState().status).toBe("completed")
        expect(otherTabStorage.get("progress")).toBe("other tab won a floor")
        expect(game.reloadScene).toHaveBeenCalledOnce()
    })

    it("keeps the session on while the last round applies its rewards (no milestone leaks)", () => {
        const game = new FakeGame()
        // Base floor right before a milestone, odd number of rounds: the last one is a victory.
        game.floor = 4
        const rounds = 3
        const { report } = run(game, { rounds })

        expect(report.rounds.at(-1)?.outcome).toBe("victory")
        expect(game.rewardPhases).toHaveLength(rounds)
        expect(game.rewardPhases.every((phase) => phase.sessionActive)).toBe(true)
        const lastReward = game.rewardPhases.at(-1)!
        expect(lastReward).toMatchObject({ floor: 4, outcome: "victory", sessionActive: true })
        expect(game.endSession).toHaveBeenCalledOnce()
        expect(game.reloadScene).toHaveBeenCalledOnce()
    })

    it("stops scheduling and reloads when cancelled mid-round", () => {
        const game = new FakeGame()
        const store = new ReportStoreStub()
        const runner = new SoakRunner(game, store)

        runner.start(config)
        game.advance(config.idleSettleMs + 1)
        expect(game.state).toBe("fighting")
        runner.cancel()

        expect(store.report?.status).toBe("cancelled")
        expect(game.endSession).toHaveBeenCalledWith(false)
        expect(game.reloadScene).toHaveBeenCalledOnce()
        expect(game.pendingTimers()).toHaveLength(0)

        game.runAll()
        expect(game.forceOutcome).not.toHaveBeenCalled()
    })

    it("cancels and reloads when the round is reset from outside before the force timer", () => {
        const game = new FakeGame()
        const store = new ReportStoreStub()
        const runner = new SoakRunner(game, store)

        runner.start(config)
        game.advance(config.idleSettleMs + 1)
        expect(game.state).toBe("fighting")
        game.interruptRound()
        game.runAll()

        expect(runner.getState().status).toBe("cancelled")
        expect(store.report?.reason).toMatch(/interrupted/)
        expect(game.reloadScene).toHaveBeenCalledOnce()
        expect(game.forceOutcome).not.toHaveBeenCalled()
        expect(game.pendingTimers()).toHaveLength(0)
    })

    it("does not mistake a normal resolution delay for an interruption", () => {
        const game = new FakeGame()
        const store = new ReportStoreStub()
        const runner = new SoakRunner(game, store)
        runner.start(config)
        game.advance(config.idleSettleMs + 1)

        // Combat stops (endRoundSoon), the outcome arrives a moment later.
        game.interruptRound()
        game.advance(config.combatWindowMs / 2)
        for (const listener of Array.from(game.roundListeners)) listener("victory")
        game.runAll()

        expect(store.report?.status).toBe("completed")
    })

    it("never asks the game to write a run record", () => {
        const game = new FakeGame()
        run(game)

        expect(game.saveRecord).not.toHaveBeenCalled()
        const source = readFileSync(join(root, "src/game/systems/Performance/SoakRunner.ts"), "utf8")
        expect(source).not.toMatch(/saveRecord/)
    })

    it("does nothing after dispose and resumes writes without reloading", () => {
        const game = new FakeGame()
        const runner = new SoakRunner(game, new ReportStoreStub())

        runner.start(config)
        game.advance(config.idleSettleMs + 1)
        runner.dispose()
        game.runAll()

        expect(game.endSession).toHaveBeenCalledOnce()
        expect(game.endSession).toHaveBeenCalledWith(true)
        expect(game.reloadScene).not.toHaveBeenCalled()
        expect(game.forceOutcome).not.toHaveBeenCalled()
        expect(runner.start(config)).toBe(false)
    })

    it("refuses to start during combat or twice", () => {
        const game = new FakeGame()
        const runner = new SoakRunner(game, new ReportStoreStub())

        game.state = "fighting"
        expect(runner.start(config)).toBe(false)
        game.state = "idle"
        expect(runner.start(config)).toBe(true)
        expect(runner.start(config)).toBe(false)
        expect(game.beginSession).toHaveBeenCalledOnce()
    })

    it("retries the forced outcome only while the same round is still fighting", () => {
        const game = new FakeGame()
        game.resistForces = 1
        const { report } = run(game)

        expect(game.forceOutcome).toHaveBeenCalledTimes(config.rounds + 1)
        expect(report.rounds.every((round) => round.combat !== null)).toBe(true)
        expect(report.totals.rounds).toBe(config.rounds)
    })

    it("flags persistent growth between equivalent checkpoints", () => {
        const game = new FakeGame()
        game.leakPerCapture = 1
        const { report } = run(game, { rounds: 20 })

        expect(report.persistentGrowth.idle).toContain("displayObjects")
        expect(report.persistentGrowth.idle).not.toContain("creatures")
    })

    it("does not flag stable resources", () => {
        const game = new FakeGame()
        const { report } = run(game, { rounds: 20 })

        expect(report.persistentGrowth.idle).toEqual([])
    })

    it("uses a non-trivial default script with wins and losses", () => {
        expect(defaultSoakConfig.rounds).toBeGreaterThan(1)
        expect(defaultSoakConfig.combatWindowMs).toBeGreaterThan(0)
    })

    it("flattens snapshots without inventing unavailable values", () => {
        const point = snapshotTrendPoint(snapshot({ gameState: "idle", floor: 1, windowStates: ["idle"], displayObjects: 5 }))
        expect(point.displayObjects).toBe(5)
        expect(point.heapUsedBytes).toBeNull()
    })
})

describe("SoakSeed", () => {
    const draw = (rng: { between(min: number, max: number): number }) => Array.from({ length: 20 }, () => rng.between(0, 1000))

    it("gives every rebuild of the base floor the same random picks (enemy items included)", () => {
        const rng = new RandomDataGenerator(["player-run"]) as SeedableRandom & { between(min: number, max: number): number }

        reseedForSoak(rng, 7)
        const firstRebuild = draw(rng)
        draw(rng) // the fight consumes randomness
        reseedForSoak(rng, 7)
        const secondRebuild = draw(rng)

        expect(secondRebuild).toEqual(firstRebuild)
    })

    it("lets the session restore the player's random state afterwards", () => {
        const rng = new RandomDataGenerator(["player-run"]) as SeedableRandom & { between(min: number, max: number): number }
        const before = rng.state()
        const expected = draw(new RandomDataGenerator(["player-run"]))

        reseedForSoak(rng, 7)
        draw(rng)
        rng.state(before)

        expect(draw(rng)).toEqual(expected)
    })

    it("is wired so the port reseeds right before rebuilding and restores the state on end", () => {
        const port = readFileSync(join(root, "src/game/systems/Performance/GameSoakPort.ts"), "utf8")
        const prepare = port.slice(port.indexOf("prepareRound(baseFloor"), port.indexOf("startRound(): void"))

        expect(prepare.indexOf("reseedForSoak(Phaser.Math.RND")).toBeGreaterThan(-1)
        expect(prepare.indexOf("reseedForSoak(")).toBeLessThan(prepare.indexOf("rebuildFloorForSoak("))
        expect(port).toContain("Phaser.Math.RND.state(this.randomStateBeforeSoak)")
    })
})

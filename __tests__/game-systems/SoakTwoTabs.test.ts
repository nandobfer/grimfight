import { afterEach, beforeAll, describe, expect, it } from "vitest"
import { readFileSync } from "node:fs"
import { join } from "node:path"
// @ts-expect-error untyped CommonJS module; the real Phaser RND used by GameSoakPort
import RandomDataGenerator from "phaser/src/math/random-data-generator/RandomDataGenerator.js"
import { GameSoakPort } from "../../src/game/systems/Performance/GameSoakPort"
import { ROUND_RESOLVED_EVENT, SoakOutcome, SoakReportStore, SoakRunner } from "../../src/game/systems/Performance/SoakRunner"
import { measured, PerformanceSnapshot, unavailable } from "../../src/game/systems/Performance/PerformanceMetrics"
import { areRunStorageWritesSuspended, setRunStorageWritesSuspended, StorageLike, writeRunStorage } from "../../src/game/tools/RunStorage"

/**
 * Two pages of the same origin share one localStorage. The soak tab runs the real
 * SoakRunner + GameSoakPort + RunStorage writer against a scene double that follows the
 * Game save/load contract (saves after each resolution and when lives are refilled, and
 * on restart re-enables writes and reloads progress, like Game.create). The other tab
 * writes the shared storage with its own, never-suspended writer.
 */

beforeAll(() => {
    ;(globalThis as unknown as { Phaser: unknown }).Phaser = { Math: { RND: new RandomDataGenerator(["test"]) }, WEBGL: 2, CANVAS: 1 }
})

afterEach(() => {
    setRunStorageWritesSuspended(false)
})

class SharedStorage implements StorageLike {
    readonly data = new Map<string, string>()
    getItem(key: string) {
        return this.data.get(key) ?? null
    }
    setItem(key: string, value: string) {
        this.data.set(key, value)
    }
    removeItem(key: string) {
        this.data.delete(key)
    }
}

interface Progress {
    floor: number
    gold: number
    by: string
}

type Fn = (...args: never[]) => void

class Emitter {
    private readonly map = new Map<string, Fn[]>()
    on(event: string, fn: Fn) {
        this.map.set(event, [...(this.map.get(event) ?? []), fn])
        return this
    }
    off(event: string, fn: Fn) {
        this.map.set(
            event,
            (this.map.get(event) ?? []).filter((entry) => entry !== fn)
        )
        return this
    }
    emit(event: string, ...args: unknown[]) {
        for (const fn of [...(this.map.get(event) ?? [])]) (fn as (...a: unknown[]) => void)(...args)
    }
}

function snapshot(state: string): PerformanceSnapshot {
    const one = measured(1)
    const missing = unavailable("not measured in tests")
    const counts = Object.fromEntries(
        [
            "creatures",
            "playerCreatures",
            "enemyCreatures",
            "projectiles",
            "displayObjects",
            "updateListObjects",
            "physicsBodies",
            "colliders",
            "timers",
            "tweens",
            "preUpdateListeners",
            "updateListeners",
            "postUpdateListeners",
            "eventBusListeners",
            "sceneEventListeners",
            "creatureListeners",
            "modifierScopes",
            "lights",
            "dynamicLights",
            "postFxObjects",
            "particleEmitters",
            "aliveParticles",
            "textures",
            "inventoryItems",
        ].map((key) => [key, one])
    ) as PerformanceSnapshot["counts"]
    return {
        timestamp: 0,
        gameState: state,
        gameSpeed: 1,
        frame: { fps: one, loopFps: one, average: one, p95: one, p99: one, max: one, samples: 1 },
        pacing: { refreshRate: one, cadence: one, budget: one, droppedFrames: one, droppedRatio: one, physicsRate: one },
        phases: { logic: { average: one, p95: one }, physics: { average: one, p95: one }, renderCpu: { average: one, p95: one }, gpu: missing },
        counts,
        memory: { textureRgbaBytes: one, heapUsedBytes: missing, heapTotalBytes: missing, heapLimitBytes: missing },
    }
}

/** The soak tab's Game scene, reduced to the parts GameSoakPort and the save contract touch. */
class SoakTabScene {
    state: "idle" | "fighting" = "idle"
    floor = 1
    gold = 0
    soakSession?: { baseFloor: number }
    readonly events = new Emitter()
    private clock = 0
    private timers: Array<{ at: number; callback: () => void; removed: boolean }> = []
    readonly game = { renderer: { type: 1 } }
    readonly performanceMonitor = {
        enable: () => {},
        capture: () => snapshot(this.state),
        resetFrameWindow: () => {},
    }
    readonly time = {
        delayedCall: (delay: number, callback: () => void) => {
            const timer = { at: this.clock + delay, callback, removed: false }
            this.timers.push(timer)
            return { remove: () => void (timer.removed = true) }
        },
    }
    readonly scene = {
        // Phaser processes a restart on a later step; anything saving before that must not reach storage.
        restart: () => {
            this.time.delayedCall(0, () => {
                this.saveProgress() // e.g. a save triggered by stale in-memory soak state before shutdown
                this.create()
            })
        },
    }
    restarts = 0

    constructor(private readonly storage: SharedStorage) {
        this.create()
    }

    /** Mirrors Game.create: resetRuntimeRunState re-enables run writes, then loadProgress. */
    create() {
        this.restarts += 1
        this.state = "idle"
        setRunStorageWritesSuspended(false)
        const saved = this.storage.getItem("progress")
        const progress = saved ? (JSON.parse(saved) as Progress) : { floor: 1, gold: 0, by: "none" }
        this.floor = progress.floor
        this.gold = progress.gold
    }

    saveProgress() {
        writeRunStorage("progress", JSON.stringify({ floor: this.floor, gold: this.gold, by: "soak tab" } satisfies Progress), this.storage)
    }

    // --- Game methods used by GameSoakPort ---
    refillLivesForSoak() {
        this.saveProgress() // changePlayerLives saves
    }
    rebuildFloorForSoak(floor: number) {
        this.floor = floor
    }
    startRound() {
        this.state = "fighting"
    }
    forceSoakOutcome(outcome: SoakOutcome) {
        // Like endRoundSoon + finishRoundNow: event first, then rewards/penalties and a save.
        this.state = "idle"
        this.events.emit(ROUND_RESOLVED_EVENT, outcome)
        if (outcome === "victory") {
            this.gold += 3
            this.floor += 1
        }
        this.saveProgress()
    }

    advance(ms: number) {
        const target = this.clock + ms
        for (;;) {
            const next = this.timers.filter((timer) => !timer.removed && timer.at <= target).sort((a, b) => a.at - b.at)[0]
            if (!next) break
            this.clock = Math.max(this.clock, next.at)
            next.removed = true
            next.callback()
        }
        this.clock = target
    }

    runAll() {
        for (let guard = 0; guard < 10_000; guard++) {
            const next = this.timers.filter((timer) => !timer.removed).sort((a, b) => a.at - b.at)[0]
            if (!next) return
            this.advance(Math.max(0, next.at - this.clock))
        }
    }
}

/** The other tab: its own page, so its writes are never suspended. */
function otherTabSaves(storage: SharedStorage, progress: Progress) {
    storage.setItem("progress", JSON.stringify(progress))
}

const config = { rounds: 4, idleSettleMs: 10, combatWindowMs: 100 }

function startSoak(storage: SharedStorage) {
    const scene = new SoakTabScene(storage)
    const runner = new SoakRunner(new GameSoakPort(scene as never), new SoakReportStore())
    expect(runner.start(config)).toBe(true)
    expect(areRunStorageWritesSuspended()).toBe(true)
    return { scene, runner }
}

describe("soak with another tab of the same origin", () => {
    const original: Progress = { floor: 3, gold: 10, by: "player" }
    const otherTab: Progress = { floor: 4, gold: 13, by: "other tab" }

    it("completes, reloads the other tab's progress and writes again afterwards", () => {
        const storage = new SharedStorage()
        otherTabSaves(storage, original)
        const { scene, runner } = startSoak(storage)

        scene.advance(config.idleSettleMs * 3) // the soak is playing and trying to save
        otherTabSaves(storage, otherTab)
        scene.runAll()

        expect(runner.getState().status).toBe("completed")
        expect(scene.restarts).toBe(2)
        expect(JSON.parse(storage.getItem("progress")!)).toEqual(otherTab)
        expect({ floor: scene.floor, gold: scene.gold }).toEqual({ floor: otherTab.floor, gold: otherTab.gold })

        expect(areRunStorageWritesSuspended()).toBe(false)
        scene.gold += 1
        scene.saveProgress()
        expect(JSON.parse(storage.getItem("progress")!)).toMatchObject({ gold: otherTab.gold + 1, by: "soak tab" })
    })

    it("cancels mid-round, reloads the other tab's progress and writes again afterwards", () => {
        const storage = new SharedStorage()
        otherTabSaves(storage, original)
        const { scene, runner } = startSoak(storage)

        scene.advance(config.idleSettleMs * 3)
        expect(scene.state).toBe("fighting")
        otherTabSaves(storage, otherTab)
        runner.cancel()
        scene.runAll()

        expect(runner.getState().status).toBe("cancelled")
        expect(JSON.parse(storage.getItem("progress")!)).toEqual(otherTab)
        expect({ floor: scene.floor, gold: scene.gold }).toEqual({ floor: otherTab.floor, gold: otherTab.gold })

        expect(areRunStorageWritesSuspended()).toBe(false)
        scene.saveProgress()
        expect(JSON.parse(storage.getItem("progress")!)).toMatchObject({ by: "soak tab" })
    })

    it("keeps the original save when no other tab writes", () => {
        const storage = new SharedStorage()
        otherTabSaves(storage, original)
        const { scene } = startSoak(storage)

        scene.runAll()

        expect(JSON.parse(storage.getItem("progress")!)).toEqual(original)
        expect({ floor: scene.floor, gold: scene.gold }).toEqual({ floor: original.floor, gold: original.gold })
    })

    it("matches the scene double: Game.create re-enables writes before loading progress", () => {
        const game = readFileSync(join(process.cwd(), "src/game/scenes/Game.ts"), "utf8")
        const create = game.slice(game.indexOf("    create() {"), game.indexOf("    disposeSceneBindings() {"))
        const reset = game.slice(game.indexOf("    private resetRuntimeRunState() {"), game.indexOf("    protected installPhysicsTiming() {"))

        expect(reset).toContain("setRunStorageWritesSuspended(Boolean(this.arenaDebug?.active))")
        expect(create.indexOf("this.resetRuntimeRunState()")).toBeGreaterThan(-1)
        expect(create.indexOf("this.resetRuntimeRunState()")).toBeLessThan(create.indexOf('this.runPersistence.read("progress")'))
    })
})

/**
 * Drives the real Phaser 3.90 TimeStep and Arcade World update code (not copies) with a
 * fake clock, to prove that matching the physics step to the display does not change
 * the simulation speed, and that pausing or hiding the tab does not advance the battle
 * timer or make the game jump when it comes back.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { createRequire } from "node:module"
import { BattleTimer } from "../../src/game/systems/BattleTimer"
import { gameFpsConfig } from "../../src/game/systems/Performance/FramePacing"

const require = createRequire(import.meta.url)
// eslint-disable-next-line @typescript-eslint/no-require-imports
const TimeStep = require("phaser/src/core/TimeStep.js") as new (game: unknown, config: unknown) => TimeStepLike
// eslint-disable-next-line @typescript-eslint/no-require-imports
const World = require("phaser/src/physics/arcade/World.js") as { prototype: object }

interface TimeStepLike {
    start(callback: (time: number, delta: number) => void): void
    step(time: number): void
    pause(): void
    resume(): void
    rawDelta: number
}

interface WorldLike {
    update(time: number, delta: number): void
    setFPS(hz: number): void
    timeScale: number
    fps: number
}

const clock = { now: 0 }

beforeEach(() => {
    clock.now = 1000
    vi.stubGlobal("window", {
        performance: { now: () => clock.now },
        requestAnimationFrame: () => 0,
        cancelAnimationFrame: () => undefined,
        setTimeout: () => 0,
        clearTimeout: () => undefined,
    })
})

afterEach(() => {
    vi.unstubAllGlobals()
})

/** Real Arcade World methods on a minimal world with one enabled body; counts simulated seconds. */
function makeWorld(physicsHz: number, gameSpeed: number) {
    const simulated = { seconds: 0 }
    const body = { enable: true, preUpdate: () => undefined, update: () => undefined }
    const world = Object.assign(Object.create(World.prototype), {
        isPaused: false,
        bodies: { size: 1, entries: [body] },
        fixedStep: true,
        useTree: false,
        _elapsed: 0,
        stepsLastFrame: 0,
        timeScale: 1 / gameSpeed,
        colliders: { update: () => [] },
        emit: (event: string, delta: number) => {
            if (event === "worldstep") simulated.seconds += delta
        },
    }) as WorldLike
    world.setFPS(physicsHz)
    return { world, simulated }
}

interface Scenario {
    displayHz: number
    physicsHz: number
    gameSpeed?: number
    realMs: number
    /** Tab hidden (no animation frames) for `forMs` starting at `atMs` of visible time. */
    hidden?: { atMs: number; forMs: number }
    /** Game paused from the menu (`game.pause`): frames keep coming but the step is skipped. */
    menuPause?: { atMs: number; forMs: number }
}

function run({ displayHz, physicsHz, gameSpeed = 1, realMs, hidden, menuPause }: Scenario) {
    const { world, simulated } = makeWorld(physicsHz, gameSpeed)
    const timer = new BattleTimer({ durationMs: realMs * 10, overtimeSpeedMultiplier: 2 })
    timer.start()

    let menuPaused = false
    const loop = new TimeStep({}, gameFpsConfig())
    loop.start((time, delta) => {
        // Mirrors Phaser.Game.step: nothing runs while the game is paused from the menu.
        if (menuPaused) return
        world.update(time, delta)
        timer.tick(delta)
    })

    const frameMs = 1000 / displayHz
    let visibleMs = 0
    let wasHidden = false
    while (visibleMs < realMs) {
        if (hidden && !wasHidden && visibleMs >= hidden.atMs) {
            wasHidden = true
            loop.pause()
            clock.now += hidden.forMs
            loop.resume()
        }
        menuPaused = !!menuPause && visibleMs >= menuPause.atMs && visibleMs < menuPause.atMs + menuPause.forMs

        clock.now += frameMs
        visibleMs += frameMs
        loop.step(clock.now)
    }

    return { simulatedMs: simulated.seconds * 1000, timerMs: timer.elapsedMs }
}

const REAL_MS = 5000
/** Phaser seeds its smoothing history at `target`, so the first frames at a faster display run slightly long. */
const WARMUP_TOLERANCE_MS = 100

describe("frame pacing with the real Phaser loop and Arcade world", () => {
    it.each([
        [60, 60],
        [144, 144],
        [60, 144],
        [144, 60],
    ])("display %i Hz with physics %i Hz simulates real time at 1x", (displayHz, physicsHz) => {
        const { simulatedMs, timerMs } = run({ displayHz, physicsHz, realMs: REAL_MS })
        expect(Math.abs(simulatedMs - REAL_MS)).toBeLessThan(WARMUP_TOLERANCE_MS)
        expect(Math.abs(timerMs - REAL_MS)).toBeLessThan(WARMUP_TOLERANCE_MS)
    })

    it("keeps the game speed multiplier independent of the physics rate", () => {
        const speed = new BattleTimer().overtimeSpeedMultiplier
        const at60 = run({ displayHz: 60, physicsHz: 60, gameSpeed: speed, realMs: REAL_MS })
        const at144 = run({ displayHz: 144, physicsHz: 144, gameSpeed: speed, realMs: REAL_MS })

        expect(Math.abs(at60.simulatedMs - REAL_MS * speed)).toBeLessThan(WARMUP_TOLERANCE_MS * speed)
        expect(Math.abs(at144.simulatedMs - REAL_MS * speed)).toBeLessThan(WARMUP_TOLERANCE_MS * speed)
    })

    it.each([60, 144])("a hidden tab at %i Hz neither advances the battle timer nor jumps on return", (hz) => {
        const visibleOnly = run({ displayHz: hz, physicsHz: hz, realMs: REAL_MS })
        const withHiddenTab = run({ displayHz: hz, physicsHz: hz, realMs: REAL_MS, hidden: { atMs: REAL_MS / 2, forMs: 20_000 } })

        expect(Math.abs(withHiddenTab.timerMs - visibleOnly.timerMs)).toBeLessThan(1000 / hz)
        expect(Math.abs(withHiddenTab.simulatedMs - visibleOnly.simulatedMs)).toBeLessThan(1000 / Math.min(hz, 60) + 1)
    })

    it.each([60, 144])("a menu pause at %i Hz stops the timer and resumes without a jump", (hz) => {
        const pauseMs = 2000
        const visibleOnly = run({ displayHz: hz, physicsHz: hz, realMs: REAL_MS })
        const withPause = run({ displayHz: hz, physicsHz: hz, realMs: REAL_MS, menuPause: { atMs: 1000, forMs: pauseMs } })

        expect(Math.abs(withPause.timerMs - (visibleOnly.timerMs - pauseMs))).toBeLessThan(1000 / hz + 1)
    })
})

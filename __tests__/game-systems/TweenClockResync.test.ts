/**
 * Drives the real Phaser 3.90 TweenManager (which keeps its own Date.now clock) through a
 * pause or a hidden tab, with and without the resync installed by the Game scene.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { createRequire } from "node:module"
import { readFileSync } from "node:fs"
import {
    excludeSuspendedTime,
    GAME_RESUME_EVENTS,
    SCENE_DESTROY_EVENT,
    SCENE_SHUTDOWN_EVENT,
    TweenClockResync,
} from "../../src/game/systems/Performance/TweenClockResync"

const require = createRequire(import.meta.url)
// eslint-disable-next-line @typescript-eslint/no-require-imports
const EventEmitter = require("phaser/src/events/EventEmitter.js") as new () => Emitter
// eslint-disable-next-line @typescript-eslint/no-require-imports
const TweenManager = require("phaser/src/tweens/TweenManager.js") as new (scene: unknown) => RealTweenManager

interface Emitter {
    on(event: string, fn: (...args: never[]) => void, context?: unknown): Emitter
    once(event: string, fn: (...args: never[]) => void, context?: unknown): Emitter
    off(event: string, fn?: (...args: never[]) => void, context?: unknown): Emitter
    emit(event: string, ...args: unknown[]): boolean
    listenerCount(event: string): number
}

interface RealTweenManager {
    startTime: number
    prevTime: number
    add(config: Record<string, unknown>): unknown
}

const FRAME_MS = 1000 / 144
const CHANNEL_MS = 1000
const clock = { now: 1_000_000 }

beforeEach(() => {
    clock.now = 1_000_000
    vi.spyOn(Date, "now").mockImplementation(() => clock.now)
})

afterEach(() => {
    vi.restoreAllMocks()
})

/** A scene with a real tween manager and a channel that completes a combat action on its own. */
function makeChannel(withResync: boolean) {
    const sceneEvents = new EventEmitter()
    const gameEvents = new EventEmitter()
    const tweens = new TweenManager({ sys: { events: sceneEvents } })
    sceneEvents.emit("start")

    const caster = { progress: 0, abilityReleased: false }
    tweens.add({
        targets: caster,
        progress: 1,
        duration: CHANNEL_MS,
        // Like Robilton's channel: completing the tween releases the ability.
        onComplete: () => {
            caster.abilityReleased = true
        },
    })

    if (withResync) new TweenClockResync(gameEvents, () => tweens)

    const frames = (ms: number) => {
        const end = clock.now + ms
        while (clock.now < end) {
            clock.now += FRAME_MS
            sceneEvents.emit("update")
        }
    }

    /** Phaser: hiding emits PAUSE (no frames while hidden); showing emits VISIBLE then RESUME. */
    const hideTab = (ms: number) => {
        gameEvents.emit("pause")
        clock.now += ms
        gameEvents.emit("visible")
        gameEvents.emit("resume")
    }

    /** Menu pause: the game step (and so the tween update) does not run until `game.resume()`. */
    const menuPause = (ms: number) => {
        gameEvents.emit("pause")
        clock.now += ms
        gameEvents.emit("resume")
    }

    return { caster, frames, hideTab, menuPause, gameEvents, tweens }
}

const SUSPENDED_MS = 300
const BEFORE_SUSPEND_MS = CHANNEL_MS - SUSPENDED_MS / 2

describe.each([
    ["hidden tab", "hideTab"],
    ["menu pause", "menuPause"],
] as const)("tweens across a %s", (_label, suspend) => {
    it("without the resync the channel jumps ahead and releases the ability on return (the defect)", () => {
        const channel = makeChannel(false)
        channel.frames(BEFORE_SUSPEND_MS)
        expect(channel.caster.abilityReleased).toBe(false)

        channel[suspend](SUSPENDED_MS)
        channel.frames(FRAME_MS)
        expect(channel.caster.abilityReleased).toBe(true)
    })

    it("with the resync the suspended time is not played back and the channel ends on schedule", () => {
        const channel = makeChannel(true)
        channel.frames(BEFORE_SUSPEND_MS)
        const progressBefore = channel.caster.progress

        channel[suspend](SUSPENDED_MS)
        channel.frames(FRAME_MS)
        expect(channel.caster.abilityReleased).toBe(false)
        // One frame of progress, not the suspended interval.
        expect(channel.caster.progress - progressBefore).toBeLessThan((FRAME_MS * 4) / CHANNEL_MS)

        channel.frames(CHANNEL_MS - BEFORE_SUSPEND_MS)
        expect(channel.caster.abilityReleased).toBe(true)
    })
})

describe("TweenClockResync", () => {
    it("shifts only forward and only by the time since the last update", () => {
        const tweenClock = { startTime: 100, prevTime: 500 }
        expect(excludeSuspendedTime(tweenClock, 800)).toBe(300)
        expect(tweenClock).toEqual({ startTime: 400, prevTime: 800 })
        expect(excludeSuspendedTime(tweenClock, 700)).toBe(0)
        expect(tweenClock).toEqual({ startTime: 400, prevTime: 800 })
    })

    it("removes its listeners with the scene and does not accumulate across restarts", () => {
        const gameEvents = new EventEmitter()
        for (let cycle = 0; cycle < 4; cycle++) {
            const lifecycle = new EventEmitter()
            const resync = new TweenClockResync(gameEvents, () => undefined)
            resync.bindLifecycle(lifecycle)
            for (const event of GAME_RESUME_EVENTS) expect(gameEvents.listenerCount(event)).toBe(1)

            lifecycle.emit(cycle % 2 ? SCENE_DESTROY_EVENT : SCENE_SHUTDOWN_EVENT)
            expect(resync.isInstalled).toBe(false)
            for (const event of GAME_RESUME_EVENTS) expect(gameEvents.listenerCount(event)).toBe(0)
            expect(lifecycle.listenerCount(SCENE_SHUTDOWN_EVENT) + lifecycle.listenerCount(SCENE_DESTROY_EVENT)).toBe(0)
        }
    })

    it("is installed by the Game scene for its tween manager, with scene lifecycle cleanup", () => {
        const game = readFileSync("src/game/scenes/Game.ts", "utf8")
        const create = game.slice(game.indexOf("    create() {"), game.indexOf("    disposeSceneBindings() {"))
        expect(create).toContain("this.installTweenClockResync()")
        const install = game.slice(game.indexOf("    protected installTweenClockResync() {"), game.indexOf("    private hasLivePlayerTeam() {"))
        expect(install).toContain("new TweenClockResync(this.game.events, () => this.tweens)")
        expect(install).toContain("resync.bindLifecycle(this.sys.events)")
    })
})

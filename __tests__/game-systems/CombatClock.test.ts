import { describe, expect, it } from "vitest"
import { CombatClock, combatDelta, combatNow } from "../../src/game/systems/CombatClock"

const FRAME_MS = 1000 / 60

describe("CombatClock", () => {
    it("starts at normal speed with no elapsed time", () => {
        const clock = new CombatClock()

        expect(clock.speed).toBe(1)
        expect(clock.nowMs).toBe(0)
        expect(clock.frameDeltaMs).toBe(0)
    })

    it("scales every frame by the current speed", () => {
        const clock = new CombatClock()
        const speed = 3

        clock.setSpeed(speed)
        const delta = clock.advance(FRAME_MS)

        expect(delta).toBeCloseTo(FRAME_MS * speed)
        expect(clock.frameDeltaMs).toBeCloseTo(FRAME_MS * speed)
        expect(clock.nowMs).toBeCloseTo(FRAME_MS * speed)
    })

    it("applies a speed change from the next frame on", () => {
        const clock = new CombatClock()

        clock.advance(FRAME_MS)
        const frameBefore = clock.frameDeltaMs
        clock.setSpeed(2)

        // The frame already in progress keeps its delta.
        expect(clock.frameDeltaMs).toBe(frameBefore)

        clock.advance(FRAME_MS)
        expect(clock.frameDeltaMs).toBeCloseTo(FRAME_MS * 2)
        expect(clock.nowMs).toBeCloseTo(FRAME_MS * 3)
    })

    it.each([Number.NaN, Number.POSITIVE_INFINITY, -FRAME_MS, 0])("treats an invalid raw delta (%s) as no time", (raw) => {
        const clock = new CombatClock()
        clock.advance(FRAME_MS)
        const before = clock.nowMs

        expect(clock.advance(raw)).toBe(0)
        expect(clock.nowMs).toBe(before)
    })

    it.each([0, -1, Number.NaN])("falls back to normal speed for an invalid factor (%s)", (factor) => {
        const clock = new CombatClock()
        clock.setSpeed(factor)

        expect(clock.speed).toBe(1)
    })

    it("never goes back in time and stays still while no frame arrives (pause)", () => {
        const clock = new CombatClock()
        let previous = clock.nowMs

        for (const speed of [1, 2, 0.5, 4]) {
            clock.setSpeed(speed)
            clock.advance(FRAME_MS)
            expect(clock.nowMs).toBeGreaterThan(previous)
            previous = clock.nowMs
        }

        // A paused game delivers no frames: nothing advances however long it lasts.
        clock.setSpeed(2)
        expect(clock.nowMs).toBe(previous)
    })

    it("reset clears the elapsed time and keeps the speed", () => {
        const clock = new CombatClock()
        clock.setSpeed(2)
        clock.advance(FRAME_MS)

        clock.reset()

        expect(clock.nowMs).toBe(0)
        expect(clock.frameDeltaMs).toBe(0)
        expect(clock.speed).toBe(2)
    })

    it("helpers read the scene clock and fall back when the scene has none", () => {
        const clock = new CombatClock()
        clock.setSpeed(2)
        clock.advance(FRAME_MS)

        expect(combatDelta({ combatClock: clock }, FRAME_MS)).toBe(clock.frameDeltaMs)
        expect(combatNow({ combatClock: clock }, 999)).toBe(clock.nowMs)
        expect(combatDelta({}, FRAME_MS)).toBe(FRAME_MS)
        expect(combatNow(undefined, 42)).toBe(42)
    })
})

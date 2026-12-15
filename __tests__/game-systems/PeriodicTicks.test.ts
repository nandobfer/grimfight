import { describe, expect, it } from "vitest"
import { consumePeriodicTicks } from "../../src/game/tools/PeriodicTicks"

const PERIOD = 250

function countTicks(frames: number[], period = PERIOD) {
    let accumulated = 0
    let total = 0
    for (const frame of frames) {
        const { ticks, remainderMs } = consumePeriodicTicks(accumulated, frame, period)
        accumulated = remainderMs
        total += ticks
    }
    return { total, accumulated }
}

function framesFor(totalMs: number, frameMs: number) {
    const frames: number[] = []
    let elapsed = 0
    while (elapsed + frameMs <= totalMs + 1e-9) {
        frames.push(frameMs)
        elapsed += frameMs
    }
    if (totalMs - elapsed > 1e-9) frames.push(totalMs - elapsed)
    return frames
}

describe("consumePeriodicTicks", () => {
    it("keeps the leftover time instead of resetting it", () => {
        const { ticks, remainderMs } = consumePeriodicTicks(PERIOD * 0.75, PERIOD * 0.5, PERIOD)

        expect(ticks).toBe(1)
        expect(remainderMs).toBeCloseTo(PERIOD * 0.25)
    })

    it("returns every period a long frame spans", () => {
        const { ticks, remainderMs } = consumePeriodicTicks(0, PERIOD * 3.5, PERIOD)

        expect(ticks).toBe(3)
        expect(remainderMs).toBeCloseTo(PERIOD * 0.5)
    })

    it("does not drop a boundary tick to float accumulation", () => {
        const third = PERIOD / 3
        const { total } = countTicks([third, third, third])

        expect(total).toBe(1)
    })

    it("counts the same ticks for the same simulated time at any frame rate or speed", () => {
        const simulated = PERIOD * 17 + PERIOD * 0.4
        const expected = Math.floor(simulated / PERIOD)

        for (const frame of [1000 / 60, 1000 / 144, (1000 / 60) * 2, (1000 / 144) * 2, (1000 / 60) * 4]) {
            const { total, accumulated } = countTicks(framesFor(simulated, frame))
            expect(total).toBe(expected)
            expect(accumulated).toBeCloseTo(simulated - expected * PERIOD)
        }
    })

    it("neither loses nor duplicates ticks when the speed changes mid-sequence", () => {
        const simulated = PERIOD * 12
        const half = framesFor(simulated / 2, 1000 / 60)
        const otherHalf = framesFor(simulated / 2, (1000 / 60) * 4)
        const { total } = countTicks([...half, ...otherHalf])

        expect(total).toBe(simulated / PERIOD)
    })

    it("ignores invalid deltas and periods", () => {
        expect(consumePeriodicTicks(0, Number.NaN, PERIOD)).toEqual({ ticks: 0, remainderMs: 0 })
        expect(consumePeriodicTicks(10, -5, PERIOD)).toEqual({ ticks: 0, remainderMs: 10 })
        expect(consumePeriodicTicks(10, 5, 0)).toEqual({ ticks: 0, remainderMs: 15 })
    })
})

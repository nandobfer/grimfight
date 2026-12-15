import { describe, expect, it } from "vitest"
import { COMMON_REFRESH_RATES, MAX_FRAME_INTERVAL_MS } from "../../src/game/systems/Performance/FramePacing"
import { defaultRefreshRateEstimatorOptions, RefreshRateEstimator, snapRefreshRate } from "../../src/game/systems/Performance/RefreshRateEstimator"

const options = defaultRefreshRateEstimatorOptions
const interval = (hz: number) => 1000 / hz

/** Feeds `count` frames at a rate with a small deterministic jitter; returns whether the rate changed. */
function feed(estimator: RefreshRateEstimator, hz: number, count: number, jitter = 0.03): boolean {
    let changed = false
    for (let index = 0; index < count; index++) {
        const wobble = ((index % 5) - 2) * jitter * interval(hz) * 0.5
        changed = estimator.push(interval(hz) + wobble) || changed
    }
    return changed
}

const warmupAndWindows = (windows: number) => options.warmupFrames + options.window * windows

describe("snapRefreshRate", () => {
    it("snaps to the nearest common refresh rate within tolerance", () => {
        for (const hz of COMMON_REFRESH_RATES) {
            expect(snapRefreshRate(hz * (1 + options.snapTolerance / 2))).toBe(hz)
            expect(snapRefreshRate(hz * (1 - options.snapTolerance / 2))).toBe(hz)
        }
    })

    it("keeps an uncommon measured rate instead of forcing a wrong one", () => {
        const odd = 50
        expect(COMMON_REFRESH_RATES.some((hz) => Math.abs(odd - hz) / hz <= options.snapTolerance)).toBe(false)
        expect(snapRefreshRate(odd)).toBe(odd)
    })
})

describe("RefreshRateEstimator", () => {
    it("has no rate until the warm-up and the first window are done", () => {
        const estimator = new RefreshRateEstimator()
        feed(estimator, 144, warmupAndWindows(1) - 1)
        expect(estimator.stableHz).toBeNull()
        expect(feed(estimator, 144, 1)).toBe(true)
        expect(estimator.stableHz).toBe(144)
    })

    it.each([60, 144])("converges to %i Hz from jittery raw intervals", (hz) => {
        const estimator = new RefreshRateEstimator()
        feed(estimator, hz, warmupAndWindows(1))
        expect(estimator.stableHz).toBe(hz)
    })

    it("ignores isolated slow frames and frames outside the sane range", () => {
        const estimator = new RefreshRateEstimator()
        for (let index = 0; index < warmupAndWindows(1); index++) {
            // A few dropped frames and a tab-switch-sized gap mixed in.
            const value = index % 17 === 0 ? interval(144) * 2 : index === options.warmupFrames + 3 ? MAX_FRAME_INTERVAL_MS * 10 : interval(144)
            estimator.push(value)
        }
        feed(estimator, 144, options.window)
        expect(estimator.stableHz).toBe(144)
    })

    it("ignores the first frames after a reset (pause, hidden tab, return)", () => {
        const estimator = new RefreshRateEstimator()
        feed(estimator, 144, warmupAndWindows(1))

        estimator.reset()
        // Frames right after the return carry the browser ramp-up: they must not count.
        feed(estimator, 30, options.warmupFrames)
        feed(estimator, 144, options.window * options.confirmations)
        expect(estimator.stableHz).toBe(144)
    })

    it("keeps the display rate as reference when the delivered cadence falls behind", () => {
        const estimator = new RefreshRateEstimator()
        feed(estimator, 144, warmupAndWindows(1))
        expect(estimator.referenceHz).toBe(144)

        // Every other refresh: the cadence follows, the reference does not.
        feed(estimator, 72, options.window * options.confirmations)
        expect(estimator.stableHz).toBeLessThan(144)
        expect(estimator.referenceHz).toBe(144)

        // A faster confirmed cadence raises it.
        feed(estimator, 165, options.window * options.confirmations)
        expect(estimator.referenceHz).toBe(165)
    })

    it("keeps the confirmed rate across a reset", () => {
        const estimator = new RefreshRateEstimator()
        feed(estimator, 144, warmupAndWindows(1))
        estimator.reset()
        expect(estimator.stableHz).toBe(144)
    })

    it("only switches after consecutive windows agree (hysteresis)", () => {
        const estimator = new RefreshRateEstimator()
        feed(estimator, 144, warmupAndWindows(1))

        // One window at a neighbouring rate, then back: no switch.
        for (let round = 0; round < 3; round++) {
            expect(feed(estimator, 120, options.window * (options.confirmations - 1))).toBe(false)
            expect(estimator.stableHz).toBe(144)
            feed(estimator, 144, options.window)
            expect(estimator.stableHz).toBe(144)
        }

        // Enough consecutive windows at the new rate: switch once.
        expect(feed(estimator, 60, options.window * options.confirmations)).toBe(true)
        expect(estimator.stableHz).toBe(60)
    })
})

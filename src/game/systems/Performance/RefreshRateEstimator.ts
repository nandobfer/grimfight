/**
 * Estimates the display refresh rate from raw frame intervals (GRI-23).
 *
 * Raw intervals (not Phaser's smoothed delta) are collected into fixed,
 * non-overlapping windows; each full window yields the median interval, snapped
 * to the nearest common refresh rate. The first window sets the rate; a
 * different rate only replaces it after several consecutive windows agree, so
 * a burst of slow frames does not make the rate oscillate. Frames right after a
 * reset (pause, hidden tab, return to the tab) are ignored because they carry
 * the gap and the browser's ramp-up.
 *
 * Phaser-free and allocation-free per frame.
 */

import {
    COMMON_REFRESH_RATES,
    MAX_FRAME_INTERVAL_MS,
    MIN_FRAME_INTERVAL_MS,
    REFRESH_RATE_CONFIRMATIONS,
    REFRESH_RATE_SNAP_TOLERANCE,
    REFRESH_RATE_WARMUP_FRAMES,
    REFRESH_RATE_WINDOW,
} from "./FramePacing"

export interface RefreshRateEstimatorOptions {
    window: number
    warmupFrames: number
    confirmations: number
    minIntervalMs: number
    maxIntervalMs: number
    rates: readonly number[]
    snapTolerance: number
}

export const defaultRefreshRateEstimatorOptions: RefreshRateEstimatorOptions = {
    window: REFRESH_RATE_WINDOW,
    warmupFrames: REFRESH_RATE_WARMUP_FRAMES,
    confirmations: REFRESH_RATE_CONFIRMATIONS,
    minIntervalMs: MIN_FRAME_INTERVAL_MS,
    maxIntervalMs: MAX_FRAME_INTERVAL_MS,
    rates: COMMON_REFRESH_RATES,
    snapTolerance: REFRESH_RATE_SNAP_TOLERANCE,
}

/** Nearest common rate when within tolerance, otherwise the rounded measured rate. */
export function snapRefreshRate(measuredHz: number, rates: readonly number[] = COMMON_REFRESH_RATES, tolerance = REFRESH_RATE_SNAP_TOLERANCE): number {
    let best = rates[0]
    let bestDistance = Number.POSITIVE_INFINITY
    for (const rate of rates) {
        const distance = Math.abs(measuredHz - rate) / rate
        if (distance < bestDistance) {
            best = rate
            bestDistance = distance
        }
    }
    return bestDistance <= tolerance ? best : Math.round(measuredHz)
}

export class RefreshRateEstimator {
    private readonly options: RefreshRateEstimatorOptions
    private readonly samples: Float64Array
    private size = 0
    private warmupLeft: number
    private stable: number | null = null
    private peak: number | null = null
    private candidate: number | null = null
    private candidateWindows = 0

    constructor(options: RefreshRateEstimatorOptions = defaultRefreshRateEstimatorOptions) {
        if (!Number.isInteger(options.window) || options.window <= 0) throw new Error("RefreshRateEstimator window must be a positive integer")
        this.options = options
        this.samples = new Float64Array(options.window)
        this.warmupLeft = options.warmupFrames
    }

    /**
     * Last confirmed delivered cadence (Hz), or null until the first full window. When the
     * game sustains fewer frames than the display (e.g. every other refresh) this follows
     * the delivered cadence, which is what the physics step should match.
     */
    get stableHz(): number | null {
        return this.stable
    }

    /**
     * Highest cadence confirmed so far: the reference display rate. The page has no API for
     * the monitor rate, and a game that falls behind can only deliver fewer frames than the
     * display, never more, so a later slower cadence does not lower the reference. Frame
     * budget and drops are measured against it, so sustained half-rate delivery still counts
     * as dropped frames. It never goes down while the page lives (moving the window to a
     * slower display needs a reload for the reference; the cadence and physics follow anyway).
     */
    get referenceHz(): number | null {
        return this.peak
    }

    /**
     * Discard the current window and ignore the next warm-up frames. The confirmed rate
     * is kept: the display usually did not change, and the simulation should not
     * fall back to the default rate on every pause.
     */
    reset(): void {
        this.size = 0
        this.warmupLeft = this.options.warmupFrames
        this.candidate = null
        this.candidateWindows = 0
    }

    /** Feed one raw frame interval. Returns true when the confirmed rate changed. */
    push(intervalMs: number): boolean {
        if (this.warmupLeft > 0) {
            this.warmupLeft -= 1
            return false
        }
        if (!Number.isFinite(intervalMs) || intervalMs < this.options.minIntervalMs || intervalMs > this.options.maxIntervalMs) return false

        this.samples[this.size] = intervalMs
        this.size += 1
        if (this.size < this.options.window) return false

        this.size = 0
        const median = medianInPlace(this.samples)
        return this.consider(snapRefreshRate(1000 / median, this.options.rates, this.options.snapTolerance))
    }

    private consider(hz: number): boolean {
        const changed = this.confirm(hz)
        if (this.stable !== null && (this.peak === null || this.stable > this.peak)) this.peak = this.stable
        return changed
    }

    private confirm(hz: number): boolean {
        if (this.stable === null) {
            this.stable = hz
            return true
        }
        if (hz === this.stable) {
            this.candidate = null
            this.candidateWindows = 0
            return false
        }
        if (hz !== this.candidate) {
            this.candidate = hz
            this.candidateWindows = 0
        }
        this.candidateWindows += 1
        if (this.candidateWindows < this.options.confirmations) return false

        this.stable = hz
        this.candidate = null
        this.candidateWindows = 0
        return true
    }
}

/** Median of a full window; sorts the array in place (it is refilled from scratch afterwards). */
function medianInPlace(values: Float64Array): number {
    values.sort()
    const middle = values.length >> 1
    return values.length % 2 === 0 ? (values[middle - 1] + values[middle]) / 2 : values[middle]
}

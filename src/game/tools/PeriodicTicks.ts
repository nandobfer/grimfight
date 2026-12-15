const PERIODIC_TICK_EPSILON_MS = 1e-6

export interface PeriodicTicksResult {
    /** Whole periods completed by the accumulated time. */
    ticks: number
    /** Time left over after the completed periods, carried into the next frame. */
    remainderMs: number
}

/**
 * Consume whole periods from an accumulator without dropping the leftover time.
 *
 * Resetting the accumulator to zero after a pulse loses the part of the frame past
 * the period, so the pulse count would depend on the frame rate and game speed;
 * allowing a single pulse per frame loses pulses when a frame spans several
 * periods (high game speed). This keeps the remainder and returns every pulse.
 */
export function consumePeriodicTicks(accumulatedMs: number, deltaMs: number, periodMs: number): PeriodicTicksResult {
    const safeAccumulated = Number.isFinite(accumulatedMs) && accumulatedMs > 0 ? accumulatedMs : 0
    const safeDelta = Number.isFinite(deltaMs) && deltaMs > 0 ? deltaMs : 0
    const total = safeAccumulated + safeDelta

    if (!Number.isFinite(periodMs) || periodMs <= 0) {
        return { ticks: 0, remainderMs: total }
    }

    // Tiny epsilon keeps float sums of frame deltas (e.g. 3 * 33.333) from missing a boundary pulse.
    const ticks = Math.floor((total + PERIODIC_TICK_EPSILON_MS) / periodMs)
    return { ticks, remainderMs: Math.max(0, total - ticks * periodMs) }
}

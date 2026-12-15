/**
 * Detects persistent growth across equivalent checkpoints (for example, every
 * idle checkpoint of a soak run). Phaser-free and pure.
 *
 * A metric is flagged when every value of the last window is above every value
 * of the first window. Comparing windows instead of single points tolerates
 * oscillation (garbage collection, transient FX) while still catching slow,
 * steady accumulation.
 */

export interface ResourceTrendOptions {
    /** Number of checkpoints in the first and last comparison windows. */
    windowSize: number
}

export const defaultResourceTrendOptions: ResourceTrendOptions = {
    windowSize: 5,
}

/** One comparable checkpoint: metric name -> value (null = unavailable). */
export type TrendPoint = Record<string, number | null | undefined>

export interface ResourceTrendResult {
    metric: string
    /** Whether enough comparable points existed to judge the metric. */
    evaluated: boolean
    persistentGrowth: boolean
    firstWindowMax: number | null
    lastWindowMin: number | null
    firstValue: number | null
    lastValue: number | null
    /** Points with a value for this metric. */
    samples: number
    note?: string
}

/** Metrics whose readings are noisy by nature and need a heap snapshot to confirm. */
export const NOISY_TREND_METRICS = new Set(["heapUsedBytes", "heapTotalBytes"])

const NOISY_NOTE = "noisy: confirm with a DevTools heap snapshot after forcing garbage collection"

export function analyzeMetricTrend(metric: string, points: readonly TrendPoint[], options: ResourceTrendOptions = defaultResourceTrendOptions): ResourceTrendResult {
    const windowSize = Math.max(1, Math.floor(options.windowSize))
    const values: number[] = []

    for (const point of points) {
        const value = point[metric]
        if (typeof value === "number" && Number.isFinite(value)) values.push(value)
    }

    const note = NOISY_TREND_METRICS.has(metric) ? NOISY_NOTE : undefined
    const base = {
        metric,
        samples: values.length,
        firstValue: values.length ? values[0] : null,
        lastValue: values.length ? values[values.length - 1] : null,
        ...(note ? { note } : {}),
    }

    // Two windows must not overlap, otherwise a single point decides the result.
    if (values.length < windowSize * 2) {
        return { ...base, evaluated: false, persistentGrowth: false, firstWindowMax: null, lastWindowMin: null }
    }

    const firstWindowMax = Math.max(...values.slice(0, windowSize))
    const lastWindowMin = Math.min(...values.slice(values.length - windowSize))

    return {
        ...base,
        evaluated: true,
        persistentGrowth: lastWindowMin > firstWindowMax,
        firstWindowMax,
        lastWindowMin,
    }
}

/** Analyze every metric present in the points. */
export function analyzeResourceTrends(points: readonly TrendPoint[], options: ResourceTrendOptions = defaultResourceTrendOptions): ResourceTrendResult[] {
    const metrics = new Set<string>()
    for (const point of points) {
        for (const key of Object.keys(point)) metrics.add(key)
    }

    return Array.from(metrics, (metric) => analyzeMetricTrend(metric, points, options))
}

/** Only the metrics flagged with persistent growth. */
export function persistentGrowthMetrics(results: readonly ResourceTrendResult[]): ResourceTrendResult[] {
    return results.filter((result) => result.persistentGrowth)
}

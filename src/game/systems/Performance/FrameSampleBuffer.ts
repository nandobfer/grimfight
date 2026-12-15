/**
 * Fixed-capacity ring buffer of frame-time samples (milliseconds).
 *
 * Phaser-free so the statistics can be unit tested in Node. Pushing a sample
 * never allocates: the backing store is a preallocated Float64Array and the
 * oldest sample is overwritten once the buffer is full.
 */

export interface FrameSampleStats {
    /** Number of samples the statistics were computed from. */
    count: number
    average: number
    p95: number
    p99: number
    max: number
}

export class FrameSampleBuffer {
    readonly capacity: number
    private readonly samples: Float64Array
    private readonly sortScratch: Float64Array
    private writeIndex = 0
    private size = 0

    constructor(capacity: number) {
        if (!Number.isInteger(capacity) || capacity <= 0) {
            throw new Error("FrameSampleBuffer capacity must be a positive integer")
        }

        this.capacity = capacity
        this.samples = new Float64Array(capacity)
        this.sortScratch = new Float64Array(capacity)
    }

    get length(): number {
        return this.size
    }

    /** Store a sample; non-finite or negative values are ignored. */
    push(value: number): void {
        if (!Number.isFinite(value) || value < 0) return

        this.samples[this.writeIndex] = value
        this.writeIndex = (this.writeIndex + 1) % this.capacity
        if (this.size < this.capacity) this.size += 1
    }

    clear(): void {
        this.writeIndex = 0
        this.size = 0
    }

    /** Samples in insertion order, oldest first. Allocates; meant for tests and reports. */
    values(): number[] {
        const result: number[] = []
        const start = this.size < this.capacity ? 0 : this.writeIndex

        for (let index = 0; index < this.size; index++) {
            result.push(this.samples[(start + index) % this.capacity])
        }

        return result
    }

    /** Samples strictly above a threshold (e.g. frames over budget). Does not allocate. */
    countAbove(threshold: number): number {
        let count = 0
        for (let index = 0; index < this.size; index++) {
            if (this.samples[index] > threshold) count += 1
        }
        return count
    }

    /** Average, nearest-rank P95/P99 and max, or null when there are no samples. */
    stats(): FrameSampleStats | null {
        if (this.size === 0) return null

        const sorted = this.sortScratch.subarray(0, this.size)
        let total = 0
        for (let index = 0; index < this.size; index++) {
            sorted[index] = this.samples[index]
            total += this.samples[index]
        }
        sorted.sort()

        return {
            count: this.size,
            average: total / this.size,
            p95: nearestRank(sorted, 0.95),
            p99: nearestRank(sorted, 0.99),
            max: sorted[this.size - 1],
        }
    }
}

/** Nearest-rank percentile of an ascending array. */
export function nearestRank(sorted: ArrayLike<number>, percentile: number): number {
    if (sorted.length === 0) return Number.NaN
    const rank = Math.ceil(percentile * sorted.length)
    const index = Math.min(sorted.length - 1, Math.max(0, rank - 1))
    return sorted[index]
}

/** Frames per second implied by an average frame time. */
export function fpsFromFrameTime(averageMs: number): number | null {
    if (!Number.isFinite(averageMs) || averageMs <= 0) return null
    return 1000 / averageMs
}

/** Real-time interval between batched Recount publications while changes keep arriving. */
export const RECOUNT_PUBLISH_INTERVAL_MS = 150

export interface RecountScheduler {
    schedule(callback: () => void, delayMs: number): unknown
    cancel(handle: unknown): void
}

/** Wall-clock scheduler: batches are not affected by the game speed or the battle overtime. */
export const realTimeScheduler: RecountScheduler = {
    schedule: (callback, delayMs) => globalThis.setTimeout(callback, delayMs),
    cancel: (handle) => globalThis.clearTimeout(handle as ReturnType<typeof setTimeout>),
}

export interface RecountSource<S> {
    readonly revision: number
    snapshot(): S
}

export interface RecountPublisherStats {
    /** Changes reported by the accounting. */
    marks: number
    /** Snapshots delivered to consumers. */
    publications: number
}

/**
 * Publishes snapshots of a source in batches. Changes reported while nobody listens are
 * only remembered; with consumers, a burst becomes at most one publication per interval.
 * Opening (subscribe), `flushNow` and `resetNow` publish immediately.
 */
export class RecountPublisher<S> {
    readonly stats: RecountPublisherStats = { marks: 0, publications: 0 }

    private listeners = new Set<() => void>()
    private published: S
    private publishedRevision: number
    private pending: { handle: unknown } | undefined
    private disposed = false

    constructor(
        private source: RecountSource<S>,
        private scheduler: RecountScheduler = realTimeScheduler,
        private intervalMs: number = RECOUNT_PUBLISH_INTERVAL_MS
    ) {
        this.published = source.snapshot()
        this.publishedRevision = source.revision
    }

    get consumers() {
        return this.listeners.size
    }

    get hasPendingPublication() {
        return this.pending !== undefined
    }

    /** Last published snapshot; the reference only changes when a new one is published. */
    getState = (): S => this.published

    subscribe = (listener: () => void): (() => void) => {
        if (this.disposed) return () => {}

        this.listeners.add(listener)
        // Opening shows the current totals right away, including changes made while closed.
        this.publishIfChanged()

        let active = true
        return () => {
            if (!active) return
            active = false
            this.listeners.delete(listener)
            if (this.listeners.size === 0) this.cancelPending()
        }
    }

    markDirty() {
        if (this.disposed) return
        this.stats.marks++
        if (this.listeners.size === 0 || this.pending) return

        const pending: { handle: unknown } = { handle: undefined }
        this.pending = pending
        pending.handle = this.scheduler.schedule(() => {
            // A cancelled or replaced timer never publishes (e.g. one left over from a previous fight).
            if (this.pending !== pending) return
            this.pending = undefined
            if (this.disposed || this.listeners.size === 0) return
            this.publishIfChanged()
        }, this.intervalMs)
    }

    /** Publishes pending changes now, e.g. when the fight ends in the middle of an interval. */
    flushNow() {
        if (this.disposed) return
        this.cancelPending()
        this.publishIfChanged()
    }

    /** Publishes the current (reset) state now and drops any pending batch. */
    resetNow() {
        if (this.disposed) return
        this.cancelPending()
        this.publish()
    }

    dispose() {
        if (this.disposed) return
        this.cancelPending()
        this.listeners.clear()
        this.disposed = true
    }

    private publishIfChanged() {
        if (this.source.revision === this.publishedRevision) return
        this.publish()
    }

    private publish() {
        this.published = this.source.snapshot()
        this.publishedRevision = this.source.revision
        if (this.listeners.size === 0) return

        this.stats.publications++
        for (const listener of Array.from(this.listeners)) listener()
    }

    private cancelPending() {
        if (!this.pending) return
        this.scheduler.cancel(this.pending.handle)
        this.pending = undefined
    }
}

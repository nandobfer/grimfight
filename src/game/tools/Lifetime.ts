export type Disposer = () => void

export interface StoppableTween {
    stop(): unknown
    remove(): unknown
}

export interface RemovableTimer {
    remove(dispatchCallback?: boolean): unknown
}

export interface LifetimeOwner {
    once(event: string, fn: (...args: never[]) => void, context?: unknown): unknown
    off(event: string, fn?: (...args: never[]) => void, context?: unknown): unknown
}

export interface LifetimeEmitter {
    on(event: string, fn: (...args: never[]) => void, context?: unknown): unknown
    off(event: string, fn?: (...args: never[]) => void, context?: unknown): unknown
}

/**
 * Groups the cleanup of a temporary effect (tweens, timers, sprites, colliders, listeners)
 * so it is released exactly once, whichever path ends it first.
 */
export class Lifetime {
    private disposers: Disposer[] = []
    private isDisposed = false

    get disposed() {
        return this.isDisposed
    }

    get size() {
        return this.disposers.length
    }

    add(dispose: Disposer) {
        if (this.isDisposed) {
            Lifetime.run(dispose)
            return this
        }

        this.disposers.push(dispose)
        return this
    }

    /** Forgets a disposer without running it, for resources that hand off to their own lifecycle. */
    release(dispose: Disposer) {
        const index = this.disposers.indexOf(dispose)
        if (index >= 0) this.disposers.splice(index, 1)
        return this
    }

    addTween(tween: StoppableTween) {
        return this.add(() => {
            tween.stop()
            tween.remove()
        })
    }

    addTimer(timer: RemovableTimer) {
        return this.add(() => timer.remove(false))
    }

    /**
     * Subscribes `handler` and keeps the exact reference so dispose removes only this
     * listener, never other listeners registered on the same event.
     */
    on(emitter: LifetimeEmitter, event: string, handler: (...args: never[]) => void, context?: unknown) {
        if (this.isDisposed) return this
        emitter.on(event, handler, context)
        return this.add(() => {
            emitter.off(event, handler, context)
        })
    }

    /** Same as `on`, but the emitter drops the listener after the first call. */
    once(emitter: LifetimeOwner, event: string, handler: (...args: never[]) => void, context?: unknown) {
        if (this.isDisposed) return this
        emitter.once(event, handler, context)
        return this.add(() => {
            emitter.off(event, handler, context)
        })
    }

    /** Disposes when the owner emits any of the events; listeners are removed on dispose. */
    bindTo(owner: LifetimeOwner, events: string[] = ["destroy"]) {
        const handler = () => this.dispose()
        for (const event of events) owner.once(event, handler)
        return this.add(() => {
            for (const event of events) owner.off(event, handler)
        })
    }

    /** Disposes when the emitter publishes a payload accepted by `when`; the listener is removed on dispose. */
    listen<T>(emitter: LifetimeEmitter, event: string, when: (payload: T) => boolean = () => true) {
        const handler = (payload: T) => {
            if (when(payload)) this.dispose()
        }
        emitter.on(event, handler as (...args: never[]) => void)
        return this.add(() => {
            emitter.off(event, handler as (...args: never[]) => void)
        })
    }

    dispose() {
        if (this.isDisposed) return
        this.isDisposed = true

        const disposers = this.disposers
        this.disposers = []
        for (let index = disposers.length - 1; index >= 0; index--) {
            Lifetime.run(disposers[index])
        }
    }

    private static run(dispose: Disposer) {
        try {
            dispose()
        } catch {}
    }
}

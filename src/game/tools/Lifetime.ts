export type Disposer = () => void

export interface StoppableTween {
    stop(): unknown
    remove(): unknown
}

export interface RemovableTimer {
    remove(dispatchCallback?: boolean): unknown
}

export interface DelayClock {
    delayedCall(delayMs: number, callback: () => void): RemovableTimer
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
     * Schedules a one-shot callback owned by this lifetime: disposing cancels it if it is
     * still pending, and once it fires it is forgotten, so repeated schedules never pile up.
     */
    delayedCall(clock: DelayClock, delayMs: number, callback: () => void) {
        if (this.isDisposed) return undefined

        let timer: RemovableTimer | undefined
        const cancel = () => timer?.remove(false)
        timer = clock.delayedCall(delayMs, () => {
            this.release(cancel)
            callback()
        })
        this.add(cancel)
        return timer
    }

    /**
     * Subscribes `handler` through a wrapper exclusive to this subscription, so dispose
     * removes only this subscription: never another listener on the same event, even one
     * that registered the very same function (Phaser's `off` removes every match).
     */
    on(emitter: LifetimeEmitter, event: string, handler: (...args: never[]) => void, context?: unknown) {
        if (this.isDisposed) return this
        const listener = Lifetime.exclusive(handler, context)
        emitter.on(event, listener)
        return this.add(() => {
            emitter.off(event, listener)
        })
    }

    /** Same as `on`, but the emitter drops the listener after the first call. */
    once(emitter: LifetimeOwner, event: string, handler: (...args: never[]) => void, context?: unknown) {
        if (this.isDisposed) return this
        const lifetime = this
        const fire = Lifetime.exclusive(handler, context)
        const listener = function (this: unknown, ...args: never[]) {
            lifetime.release(dispose)
            fire.apply(this, args)
        }
        const dispose = () => {
            emitter.off(event, listener)
        }
        emitter.once(event, listener)
        return this.add(dispose)
    }

    /** A new function per subscription that forwards arguments and the call context. */
    private static exclusive(handler: (...args: never[]) => void, context?: unknown) {
        return function (this: unknown, ...args: never[]) {
            handler.apply(context ?? this, args)
        }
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

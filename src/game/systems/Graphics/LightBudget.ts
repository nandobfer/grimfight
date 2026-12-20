/**
 * Caps the concurrent dynamic lights of FX and projectiles. Pure: the scene's light manager
 * is reached through a small factory, so the budget is testable without Phaser.
 */

export interface LightFactory<L> {
    add(x: number, y: number, radius: number, color: number, intensity: number): L | undefined
    remove(light: L): void
}

export class LightBudget<L> {
    /** Insertion order = age, so trimming drops the oldest lights first. Value: owner's revoke hook. */
    private readonly active = new Map<L, (() => void) | undefined>()

    constructor(
        private readonly factory: LightFactory<L>,
        private limit: number
    ) {}

    get inUse(): number {
        return this.active.size
    }

    get capacity(): number {
        return this.limit
    }

    /**
     * A light, or undefined when the budget is exhausted (the effect then runs unlit).
     * `onRevoked` runs when the budget takes the light back before its owner released it
     * (preset switch), so the owner can stop its tween/listener and forget the light.
     */
    acquire(x: number, y: number, radius: number, color: number, intensity: number, onRevoked?: () => void): L | undefined {
        if (!(this.active.size < this.limit)) return undefined
        const light = this.factory.add(x, y, radius, color, intensity)
        if (light === undefined || light === null) return undefined
        this.active.set(light, onRevoked)
        return light
    }

    /** Idempotent; lights the budget never handed out are left alone. The owner hook is not called. */
    release(light: L | undefined | null): void {
        if (light === undefined || light === null) return
        if (!this.active.delete(light)) return
        this.factory.remove(light)
    }

    owns(light: L): boolean {
        return this.active.has(light)
    }

    /** Make room for a scene's priority lights, preserving their existing handles. */
    reserve(capacity: number, priority: ReadonlySet<L>): void {
        for (const light of this.active.keys()) {
            if (this.active.size <= capacity) break
            if (!priority.has(light)) this.revoke(light)
        }
    }

    /** New cap; lights above it are revoked at once (oldest first) so nothing stacks. */
    setLimit(limit: number): void {
        this.limit = Math.max(0, limit)
        this.trim()
    }

    trim(): void {
        for (const light of [...this.active.keys()]) {
            if (this.active.size <= this.limit) break
            this.revoke(light)
        }
    }

    private revoke(light: L): void {
        const onRevoked = this.active.get(light)
        this.active.delete(light)
        this.factory.remove(light)
        try {
            onRevoked?.()
        } catch (error) {
            console.error("Error releasing a revoked light:", error)
        }
    }

    /** Scene teardown: removes every light and lets each owner drop its resources. */
    clear(): void {
        for (const light of [...this.active.keys()]) this.revoke(light)
    }
}

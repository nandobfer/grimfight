/**
 * Caps the concurrent dynamic lights of FX and projectiles. Pure: the scene's light manager
 * is reached through a small factory, so the budget is testable without Phaser.
 * The fixed arena torches do not go through the budget.
 */

export interface LightFactory<L> {
    add(x: number, y: number, radius: number, color: number, intensity: number): L | undefined
    remove(light: L): void
}

export class LightBudget<L> {
    /** Insertion order = age, so trimming drops the oldest lights first. */
    private readonly active = new Set<L>()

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

    /** A light, or undefined when the budget is exhausted (the effect then runs unlit). */
    acquire(x: number, y: number, radius: number, color: number, intensity: number): L | undefined {
        if (!(this.active.size < this.limit)) return undefined
        const light = this.factory.add(x, y, radius, color, intensity)
        if (light === undefined || light === null) return undefined
        this.active.add(light)
        return light
    }

    /** Idempotent; lights the budget never handed out are left alone. */
    release(light: L | undefined | null): void {
        if (light === undefined || light === null) return
        if (!this.active.delete(light)) return
        this.factory.remove(light)
    }

    owns(light: L): boolean {
        return this.active.has(light)
    }

    /** New cap; lights above it are removed at once (oldest first) so nothing stacks. */
    setLimit(limit: number): void {
        this.limit = Math.max(0, limit)
        this.trim()
    }

    trim(): void {
        for (const light of this.active) {
            if (this.active.size <= this.limit) break
            this.active.delete(light)
            this.factory.remove(light)
        }
    }

    clear(): void {
        for (const light of this.active) this.factory.remove(light)
        this.active.clear()
    }
}

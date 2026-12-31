import { consumePeriodicTicks } from "../../../tools/PeriodicTicks"

export const beastItemId = (owner: string, slot: number, source: string) => `beast:${owner}:${slot}:${source}`

/** The last frame of an encounter has an exclusive upper bound. */
export function advanceProgress(progress: { elapsed: number; hits: number }, dt: number, period: number, expiring = false) {
    const { ticks, remainderMs } = consumePeriodicTicks(progress.elapsed, dt, period)
    const earned = expiring && remainderMs === 0 ? Math.max(0, ticks - 1) : ticks
    progress.elapsed = remainderMs
    progress.hits += earned
    return earned
}

/** Kept on the equipped copy across modifier scope renewals. Only consumption crosses unequips. */
export class AdventureCombatProgress {
    hits = 0
    elapsed = 0
    readonly preview = false
    constructor(
        private id: string,
        private consumed: Set<string>,
        private record: (id: string) => void,
    ) {}

    replica(owner: string, slot: number, spent: boolean) {
        const id = beastItemId(owner, slot, this.id)
        if (spent) this.consumed.add(id)
        return new AdventureCombatProgress(id, this.consumed, this.record)
    }

    get spent() {
        return this.consumed.has(this.id)
    }
    set spent(value: boolean) {
        if (!value || this.spent) return
        this.consumed.add(this.id)
        this.record(this.id)
    }
}

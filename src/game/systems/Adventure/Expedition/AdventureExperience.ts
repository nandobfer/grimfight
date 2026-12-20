import { progression } from "./AdventureBalance"

export type Experience = { level: number; xp: number; total: number }
export type SourceXP = { id: string; strong: boolean }
export const requirement = (level: number, curve = progression) => curve.first + (level - 1) * curve.step
export const companionLevel = (level: number, floor: number) => (floor === 1 ? 1 : Math.max(1, level - 1))

export function validExperience(p: Experience) {
    return (
        !!p &&
        [p.level, p.xp, p.total, requirement(p.level)].every(Number.isSafeInteger) &&
        p.level >= 1 &&
        p.xp >= 0 &&
        p.xp < requirement(p.level) &&
        p.total >= p.xp
    )
}

export function entryProgress(save?: { config: { floor: number }; experience?: Experience }): Experience {
    return save?.experience ?? { level: save ? save.config.floor + 1 : 1, xp: 0, total: 0 }
}

// A floor owns the unclaimed sources. Only the accumulated progress crosses the stairs.
export class AdventureExperience {
    private readonly rewards = new Map<string, number>()
    private readonly joined = new Map<number, number>()
    private state: Experience
    constructor(
        initial = entryProgress(),
        private readonly curve = progression,
    ) {
        this.state = { ...initial }
    }
    get progress(): Readonly<Experience> {
        return this.state
    }
    snapshot() {
        return { ...this.state }
    }
    join(serial: number, earned = 0) {
        this.joined.set(serial, this.state.total - earned)
    }
    leave(serial: number) {
        this.joined.delete(serial)
    }
    earned(serial: number) {
        return this.state.total - (this.joined.get(serial) ?? this.state.total)
    }
    sync(progress: Experience) {
        this.state = { ...progress }
    }

    prepare(floor: number, sources: SourceXP[]) {
        const c = this.curve,
            growth = 1 + c.growth * (floor - 1)
        const weight = (s: SourceXP) => (s.strong ? c.strong : c.common)
        const sum = sources.reduce((n, s) => n + weight(s), 0)
        const budget = Math.max(sources.length, Math.round(c.budget * growth))
        // Cumulative rounding keeps the exact budget, independent of kill order.
        let used = 0,
            cumulative = 0
        for (const s of sources) {
            cumulative += weight(s)
            const next = Math.round(((budget - sources.length) * cumulative) / sum)
            this.rewards.set(s.id, 1 + next - used)
            used = next
        }
        this.rewards.set("king", Math.round(c.boss * growth))
    }
    claim(id: string) {
        const amount = this.rewards.get(id)
        if (!amount) return 0
        this.rewards.delete(id)
        let { level, xp, total } = this.state
        xp += amount
        while (xp >= requirement(level, this.curve)) {
            xp -= requirement(level, this.curve)
            level++
        }
        this.state = { level, xp, total: total + amount }
        return amount
    }
}

import { progression } from "./AdventureBalance"

export type Experience = { level: number; xp: number; total: number }
export type SourceXP = { id: string; strong: boolean }
export const requirement = (level: number, curve = progression) => curve.first + (level - 1) * curve.step
/** A companion joins one level below the heroes, never below the first level. */
export const companionLevel = (level: number) => Math.max(1, level - 1)
/** Only for checkpoints written before GRI-232, which kept no companion progress. */
export const legacyCompanionLevel = (level: number, floor: number) => (floor === 1 ? 1 : companionLevel(level))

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

export function entryProgress(save?: { experience?: Experience }): Experience {
    return { ...(save?.experience ?? { level: 1, xp: 0, total: 0 }) }
}

/**
 * Floor on which an older checkpoint's companions were last seen: an autosave carries the materialized
 * floor; a stair checkpoint names the next floor before the scene is rebuilt.
 */
export const capturedFloor = (save: { config: { floor: number }; floor?: unknown }) =>
    save.floor ? save.config.floor : Math.max(1, save.config.floor - 1)

/** A saved companion keeps its own progress; older checkpoints keep the level they showed on `floor`, with an empty bar. */
export function memberProgress(m: { experience?: Experience; earned?: number }, party: Experience, floor: number): Experience {
    return m.experience ? { ...m.experience } : { level: legacyCompanionLevel(party.level, floor), xp: 0, total: m.earned ?? 0 }
}

export function gain(p: Experience, amount: number, curve = progression): Experience {
    let { level, xp } = p
    xp += amount
    while (xp >= requirement(level, curve)) {
        xp -= requirement(level, curve)
        level++
    }
    return { level, xp, total: p.total + amount }
}

// A floor owns the unclaimed sources. Only the accumulated progress crosses the stairs.
// Heroes share the party progress; each companion levels through its own bar from the moment it joins.
export class AdventureExperience {
    private readonly rewards = new Map<string, number>()
    private readonly members = new Map<number, Experience>()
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
    join(serial: number, progress?: Experience) {
        this.members.set(serial, { ...(progress ?? { level: companionLevel(this.state.level), xp: 0, total: 0 }) })
    }
    leave(serial: number) {
        this.members.delete(serial)
    }
    member(serial: number): Experience | undefined {
        const m = this.members.get(serial)
        return m && { ...m }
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
        this.state = gain(this.state, amount, this.curve)
        for (const [serial, m] of this.members) this.members.set(serial, gain(m, amount, this.curve))
        return amount
    }
}

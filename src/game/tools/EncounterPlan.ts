// src/game/tools/EncounterPlan.ts
import { scaleMonsterStats, scaledMonsterBaseScale, type CreatureProfile } from "../creature/CreatureProfile"
import { computeCR, type StatsLike } from "./ChallengeRating"
import type { RNG } from "./RNG"
import { isBossFloor } from "./BossFloor"
import { ENCOUNTER_MAX_MONSTERS } from '../systems/Arena/ArenaPresets'

export { ENCOUNTER_BOSS_FLOOR_INTERVAL, isBossFloor } from "./BossFloor"

/** What the planner needs from a monster kind: name, base stats and base challenge rating. */
export interface EncounterMonsterDefinition {
    readonly name: string
    readonly challengeRating: number
    /** Scale cap the live monster applies (`Monster.maxScale`). */
    readonly maxScale?: number
    stats(): CreatureProfile
}

export { ENCOUNTER_MAX_MONSTERS }

/** One list for every floor, or separate candidates for ordinary and boss floors. */
export type EncounterCandidates =
    | readonly EncounterMonsterDefinition[]
    | { readonly normal: readonly EncounterMonsterDefinition[]; readonly boss: readonly EncounterMonsterDefinition[] }

function candidatesOf(candidates: EncounterCandidates, boss: boolean): readonly EncounterMonsterDefinition[] {
    if ("normal" in candidates && !Array.isArray(candidates)) return boss ? candidates.boss : candidates.normal
    return candidates as readonly EncounterMonsterDefinition[]
}
export const ENCOUNTER_MIN_GROUP = 2
export const ENCOUNTER_CR_TOLERANCE = 0.35

export function encounterTargetCR(floor: number): number {
    return Math.max(1, floor)
}


/** One monster of the plan: which kind, and the scaling steps that take it to its share. */
export interface PlannedMonster {
    readonly name: string
    /** Multipliers applied in order with `scaleStats(mult)` + `scaleSize(mult / 2)`. */
    readonly scaleSteps: number[]
    /** Boss target CR (`makeBoss`), only on boss floors. */
    readonly bossTargetCR?: number
    /** Challenge rating the instantiated monster will report. */
    challengeRating: number
    /** Base scale the instantiated monster will have. */
    baseScale: number
}

export interface EncounterPlan {
    readonly isBoss: boolean
    readonly targetCR: number
    readonly monsters: PlannedMonster[]
}

interface Draft extends PlannedMonster {
    readonly definition: EncounterMonsterDefinition
    readonly stats: CreatureProfile
    readonly scaleSteps: number[]
}

function crOf(stats: StatsLike): number {
    return computeCR(stats)
}

function draftOf(definition: EncounterMonsterDefinition): Draft {
    const stats = definition.stats()
    return {
        name: definition.name,
        definition,
        stats,
        scaleSteps: [],
        challengeRating: definition.challengeRating,
        baseScale: stats.baseScale,
    }
}

/** Mirrors the live "scale to a target CR without boss visuals" (mini-boss) step. */
function scaleDraftToCR(draft: Draft, targetCR: number): void {
    const base = Math.max(0.1, crOf(draft.stats))
    const mult = Math.max(1, targetCR / base)
    scaleMonsterStats(draft.stats, mult)
    draft.challengeRating = crOf(draft.stats)
    draft.baseScale = scaledMonsterBaseScale(draft.baseScale, mult / 2, draft.definition.maxScale)
    draft.scaleSteps.push(mult)
}

function publish(draft: Draft): PlannedMonster {
    return {
        name: draft.name,
        scaleSteps: [...draft.scaleSteps],
        bossTargetCR: draft.bossTargetCR,
        challengeRating: draft.challengeRating,
        baseScale: draft.baseScale,
    }
}

function pickBoss(rng: RNG, definitions: readonly EncounterMonsterDefinition[], targetCR: number): PlannedMonster {
    const definition = rng.pick([...definitions])
    const stats = definition.stats()
    const base = Math.max(0.1, crOf(stats))
    const mult = Math.max(1, targetCR / base)
    scaleMonsterStats(stats, mult)

    return {
        name: definition.name,
        scaleSteps: [],
        bossTargetCR: targetCR,
        challengeRating: crOf(stats),
        baseScale: scaledMonsterBaseScale(stats.baseScale, mult, definition.maxScale),
    }
}

/**
 * Decides an encounter from monster definitions only: no monster is built while picking,
 * scaling or discarding. `rng` is consumed in the same order as the live encounter, so the
 * caller can keep using it (item rolls) after instantiating the plan.
 */
export function planEncounter(floor: number, rng: RNG, candidates: EncounterCandidates, hardMax = ENCOUNTER_MAX_MONSTERS, reserveAtCap = true): EncounterPlan {
    const targetCR = encounterTargetCR(floor)

    if (isBossFloor(floor)) {
        return { isBoss: true, targetCR, monsters: [pickBoss(rng, candidatesOf(candidates, true), targetCR)] }
    }
    const definitions = candidatesOf(candidates, false)

    const pool = definitions.map((definition) => ({ definition, cr: definition.challengeRating })).sort((a, b) => a.cr - b.cr)
    const minCR = pool[0]?.cr ?? 1

    // Choose the group size within the arena budget and available CR.
    const tol = ENCOUNTER_CR_TOLERANCE
    // must satisfy: count * minCR <= targetCR + tol  (we can scale UP, not down)
    let maxByCR = Math.floor((targetCR + tol) / Math.max(1e-6, minCR))
    maxByCR = Math.max(1, Math.min(hardMax, maxByCR))

    let count: number
    if (maxByCR <= 1) {
        count = 1 // floor too low to place ≥2 minimum-CR units
    } else {
        // pick 2..maxByCR with a soft peak around the middle (triangular weights)
        const lo = ENCOUNTER_MIN_GROUP,
            hi = maxByCR
        const n = hi - lo + 1
        const weights = Array.from({ length: n }, (_, i) => 1 + Math.min(i, n - 1 - i))
        const sumW = weights.reduce((a, b) => a + b, 0)
        let r = rng.next() * sumW
        let idx = 0
        for (; idx < n; idx++) {
            r -= weights[idx]
            if (r <= 0) break
        }
        count = lo + Math.min(idx, n - 1)
    }

    // Scaling also increases health, so the final CR correction routinely drops one
    // candidate. Only a roll for the full group can draft a spare, and only within
    // budget. The scripted demo already includes its spare in the supplied count.
    if (reserveAtCap && hardMax > 1 && count === hardMax && (count + 1) * minCR <= targetCR + tol) count++

    // ---- split targetCR into `count` shares, each ≥ minCR ----
    while (count > 1 && minCR * count > targetCR + tol) count--

    const baseReserve = minCR * count
    const extra = Math.max(0, targetCR - baseReserve)
    const ws = Array.from({ length: count }, () => Math.max(1e-6, rng.next()))
    const wSum = ws.reduce((a, b) => a + b, 0)
    const shares = ws.map((w) => minCR + extra * (w / wSum))

    // ---- pick a kind for each share, scale up to share (mini-boss) ----
    const out: Draft[] = []
    const used = new Set<EncounterMonsterDefinition>() // diversity in this encounter
    let sum = 0

    for (let i = 0; i < count; i++) {
        const share = shares[i]
        // Weighted random selection: prefer monsters closer to share CR, but allow variety
        let fit = pool.filter((p) => p.cr <= share)

        // Diversity boost: if we have unused monsters, prefer those (unless we're down to last slot)
        if (used.size > 0 && i < count - 1) {
            const unused = fit.filter((p) => !used.has(p.definition))
            if (unused.length > 0) fit = unused
        }

        let pick: (typeof pool)[number]
        if (!fit.length) {
            pick = pool[0]
        } else {
            // Quadratic weight: monsters at 80-100% of share get highest weight
            const weights = fit.map((p) => Math.pow(p.cr / Math.max(1e-6, share), 2))
            const totalWeight = weights.reduce((a, b) => a + b, 0)
            let r = rng.next() * totalWeight
            let idx = 0
            for (; idx < fit.length; idx++) {
                r -= weights[idx]
                if (r <= 0) break
            }
            pick = fit[Math.min(idx, fit.length - 1)]
        }

        const draft = draftOf(pick.definition)
        used.add(pick.definition)

        if (draft.challengeRating + 1e-3 < share) scaleDraftToCR(draft, share)
        out.push(draft)
        sum += draft.challengeRating
    }

    // tighten to target by adjusting the last one
    const last = out[out.length - 1]
    if (last) {
        const delta = targetCR - sum
        if (out.length > hardMax || (delta < -tol && out.length > 1)) {
            // A spare and a CR overshoot share one cut. Rebalance only the published group.
            out.sort((a, b) => a.challengeRating - b.challengeRating)
            out.shift()
            const need = targetCR - out.reduce((acc, m) => acc + m.challengeRating, 0)
            const last2 = out[out.length - 1]
            if (last2 && need > 0) scaleDraftToCR(last2, last2.challengeRating + need)
        } else if (delta > tol) {
            scaleDraftToCR(last, last.challengeRating + delta)
        }
    }

    return { isBoss: false, targetCR, monsters: out.map(publish) }
}

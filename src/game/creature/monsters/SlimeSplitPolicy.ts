/**
 * Slime split policy (Phaser-free).
 *
 * A Slime splits when its health crosses its split threshold or when it casts
 * Ooze Bloom. Growth before the cast-split used to keep every half above the
 * minimum size, so each cast doubled the population forever. Two limits now
 * bound it, both decided before any clone is created:
 *
 * - Lineage generations: the encounter Slime starts at generation 0 and both
 *   halves of a split move to the next generation. A lineage stops splitting
 *   (and stops growing) once it reaches the generation limit, so it can never
 *   produce more than `maxSplitClonesPerLineage` clones in a round.
 * - Active clone cap: a safety net shared by every lineage of the same team, so
 *   several Slimes splitting at once cannot flood the arena.
 *
 * The minimum display size rule is kept: tiny halves do not split by damage.
 */

export const SLIME_MAX_SPLIT_GENERATIONS = 3
export const SLIME_MAX_ACTIVE_SPLIT_CLONES = 16

export type SlimeSplitLimits = {
    maxGenerations: number
    maxActiveClones: number
}

export const SLIME_SPLIT_LIMITS: Readonly<SlimeSplitLimits> = Object.freeze({
    maxGenerations: SLIME_MAX_SPLIT_GENERATIONS,
    maxActiveClones: SLIME_MAX_ACTIVE_SPLIT_CLONES,
})

export type SlimeSplitInput = {
    /** Split generation of the Slime trying to split (0 = encounter Slime). */
    generation: number
    /** Active split clones currently alive in the Slime's team. */
    activeClones: number
    /** Display size the Slime would have when splitting (after growth, for casts). */
    displaySize: number
    minimumDisplaySize: number
}

export type SlimeSplitRefusal = "generation-limit" | "population-cap" | "minimum-size"

export type SlimeSplitDecision = { allowed: true; nextGeneration: number } | { allowed: false; reason: SlimeSplitRefusal }

/** Whether the lineage may still grow and split at this generation. */
export function canSlimeGrow(generation: number, limits: SlimeSplitLimits = SLIME_SPLIT_LIMITS): boolean {
    return generation < limits.maxGenerations
}

/** Single decision point for every split, taken before a clone is instantiated. */
export function evaluateSlimeSplit(input: SlimeSplitInput, limits: SlimeSplitLimits = SLIME_SPLIT_LIMITS): SlimeSplitDecision {
    if (!canSlimeGrow(input.generation, limits)) return { allowed: false, reason: "generation-limit" }
    if (input.activeClones >= limits.maxActiveClones) return { allowed: false, reason: "population-cap" }
    if (input.displaySize <= input.minimumDisplaySize) return { allowed: false, reason: "minimum-size" }

    return { allowed: true, nextGeneration: input.generation + 1 }
}

/** Upper bound of clones a single encounter Slime can create in one round. */
export function maxSplitClonesPerLineage(maxGenerations: number = SLIME_MAX_SPLIT_GENERATIONS): number {
    return Math.pow(2, Math.max(0, maxGenerations)) - 1
}

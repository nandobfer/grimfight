import {
    STORE_BASE_WEIGHT,
    STORE_GROUP_INFLUENCE_WEIGHT,
    STORE_OWNED_WEIGHT,
    STORE_PRD_CHANCES,
    STORE_PRD_MAX_MISSES,
    STORE_SHARED_TRAIT_WEIGHT,
    STORE_STAGE_COMPLETION_WEIGHT,
} from "./StoreReroll"

/** Lightweight view of one board unit: no combatant is built or changed. */
export interface StoreBoardUnit {
    name: string
    level: number
    /** Still contributes traits and ownership, but unavailable for another merge. */
    merging?: boolean
    /** Traits granted by equipped items (for example Sinergizer). */
    grantedTraits?: readonly string[]
}

/** Lightweight view of one tavern (bench) copy. Tavern copies never add traits. */
export interface StoreBenchUnit {
    name: string
    level: number
}

export interface StoreTraitDefinition {
    name: string
    comp: readonly string[]
    /** Stages registered by the trait class, in any order. */
    stages: readonly number[]
}

export interface StoreOfferContext {
    board: readonly StoreBoardUnit[]
    bench: readonly StoreBenchUnit[]
    traits: readonly StoreTraitDefinition[]
}

export interface WeightedCandidate<T> {
    value: T
    weight: number
}

interface TraitState {
    definition: StoreTraitDefinition
    memberNames: Set<string>
    activeStage: number
    maxStage: number
    complete: boolean
}

function sortedStages(stages: readonly number[]): number[] {
    return [...stages].filter((stage) => Number.isFinite(stage)).sort((a, b) => a - b)
}

function activeStageFor(count: number, stages: readonly number[]): number {
    let active = 0
    for (const stage of stages) {
        if (count >= stage) active = stage
        else break
    }
    return active
}

/** A new offer completes a merge when it forms a triplet with copies already in board and bench. */
export function completesCharacterMerge(boardMatches: number, benchMatches: number): boolean {
    return boardMatches + benchMatches >= 2
}

/** Picks one candidate proportionally to its positive weight using a uniform roll in [0, 1). */
export function weightedPick<T>(candidates: readonly WeightedCandidate<T>[], roll: number): T {
    const usable = candidates.filter((candidate) => candidate.weight > 0 && Number.isFinite(candidate.weight))
    if (usable.length === 0) throw new Error("No weighted candidate available")

    const total = usable.reduce((sum, candidate) => sum + candidate.weight, 0)
    const target = Math.min(Math.max(roll, 0), 1) * total
    let cumulative = 0
    for (const candidate of usable) {
        cumulative += candidate.weight
        if (target < cumulative) return candidate.value
    }
    return usable[usable.length - 1].value
}

export function storePrdChance(misses: number): number {
    const index = Math.min(Math.max(Math.floor(misses), 0), STORE_PRD_MAX_MISSES)
    return STORE_PRD_CHANCES[index]
}

export function shouldDirectStoreOffer(misses: number, roll: number): boolean {
    return roll < storePrdChance(misses)
}

export function nextStorePrdMisses(misses: number, hasRelevantOffer: boolean): number {
    if (hasRelevantOffer) return 0
    const current = Math.min(Math.max(Math.floor(misses), 0), STORE_PRD_MAX_MISSES)
    return Math.min(current + 1, STORE_PRD_MAX_MISSES)
}

/**
 * Chooses the names of the affinity-influenced slots. The PRD is evaluated once per refresh;
 * when it directs, one eligible slot draws only from its relevant candidates. Every slot still
 * consumes a single weighted draw, and the direction never falls back to a uniform slot.
 */
export function chooseInfluencedOfferNames(
    allCandidates: readonly WeightedCandidate<string>[],
    relevantCandidatesBySlot: readonly (readonly WeightedCandidate<string>[])[],
    misses: number,
    draw: () => number,
    usePrd = true,
): string[] {
    let directedSlot = -1
    if (usePrd && shouldDirectStoreOffer(misses, draw())) {
        const eligible = relevantCandidatesBySlot
            .map((candidates, index) => (candidates.length > 0 ? index : -1))
            .filter((index) => index >= 0)
        if (eligible.length === 1) directedSlot = eligible[0]
        else if (eligible.length > 1) directedSlot = draw() < 0.5 ? eligible[0] : eligible[eligible.length - 1]
    }

    return relevantCandidatesBySlot.map((relevant, index) =>
        weightedPick(index === directedSlot ? relevant : allCandidates, draw()),
    )
}

export function hasStoreAffinityContext(context: StoreOfferContext): boolean {
    return context.board.length > 0 || context.bench.length > 0
}

/**
 * Projection of the current team for store offers. Reads only the passed snapshot and never
 * changes the team, its traits or its items.
 */
export class StoreOfferAffinity {
    private readonly traits: TraitState[]
    private readonly boardNames: Set<string>
    private readonly ownedNames: Set<string>
    private readonly boardLevels: Map<string, Set<number>>
    private readonly benchLevels: Map<string, Set<number>>
    private readonly copies: Map<string, number>

    constructor(private readonly context: StoreOfferContext) {
        this.boardNames = new Set(context.board.map((unit) => unit.name))
        this.ownedNames = new Set([...this.boardNames, ...context.bench.map((unit) => unit.name)])
        this.boardLevels = new Map()
        this.benchLevels = new Map()
        this.copies = new Map()

        for (const unit of context.board) {
            if (unit.merging) continue
            this.addLevel(this.boardLevels, unit.name, unit.level)
            this.addCopy(unit.name, unit.level)
        }
        for (const unit of context.bench) {
            this.addLevel(this.benchLevels, unit.name, unit.level)
            this.addCopy(unit.name, unit.level)
        }

        this.traits = context.traits.map((definition) => {
            const stages = sortedStages(definition.stages)
            const maxStage = stages.length > 0 ? stages[stages.length - 1] : 0
            const memberNames = new Set<string>()
            for (const unit of context.board) {
                if (definition.comp.includes(unit.name) || unit.grantedTraits?.includes(definition.name)) {
                    memberNames.add(unit.name)
                }
            }
            const activeStage = activeStageFor(memberNames.size, stages)
            return {
                definition,
                memberNames,
                activeStage,
                maxStage,
                complete: activeStage >= maxStage,
            }
        })
    }

    private addLevel(levels: Map<string, Set<number>>, name: string, level: number) {
        let set = levels.get(name)
        if (!set) levels.set(name, (set = new Set()))
        set.add(level)
    }

    private addCopy(name: string, level: number) {
        const key = `${name}:${level}`
        this.copies.set(key, (this.copies.get(key) ?? 0) + 1)
    }

    private naturalTraits(name: string): TraitState[] {
        return this.traits.filter((trait) => trait.definition.comp.includes(name))
    }

    private boardHasCopy(name: string, level: number): boolean {
        return this.boardLevels.get(name)?.has(level) ?? false
    }

    private completesMerge(name: string, level: number): boolean {
        const boardMatches = this.boardLevels.get(name)?.has(level)
            ? this.context.board.filter((unit) => !unit.merging && unit.name === name && unit.level === level).length
            : 0
        const benchMatches = this.benchLevels.get(name)?.has(level)
            ? this.context.bench.filter((unit) => unit.name === name && unit.level === level).length
            : 0
        return completesCharacterMerge(boardMatches, benchMatches)
    }

    /** Whether the offered name shares any natural trait with a field member. */
    sharesTrait(name: string): boolean {
        return this.naturalTraits(name).some((trait) => trait.memberNames.size > 0)
    }

    /** Same name and level as a unit already in the field. */
    isEvolution(name: string, level: number): boolean {
        return this.boardHasCopy(name, level)
    }

    /** The purchase would complete a valid merge with field and/or tavern copies. */
    isFusion(name: string, level: number): boolean {
        return this.completesMerge(name, level)
    }

    /** Adds a distinct name to a trait that is already active and still has a higher stage to reach. */
    isTraitProgress(name: string): boolean {
        for (const trait of this.naturalTraits(name)) {
            if (trait.memberNames.size === 0 || trait.memberNames.has(name)) continue
            if (trait.activeStage > 0 && !trait.complete) return true
        }
        return false
    }

    /** Adds a distinct name that reaches the first stage of a trait still inactive in the field. */
    isFirstStageActivation(name: string): boolean {
        for (const trait of this.naturalTraits(name)) {
            if (trait.memberNames.size === 0 || trait.memberNames.has(name) || trait.activeStage > 0) continue
            const projectedStage = activeStageFor(trait.memberNames.size + 1, sortedStages(trait.definition.stages))
            if (projectedStage > trait.activeStage) return true
        }
        return false
    }

    /** A relevant offer progresses an active trait, duplicates a field unit or completes a merge. */
    isRelevant(name: string, level: number): boolean {
        return this.isEvolution(name, level) || this.isFusion(name, level) || this.isTraitProgress(name)
    }

    /** Relative weight of a candidate name; the level only affects relevance, not the weight. */
    weight(name: string): number {
        let shared = 0
        let influence = 0
        let completesStage = false

        for (const trait of this.naturalTraits(name)) {
            if (trait.memberNames.size === 0) continue
            shared += 1
            if (!trait.complete) {
                influence += STORE_GROUP_INFLUENCE_WEIGHT * (trait.memberNames.size - 1) / trait.memberNames.size
            }
            if (!trait.memberNames.has(name)) {
                const projectedCount = trait.memberNames.size + 1
                const projectedStage = activeStageFor(projectedCount, sortedStages(trait.definition.stages))
                if (projectedStage > trait.activeStage) completesStage = true
            }
        }

        return STORE_BASE_WEIGHT
            + shared * STORE_SHARED_TRAIT_WEIGHT
            + influence
            + (completesStage ? STORE_STAGE_COMPLETION_WEIGHT : 0)
            + (this.ownedNames.has(name) ? STORE_OWNED_WEIGHT : 0)
    }

    weights(names: readonly string[]): WeightedCandidate<string>[] {
        return names.map((name) => ({ value: name, weight: this.weight(name) }))
    }

    relevant(names: readonly string[], level: number): WeightedCandidate<string>[] {
        return names
            .filter((name) => this.isRelevant(name, level))
            .map((name) => ({ value: name, weight: this.weight(name) }))
    }
}

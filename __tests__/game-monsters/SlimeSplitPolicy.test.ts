import { describe, expect, it } from "vitest"
import {
    SLIME_MAX_ACTIVE_SPLIT_CLONES,
    SLIME_MAX_SPLIT_GENERATIONS,
    SLIME_SPLIT_LIMITS,
    canSlimeGrow,
    evaluateSlimeSplit,
    maxSplitClonesPerLineage,
} from "../../src/game/creature/monsters/SlimeSplitPolicy"

const minimumDisplaySize = 16
const roomy = { generation: 0, activeClones: 0, displaySize: minimumDisplaySize * 4, minimumDisplaySize }

describe("Slime split policy", () => {
    it("allows a split inside every limit and moves to the next generation", () => {
        const decision = evaluateSlimeSplit({ ...roomy, generation: SLIME_MAX_SPLIT_GENERATIONS - 1, activeClones: SLIME_MAX_ACTIVE_SPLIT_CLONES - 1 })
        expect(decision).toEqual({ allowed: true, nextGeneration: SLIME_MAX_SPLIT_GENERATIONS })
    })

    it("refuses once the lineage reached the generation limit", () => {
        expect(evaluateSlimeSplit({ ...roomy, generation: SLIME_MAX_SPLIT_GENERATIONS })).toEqual({ allowed: false, reason: "generation-limit" })
        expect(evaluateSlimeSplit({ ...roomy, generation: SLIME_MAX_SPLIT_GENERATIONS + 3 })).toEqual({ allowed: false, reason: "generation-limit" })
    })

    it("refuses once the team reached the active clone cap", () => {
        expect(evaluateSlimeSplit({ ...roomy, activeClones: SLIME_MAX_ACTIVE_SPLIT_CLONES })).toEqual({ allowed: false, reason: "population-cap" })
    })

    it("refuses halves at or below the minimum display size", () => {
        expect(evaluateSlimeSplit({ ...roomy, displaySize: minimumDisplaySize })).toEqual({ allowed: false, reason: "minimum-size" })
    })

    it("checks the generation limit before the cap and the size, so the reason is stable", () => {
        const everythingExceeded = { generation: SLIME_MAX_SPLIT_GENERATIONS, activeClones: SLIME_MAX_ACTIVE_SPLIT_CLONES, displaySize: 0, minimumDisplaySize }
        expect(evaluateSlimeSplit(everythingExceeded)).toEqual({ allowed: false, reason: "generation-limit" })
        expect(evaluateSlimeSplit({ ...everythingExceeded, generation: 0 })).toEqual({ allowed: false, reason: "population-cap" })
    })

    it("stops growth exactly when the lineage can no longer split", () => {
        expect(canSlimeGrow(SLIME_MAX_SPLIT_GENERATIONS - 1)).toBe(true)
        expect(canSlimeGrow(SLIME_MAX_SPLIT_GENERATIONS)).toBe(false)
    })

    it("honours custom limits", () => {
        const limits = { maxGenerations: 1, maxActiveClones: 1 }
        expect(evaluateSlimeSplit(roomy, limits).allowed).toBe(true)
        expect(evaluateSlimeSplit({ ...roomy, generation: 1 }, limits).allowed).toBe(false)
        expect(evaluateSlimeSplit({ ...roomy, activeClones: 1 }, limits).allowed).toBe(false)
    })

    it("bounds the clones of one lineage by a finite value that grows with the generations", () => {
        const bound = maxSplitClonesPerLineage()
        expect(Number.isFinite(bound)).toBe(true)
        expect(bound).toBe(maxSplitClonesPerLineage(SLIME_SPLIT_LIMITS.maxGenerations))
        expect(maxSplitClonesPerLineage(0)).toBe(0)
        expect(maxSplitClonesPerLineage(SLIME_MAX_SPLIT_GENERATIONS + 1)).toBeGreaterThan(bound)
    })
})

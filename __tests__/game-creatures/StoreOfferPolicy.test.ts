import { describe, expect, it, vi } from "vitest"
import {
    chooseInfluencedOfferNames,
    completesCharacterMerge,
    nextStorePrdMisses,
    shouldDirectStoreOffer,
    storePrdChance,
    StoreOfferAffinity,
    weightedPick,
    type StoreOfferContext,
    type StoreTraitDefinition,
} from "../../src/game/creature/character/StoreOfferPolicy"
import {
    STORE_BASE_WEIGHT,
    STORE_GROUP_INFLUENCE_WEIGHT,
    STORE_OWNED_WEIGHT,
    STORE_PRD_CHANCES,
    STORE_PRD_MAX_MISSES,
    STORE_SHARED_TRAIT_WEIGHT,
    STORE_STAGE_COMPLETION_WEIGHT,
} from "../../src/game/creature/character/StoreReroll"

const trait = (name: string, comp: string[], stages: number[]): StoreTraitDefinition => ({ name, comp, stages })

const base = STORE_BASE_WEIGHT
const shared = STORE_SHARED_TRAIT_WEIGHT
const stage = STORE_STAGE_COMPLETION_WEIGHT
const owned = STORE_OWNED_WEIGHT
const influence = STORE_GROUP_INFLUENCE_WEIGHT

function affinity(context: Partial<StoreOfferContext>) {
    return new StoreOfferAffinity({ board: [], bench: [], traits: [], ...context })
}

describe("store affinity weights", () => {
    it("adds the shared-trait weight for each shared natural trait", () => {
        const traits = [
            trait("One", ["candidate", "ally"], [10, 20]),
            trait("Two", ["candidate", "ally2"], [10, 20]),
            trait("Three", ["candidate", "ally3"], [10, 20]),
        ]
        for (const sharedCount of [0, 1, 2, 3]) {
            const board = ["ally", "ally2", "ally3"].slice(0, sharedCount).map((name) => ({ name, level: 1 }))
            const policy = affinity({ board, traits })
            expect(policy.weight("candidate")).toBeCloseTo(base + sharedCount * shared)
        }
    })

    it("grows smoothly with distinct members while the trait still has a stage to reach", () => {
        const traits = [trait("Group", ["candidate", "m1", "m2", "m3", "m4", "m5"], [10, 20])]
        for (const count of [1, 2, 3, 4, 5]) {
            const board = Array.from({ length: count }, (_, index) => ({ name: `m${index + 1}`, level: 1 }))
            const policy = affinity({ board, traits })
            const growth = influence * (count - 1) / count
            expect(policy.weight("candidate")).toBeCloseTo(base + shared + growth)
        }
    })

    it("stops the member growth at the final stage but keeps the shared weight", () => {
        const traits = [trait("Group", ["candidate", "m1", "m2", "m3"], [2, 3])]
        const policy = affinity({
            board: [
                { name: "m1", level: 1 },
                { name: "m2", level: 1 },
                { name: "m3", level: 1 },
            ],
            traits,
        })
        expect(policy.weight("candidate")).toBeCloseTo(base + shared)
    })

    it("applies the next-stage bonus once even when several traits complete together", () => {
        const traits = [
            trait("First", ["candidate", "m1"], [2, 4]),
            trait("Second", ["candidate", "m2"], [2, 4]),
        ]
        const policy = affinity({ board: [{ name: "m1", level: 1 }, { name: "m2", level: 1 }], traits })
        expect(policy.weight("candidate")).toBeCloseTo(base + 2 * shared + stage)
    })

    it("sums the stage and ownership bonuses once each", () => {
        const traits = [trait("First", ["candidate", "m1"], [2, 4])]
        const policy = affinity({
            board: [{ name: "m1", level: 1 }],
            bench: [{ name: "candidate", level: 3 }, { name: "candidate", level: 1 }],
            traits,
        })
        expect(policy.weight("candidate")).toBeCloseTo(base + shared + stage + owned)
    })

    it("counts repeated copies as one distinct member and gives the ownership bonus once", () => {
        const traits = [trait("Group", ["candidate", "ally"], [2, 4])]
        const one = affinity({ board: [{ name: "ally", level: 1 }], traits })
        const many = affinity({
            board: [
                { name: "ally", level: 1 },
                { name: "ally", level: 2 },
                { name: "ally", level: 3 },
            ],
            traits,
        })
        expect(many.weight("candidate")).toBeCloseTo(one.weight("candidate"))
        expect(many.weight("ally")).toBeCloseTo(one.weight("ally"))
    })

    it("does not count tavern copies as trait composition, only as ownership and fusion", () => {
        const traits = [trait("Group", ["ally", "candidate"], [1, 2, 3])]
        const policy = affinity({ bench: [{ name: "ally", level: 1 }], traits })
        // The tavern copy does not activate Group; the candidate still gets only its own ownership later.
        expect(policy.weight("candidate")).toBeCloseTo(base)
        const ownedCandidate = affinity({ bench: [{ name: "ally", level: 1 }, { name: "candidate", level: 1 }], traits })
        expect(ownedCandidate.weight("candidate")).toBeCloseTo(base + owned)
    })

    it("uses granted traits from equipped items and does not double count a natural and granted source", () => {
        const grantedTraits = [trait("Granted", ["candidate", "natural"], [1, 2])]
        const granted = affinity({
            board: [{ name: "outsider", level: 1, grantedTraits: ["Granted"] }],
            traits: grantedTraits,
        })
        expect(granted.weight("candidate")).toBeCloseTo(base + shared + stage)

        const naturalAndGranted = affinity({
            board: [
                { name: "natural", level: 1, grantedTraits: ["Granted"] },
                { name: "outsider", level: 1, grantedTraits: ["Granted"] },
            ],
            traits: [trait("Granted", ["candidate", "natural"], [2, 3])],
        })
        // Two distinct names, not three sources, for the member curve and stage step.
        expect(naturalAndGranted.weight("candidate")).toBeCloseTo(base + shared + influence * 1 / 2 + stage)
    })

    it("reads the trait's own registered stages without assuming a fixed interval", () => {
        const consecutive = affinity({
            board: [
                { name: "c1", level: 1 },
                { name: "c2", level: 1 },
            ],
            traits: [trait("Consecutive", ["candidate", "c1", "c2"], [2, 3, 4])],
        })
        expect(consecutive.weight("candidate")).toBeCloseTo(base + shared + influence * 1 / 2 + stage)

        const gapped = affinity({
            board: [
                { name: "g1", level: 1 },
                { name: "g2", level: 1 },
            ],
            traits: [trait("Gapped", ["candidate", "g1", "g2"], [2, 4, 8])],
        })
        expect(gapped.weight("candidate")).toBeCloseTo(base + shared + influence * 1 / 2)
    })
})

describe("store offer relevance", () => {
    it("does not reset the PRD for an inactive trait or a first activation", () => {
        const inactive = affinity({
            board: [{ name: "ally", level: 1 }],
            traits: [trait("Group", ["ally", "candidate"], [2, 4])],
        })
        expect(inactive.weight("candidate")).toBeGreaterThan(base)
        expect(inactive.isRelevant("candidate", 1)).toBe(false)

        const firstActivation = affinity({
            board: [{ name: "ally", level: 1 }],
            traits: [trait("Group", ["ally", "candidate"], [2, 4])],
        })
        expect(firstActivation.isRelevant("candidate", 1)).toBe(false)
    })

    it("recognises adding a distinct member to an active incomplete trait, with or without a new stage", () => {
        const traits = [trait("Group", ["ally1", "ally2", "ally3", "candidate"], [2, 4])]
        const activeAtTwo = affinity({
            board: [{ name: "ally1", level: 1 }, { name: "ally2", level: 1 }],
            traits,
        })
        expect(activeAtTwo.isRelevant("candidate", 1)).toBe(true)

        const completing = affinity({
            board: [
                { name: "ally1", level: 1 },
                { name: "ally2", level: 1 },
                { name: "ally3", level: 1 },
            ],
            traits,
        })
        expect(completing.isRelevant("candidate", 1)).toBe(true)
    })

    it("ignores traits that are already complete unless another relevance rule applies", () => {
        const complete = affinity({
            board: [
                { name: "ally1", level: 1 },
                { name: "ally2", level: 1 },
            ],
            traits: [trait("Group", ["ally1", "ally2", "candidate"], [2])],
        })
        expect(complete.isRelevant("candidate", 1)).toBe(false)
        // A copy of a field unit is still relevant even with the trait complete.
        expect(complete.isRelevant("ally1", 1)).toBe(true)
        expect(complete.isRelevant("ally1", 2)).toBe(false)
    })

    it("distinguishes a same-level field copy from a different-level copy", () => {
        const policy = affinity({ board: [{ name: "ally", level: 2 }] })
        expect(policy.isRelevant("ally", 2)).toBe(true)
        expect(policy.isRelevant("ally", 1)).toBe(false)
        expect(policy.isRelevant("ally", 3)).toBe(false)
    })

    it("recognises an immediate merge even with copies only on the tavern or split between board and tavern", () => {
        const benchPair = affinity({ bench: [{ name: "ally", level: 1 }, { name: "ally", level: 1 }] })
        expect(benchPair.isRelevant("ally", 1)).toBe(true)
        expect(benchPair.isRelevant("ally", 2)).toBe(false)

        const singleBench = affinity({ bench: [{ name: "ally", level: 1 }] })
        expect(singleBench.isRelevant("ally", 1)).toBe(false)

        const split = affinity({
            board: [{ name: "ally", level: 2 }],
            bench: [{ name: "ally", level: 2 }],
        })
        expect(split.isRelevant("ally", 2)).toBe(true)
        expect(completesCharacterMerge(2, 0)).toBe(true)
        expect(completesCharacterMerge(1, 1)).toBe(true)
        expect(completesCharacterMerge(0, 2)).toBe(true)
        expect(completesCharacterMerge(1, 0)).toBe(false)
        expect(completesCharacterMerge(0, 1)).toBe(false)
    })

    it("separates the trait, evolution and fusion reasons of an offer", () => {
        const traits = [trait("Group", ["ally1", "ally2", "candidate"], [2, 4])]
        const policy = affinity({
            board: [
                { name: "ally1", level: 1 },
                { name: "ally2", level: 1 },
            ],
            bench: [{ name: "ally1", level: 2 }, { name: "ally1", level: 2 }],
            traits,
        })
        expect(policy.isTraitProgress("candidate")).toBe(true)
        expect(policy.isEvolution("ally1", 1)).toBe(true)
        expect(policy.isEvolution("ally1", 2)).toBe(false)
        expect(policy.isFusion("ally1", 2)).toBe(true)
        expect(policy.isTraitProgress("ally1")).toBe(false)
        expect(policy.sharesTrait("candidate")).toBe(true)
        expect(policy.sharesTrait("stranger")).toBe(false)
    })

    it("changes weights and relevance immediately when the composition changes", () => {
        const traits = [trait("Group", ["ally", "candidate"], [2, 4])]
        const empty = affinity({ traits })
        const withAlly = affinity({ board: [{ name: "ally", level: 1 }], traits })
        expect(withAlly.weight("candidate")).toBeGreaterThan(empty.weight("candidate"))
        expect(empty.isRelevant("candidate", 1)).toBe(false)
        expect(withAlly.isRelevant("ally", 1)).toBe(true)
    })
})

describe("proportional draw and PRD", () => {
    it("selects weighted candidates by cumulative intervals and ignores non-positive weights", () => {
        const candidates = [
            { value: "zero", weight: 0 },
            { value: "a", weight: 1 },
            { value: "b", weight: 3 },
        ]
        expect(weightedPick(candidates, 0)).toBe("a")
        expect(weightedPick(candidates, 0.2499)).toBe("a")
        expect(weightedPick(candidates, 0.25)).toBe("b")
        expect(weightedPick(candidates, 0.9999)).toBe("b")
        expect(weightedPick([{ value: "x", weight: 1 }, { value: "y", weight: 1 }], 0.49)).toBe("x")
        expect(weightedPick([{ value: "x", weight: 1 }, { value: "y", weight: 1 }], 0.5)).toBe("y")
        expect(() => weightedPick([{ value: "x", weight: 0 }], 0)).toThrow()
    })

    it("applies the PRD curve by misses and clamps at the guarantee", () => {
        STORE_PRD_CHANCES.forEach((chance, misses) => {
            expect(storePrdChance(misses)).toBe(chance)
            expect(shouldDirectStoreOffer(misses, chance - 0.0001)).toBe(true)
            expect(shouldDirectStoreOffer(misses, chance)).toBe(false)
        })
        expect(storePrdChance(-1)).toBe(STORE_PRD_CHANCES[0])
        expect(storePrdChance(999)).toBe(STORE_PRD_CHANCES[STORE_PRD_MAX_MISSES])
        expect(shouldDirectStoreOffer(STORE_PRD_MAX_MISSES, 0.999999)).toBe(true)
    })

    it("resets misses on a relevant offer and advances to the cap otherwise", () => {
        let misses = 0
        for (let step = 1; step <= STORE_PRD_MAX_MISSES; step++) {
            misses = nextStorePrdMisses(misses, false)
            expect(misses).toBe(step)
        }
        expect(nextStorePrdMisses(misses, false)).toBe(STORE_PRD_MAX_MISSES)
        expect(nextStorePrdMisses(misses, true)).toBe(0)
        expect(nextStorePrdMisses(0, true)).toBe(0)
    })

    it("draws three uniform slots separately and directs one of the two influenced slots at most", () => {
        const all = [
            { value: "plain", weight: 1 },
            { value: "relevant", weight: 2 },
        ]
        const relevant = [{ value: "relevant", weight: 2 }]

        // PRD roll succeeds; only the second influenced slot has a relevant candidate; then two weighted draws.
        const directions = [0, 0.2]
        const result = chooseInfluencedOfferNames(
            all,
            [[], relevant],
            STORE_PRD_MAX_MISSES,
            () => directions.shift() ?? 0,
            true,
        )
        expect(result).toEqual(["plain", "relevant"])
        expect(directions).toEqual([])

        // Without PRD, both influenced slots draw from all candidates.
        const plainRolls = [0.2, 0.2]
        expect(chooseInfluencedOfferNames(all, [[], relevant], 0, () => plainRolls.shift() ?? 0, false)).toEqual([
            "plain",
            "plain",
        ])
    })

    it("chooses among two eligible influenced slots with equal probability and consumes no extra roll for one", () => {
        const all = [
            { value: "plain", weight: 1 },
            { value: "relevant", weight: 2 },
        ]
        const relevant = [{ value: "relevant", weight: 2 }]
        const drawBoth = vi.fn<() => number>()
        drawBoth
            .mockReturnValueOnce(0) // PRD direction
            .mockReturnValueOnce(0.75) // picks the last eligible slot
            .mockReturnValueOnce(0.2) // normal slot draws plain
            .mockReturnValueOnce(0) // directed slot draws relevant
        expect(chooseInfluencedOfferNames(all, [relevant, relevant], 0, drawBoth, true)).toEqual(["plain", "relevant"])
        expect(drawBoth).toHaveBeenCalledTimes(4)

        const drawOne = vi.fn<() => number>()
        drawOne
            .mockReturnValueOnce(0)
            .mockReturnValueOnce(0)
            .mockReturnValueOnce(0.2)
        expect(chooseInfluencedOfferNames(all, [relevant, []], 0, drawOne, true)).toEqual(["relevant", "plain"])
        expect(drawOne).toHaveBeenCalledTimes(3)
    })
})

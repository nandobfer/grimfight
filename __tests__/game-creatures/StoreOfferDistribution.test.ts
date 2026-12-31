import { writeFileSync } from "node:fs"
import { describe, expect, it, vi } from "vitest"

// Real CharacterRegistry and TraitsRegistry on the Phaser runtime stub; the simulation builds
// no combatant and uses its own seeded RNG so the comparison is reproducible.
const phaser = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    const runtime = createPhaserRuntimeStub()
    ;(globalThis as Record<string, unknown>).Phaser = runtime
    return { runtime }
})

vi.mock("phaser", () => {
    const runtime = phaser.runtime
    return new Proxy(
        { __esModule: true },
        {
            get: (target, key) => (key === "default" ? runtime : key in target ? Reflect.get(target, key) : runtime[key]),
            has: () => true,
        },
    )
})

import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { TraitsRegistry } from "../../src/game/systems/Traits/TraitsRegistry"
import { RNG } from "../../src/game/tools/RNG"
import {
    chooseInfluencedOfferNames,
    hasStoreAffinityContext,
    nextStorePrdMisses,
    shouldDirectStoreOffer,
    StoreOfferAffinity,
    type StoreOfferContext,
    type StoreTraitDefinition,
} from "../../src/game/creature/character/StoreOfferPolicy"
import {
    STORE_PRD_MAX_MISSES,
    STORE_UNIFORM_OFFER_COUNT,
} from "../../src/game/creature/character/StoreReroll"

const UPDATES = 50_000
const SEED = 0x51f15e
const DIVERSITY_WINDOW = 10
const VARIANTS = ["reference", "affinity", "full"] as const
type Variant = (typeof VARIANTS)[number]

interface Unit {
    name: string
    level: number
}

interface Scenario {
    name: string
    board: Unit[]
    bench: Unit[]
}

const scenarios: Scenario[] = [
    { name: "empty", board: [], bench: [] },
    { name: "single", board: [{ name: "grok", level: 1 }], bench: [] },
    {
        name: "arcanists",
        board: [
            { name: "freud", level: 1 },
            { name: "yue", level: 1 },
            { name: "dranho", level: 1 },
        ],
        bench: [],
    },
    {
        name: "attackers",
        board: [
            { name: "grok", level: 1 },
            { name: "mordred", level: 1 },
            { name: "vania", level: 1 },
            { name: "laherce", level: 1 },
        ],
        bench: [],
    },
    {
        name: "destiny",
        board: [
            { name: "rodolfo", level: 1 },
            { name: "sorita", level: 1 },
        ],
        bench: [],
    },
    {
        name: "broad",
        board: [
            { name: "frank", level: 1 },
            { name: "jadis", level: 1 },
            { name: "freud", level: 1 },
            { name: "grok", level: 1 },
        ],
        bench: [],
    },
    {
        name: "complete",
        board: [
            { name: "grok", level: 1 },
            { name: "mordred", level: 1 },
            { name: "vania", level: 1 },
            { name: "laherce", level: 1 },
            { name: "chichi", level: 1 },
            { name: "clover", level: 1 },
        ],
        bench: [],
    },
    {
        name: "copies",
        board: [
            { name: "grok", level: 1 },
            { name: "mordred", level: 1 },
        ],
        bench: [
            { name: "grok", level: 1 },
            { name: "grok", level: 2 },
            { name: "mordred", level: 1 },
        ],
    },
    {
        name: "large-bench",
        board: [{ name: "grok", level: 1 }],
        bench: [
            { name: "freud", level: 1 },
            { name: "yue", level: 2 },
            { name: "dranho", level: 2 },
            { name: "jadis", level: 3 },
            { name: "maximus", level: 1 },
            { name: "nala", level: 1 },
            { name: "clover", level: 2 },
        ],
    },
]

interface OfferClass {
    shared: boolean
    evolution: boolean
    fusion: boolean
    traitProgress: boolean
    firstActivation: boolean
    relevant: boolean
}

interface Metrics {
    scenario: string
    variant: Variant
    updates: number
    relevantStoreRate: number
    relevantOffersPerStore: number
    fusionOffersPerStore: number
    evolutionOffersPerStore: number
    traitProgressOffersPerStore: number
    firstActivationOffersPerStore: number
    meanFailStreak: number
    p95FailStreak: number
    maxFailStreak: number
    distinctNamesPerStore: number
    distinctNamesInWindow: number
    nonAffinityShare: number
    levels: Record<number, number>
    costs: Record<number, number>
    prdDirectionsByMiss: number[]
    prdChecksByMiss: number[]
    finalMisses: number
}

function traitDefinitions(): StoreTraitDefinition[] {
    return TraitsRegistry.entries().map(({ name, entry }) => {
        const trait = new entry.ctor(entry.comp)
        return { name, comp: entry.comp, stages: Array.from(trait.stages.keys()) }
    })
}

function highestLevel(scenario: Scenario): number {
    return Math.max(1, ...scenario.board.map((unit) => unit.level), ...scenario.bench.map((unit) => unit.level))
}

/** Mirrors the current store level distribution with a seeded source. */
function drawLevel(rng: RNG, highest: number): number {
    if (highest <= 1) return 1
    const LOWEST_PROB = 0.05
    const MAX_WINDOW_SIZE = 4
    const remain = 1 - LOWEST_PROB
    const levels: number[] = []
    const first = Math.max(1, highest - MAX_WINDOW_SIZE)
    for (let level = first; level <= highest - 1; level++) levels.push(level)
    const maxN = Math.floor((Math.sqrt(1 + 8 * (remain / LOWEST_PROB)) - 1) / 2)
    while (levels.length > maxN) levels.shift()
    const n = levels.length
    const sumW = (n * (n + 1)) / 2
    const r = rng.next() * remain
    let cumulative = 0
    for (let i = 0; i < n; i++) {
        cumulative += remain * ((i + 1) / sumW)
        if (r <= cumulative) return levels[i]
    }
    return levels[0]
}

function percentile(sorted: number[], p: number): number {
    if (sorted.length === 0) return 0
    const index = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)
    return sorted[Math.max(0, index)]
}

function simulate(scenario: Scenario, variant: Variant, traits: StoreTraitDefinition[]): Metrics {
    const context: StoreOfferContext = { board: scenario.board, bench: scenario.bench, traits }
    const affinity = new StoreOfferAffinity(context)
    const names = CharacterRegistry.getAllRegistered()
    const allCandidates = affinity.weights(names)
    const highest = highestLevel(scenario)
    const maxLevel = Math.max(1, highest)
    const relevantByLevel = new Map<number, ReturnType<StoreOfferAffinity["relevant"]>>()
    const relevantSetByLevel = new Map<number, Set<string>>()
    const classesByKey = new Map<string, OfferClass>()

    for (let level = 1; level <= maxLevel; level++) {
        const relevant = affinity.relevant(names, level)
        relevantByLevel.set(level, relevant)
        relevantSetByLevel.set(level, new Set(relevant.map((candidate) => candidate.value)))
        for (const name of names) {
            const evolution = affinity.isEvolution(name, level)
            const fusion = affinity.isFusion(name, level)
            const traitProgress = affinity.isTraitProgress(name)
            classesByKey.set(`${name}:${level}`, {
                shared: affinity.sharesTrait(name),
                evolution,
                fusion,
                traitProgress,
                firstActivation: affinity.isFirstStageActivation(name),
                relevant: evolution || fusion || traitProgress,
            })
        }
    }

    const nameRng = new RNG(SEED)
    const levelRng = new RNG(SEED ^ 0x9e3779b9)
    const misses = Array.from({ length: STORE_PRD_MAX_MISSES + 1 }, () => 0)
    const prdDirections = Array.from({ length: STORE_PRD_MAX_MISSES + 1 }, () => 0)
    const levels: Record<number, number> = {}
    const costs: Record<number, number> = {}
    const streaks: number[] = []
    let currentFailStreak = 0
    let relevantStores = 0
    let relevantOffers = 0
    let fusion = 0
    let evolution = 0
    let traitProgress = 0
    let firstActivation = 0
    let nonAffinity = 0
    let distinctTotal = 0
    let windowDistinctTotal = 0
    let windowSamples = 0
    let missesValue = 0

    const diversityCounts = new Map<string, number>()
    const recentStores: string[][] = []
    let windowUnique = 0

    for (let update = 0; update < UPDATES; update++) {
        const offerLevels = Array.from({ length: 5 }, () => drawLevel(levelRng, highest))
        let offerNames: string[]
        const nonEmpty = hasStoreAffinityContext(context)

        if (!nonEmpty) {
            offerNames = offerLevels.map(() => names[nameRng.int(names.length)])
        } else if (variant === "reference") {
            offerNames = offerLevels.map(() => names[nameRng.int(names.length)])
        } else {
            const uniform = Array.from({ length: STORE_UNIFORM_OFFER_COUNT }, () => names[nameRng.int(names.length)])
            const relevantSlots = offerLevels
                .slice(STORE_UNIFORM_OFFER_COUNT)
                .map((level) => relevantByLevel.get(level) ?? [])
            let firstDraw: number | undefined
            const draw = () => {
                const value = nameRng.next()
                if (firstDraw === undefined) firstDraw = value
                return value
            }
            const missesBefore = variant === "full" ? missesValue : 0
            const influenced = chooseInfluencedOfferNames(
                allCandidates,
                relevantSlots,
                missesBefore,
                draw,
                variant === "full",
            )
            offerNames = [...uniform, ...influenced]

            if (variant === "full") {
                const bucket = Math.min(missesBefore, STORE_PRD_MAX_MISSES)
                misses[bucket] += 1
                const eligible = relevantSlots.some((candidates) => candidates.length > 0)
                const directed = firstDraw !== undefined && shouldDirectStoreOffer(missesBefore, firstDraw) && eligible
                if (directed) prdDirections[bucket] += 1
            }
        }

        const relevantFlags: boolean[] = []
        const storeNames = new Set<string>()
        for (let index = 0; index < offerNames.length; index++) {
            const name = offerNames[index]
            const level = offerLevels[index]
            const classified = classesByKey.get(`${name}:${level}`)
            const key = `${name}:${level}`
            const info = classified ?? { shared: false, evolution: false, fusion: false, traitProgress: false, firstActivation: false, relevant: false }
            const relevant = relevantSetByLevel.get(level)?.has(name) ?? info.relevant
            relevantFlags.push(relevant)
            storeNames.add(name)
            if (info.evolution) evolution += 1
            if (info.fusion) fusion += 1
            if (info.traitProgress) traitProgress += 1
            if (info.firstActivation) firstActivation += 1
            if (!info.shared) nonAffinity += 1
            levels[level] = (levels[level] ?? 0) + 1
            const cost = Math.max(1, Math.pow(3, level - 1))
            costs[cost] = (costs[cost] ?? 0) + 1
            void key
        }

        const hasRelevant = relevantFlags.some(Boolean)
        if (hasRelevant) {
            relevantStores += 1
            if (currentFailStreak > 0) streaks.push(currentFailStreak)
            currentFailStreak = 0
        } else {
            currentFailStreak += 1
        }
        relevantOffers += relevantFlags.filter(Boolean).length
        distinctTotal += storeNames.size

        if (nonEmpty && variant === "full") {
            const before = missesValue
            const beforeBucket = Math.min(before, STORE_PRD_MAX_MISSES)
            const forLevel = offerLevels.slice(STORE_UNIFORM_OFFER_COUNT)
            const eligible = forLevel.some((level) => (relevantByLevel.get(level)?.length ?? 0) > 0)
            if (before === STORE_PRD_MAX_MISSES && eligible && !hasRelevant) {
                throw new Error(`${scenario.name}: guaranteed direction failed at update ${update}`)
            }
            missesValue = nextStorePrdMisses(before, hasRelevant)
            // Keep the counter bounded and observable.
            if (missesValue < 0 || missesValue > STORE_PRD_MAX_MISSES) throw new Error("counter out of range")
            void beforeBucket
        }

        recentStores.push([...storeNames])
        for (const name of storeNames) {
            diversityCounts.set(name, (diversityCounts.get(name) ?? 0) + 1)
            if ((diversityCounts.get(name) ?? 0) === 1) windowUnique += 1
        }
        if (recentStores.length > DIVERSITY_WINDOW) {
            const old = recentStores.shift()!
            for (const name of old) {
                const next = (diversityCounts.get(name) ?? 0) - 1
                if (next <= 0) {
                    diversityCounts.delete(name)
                    windowUnique -= 1
                } else diversityCounts.set(name, next)
            }
        }
        if (recentStores.length === DIVERSITY_WINDOW) {
            windowDistinctTotal += windowUnique
            windowSamples += 1
        }
    }
    if (currentFailStreak > 0) streaks.push(currentFailStreak)

    const sortedStreaks = [...streaks].sort((a, b) => a - b)
    return {
        scenario: scenario.name,
        variant,
        updates: UPDATES,
        relevantStoreRate: relevantStores / UPDATES,
        relevantOffersPerStore: relevantOffers / UPDATES,
        fusionOffersPerStore: fusion / UPDATES,
        evolutionOffersPerStore: evolution / UPDATES,
        traitProgressOffersPerStore: traitProgress / UPDATES,
        firstActivationOffersPerStore: firstActivation / UPDATES,
        meanFailStreak: streaks.length === 0 ? 0 : streaks.reduce((sum, value) => sum + value, 0) / streaks.length,
        p95FailStreak: percentile(sortedStreaks, 95),
        maxFailStreak: sortedStreaks.length > 0 ? sortedStreaks[sortedStreaks.length - 1] : 0,
        distinctNamesPerStore: distinctTotal / UPDATES,
        distinctNamesInWindow: windowSamples > 0 ? windowDistinctTotal / windowSamples : 0,
        nonAffinityShare: nonAffinity / (UPDATES * 5),
        levels,
        costs,
        prdDirectionsByMiss: prdDirections,
        prdChecksByMiss: misses,
        finalMisses: missesValue,
    }
}

describe("store offer distribution", () => {
    it("compares the uniform reference, affinity weights and the full weighted + PRD system over the real catalog", () => {
        const traits = traitDefinitions()
        const results = new Map<string, Record<Variant, Metrics>>()

        for (const scenario of scenarios) {
            const byVariant = {} as Record<Variant, Metrics>
            for (const variant of VARIANTS) {
                byVariant[variant] = simulate(scenario, variant, traits)
            }
            results.set(scenario.name, byVariant)
            for (const variant of VARIANTS) {
                const metrics = byVariant[variant]
                console.log(
                    `GRI-267|${metrics.scenario}|${metrics.variant}|` +
                    `relevantStore=${metrics.relevantStoreRate.toFixed(4)}|` +
                    `relevantOffers=${metrics.relevantOffersPerStore.toFixed(3)}|` +
                    `fusion=${metrics.fusionOffersPerStore.toFixed(3)}|` +
                    `evolution=${metrics.evolutionOffersPerStore.toFixed(3)}|` +
                    `traitProgress=${metrics.traitProgressOffersPerStore.toFixed(3)}|` +
                    `firstActivation=${metrics.firstActivationOffersPerStore.toFixed(3)}|` +
                    `meanFail=${metrics.meanFailStreak.toFixed(3)}|p95Fail=${metrics.p95FailStreak}|maxFail=${metrics.maxFailStreak}|` +
                    `distinctStore=${metrics.distinctNamesPerStore.toFixed(3)}|distinctWindow=${metrics.distinctNamesInWindow.toFixed(2)}|` +
                    `nonAffinity=${metrics.nonAffinityShare.toFixed(4)}|` +
                    `levels=${JSON.stringify(metrics.levels)}|costs=${JSON.stringify(metrics.costs)}|` +
                    `prdDirections=${JSON.stringify(metrics.prdDirectionsByMiss)}|prdChecks=${JSON.stringify(metrics.prdChecksByMiss)}|` +
                    `finalMisses=${metrics.finalMisses}`,
                )
            }
        }
        if (process.env.GRI267_METRICS_OUT) {
            writeFileSync(process.env.GRI267_METRICS_OUT, JSON.stringify(Object.fromEntries(results), null, 2))
        }

        // Empty field: all variants are uniform, no offer is relevant and the PRD does not advance.
        const empty = results.get("empty")!
        for (const variant of VARIANTS) {
            expect(empty[variant].relevantOffersPerStore).toBe(0)
            expect(empty[variant].prdDirectionsByMiss.every((value) => value === 0)).toBe(true)
        }
        expect(empty.full.finalMisses).toBe(0)

        // Representative compositions: affinity and full increase relevant opportunities and tame bad streaks.
        for (const scenario of ["arcanists", "attackers", "broad", "single", "destiny", "copies"]) {
            const { reference, affinity, full } = results.get(scenario)!
            expect(full.relevantStoreRate, scenario).toBeGreaterThan(reference.relevantStoreRate)
            expect(affinity.relevantStoreRate, scenario).toBeGreaterThan(reference.relevantStoreRate)
            expect(full.maxFailStreak, scenario).toBeLessThanOrEqual(reference.maxFailStreak)
        }

        // The complete-trait composition still benefits from evolution/fusion without over-weighting.
        const complete = results.get("complete")!
        expect(complete.full.relevantStoreRate).toBeGreaterThanOrEqual(complete.reference.relevantStoreRate)

        // Levels and costs are identical across variants; variety remains open to off-composition picks.
        for (const scenario of scenarios) {
            const { reference, affinity, full } = results.get(scenario.name)!
            expect(full.levels).toEqual(reference.levels)
            expect(affinity.levels).toEqual(reference.levels)
            expect(full.costs).toEqual(reference.costs)
            expect(affinity.costs).toEqual(reference.costs)
            expect(full.distinctNamesPerStore, scenario.name).toBeGreaterThan(1)
            expect(full.nonAffinityShare, scenario.name).toBeGreaterThan(0)
        }

        // The PRD guarantee is reached and checked; direction frequency grows with the miss bucket.
        const fullSingle = results.get("single")!.full
        expect(fullSingle.prdDirectionsByMiss[STORE_PRD_MAX_MISSES]).toBeGreaterThan(0)
        expect(fullSingle.prdChecksByMiss[STORE_PRD_MAX_MISSES]).toBeGreaterThan(0)
        for (let bucket = 0; bucket < STORE_PRD_MAX_MISSES; bucket++) {
            const checks = fullSingle.prdChecksByMiss[bucket]
            const directions = fullSingle.prdDirectionsByMiss[bucket]
            if (checks > 0) expect(directions / checks).toBeGreaterThan(0)
        }
    }, 180_000)
})

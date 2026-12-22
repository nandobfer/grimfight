import { afterEach, describe, expect, it, vi } from "vitest"

// Real encounter generation, monster classes and item registry on the Phaser runtime stub.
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
        }
    )
})

import { Game } from "../../src/game/scenes/Game"
import { Creature } from "../../src/game/creature/Creature"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { generateEncounter, planFloorEncounter } from "../../src/game/tools/Encounter"
import { ENCOUNTER_BOSS_FLOOR_INTERVAL, ENCOUNTER_CR_TOLERANCE, ENCOUNTER_MAX_MONSTERS, encounterTargetCR, isBossFloor, planEncounter } from "../../src/game/tools/EncounterPlan"
import { createCreatureScene } from "../support/creatureWorld"
import { RNG } from "../../src/game/tools/RNG"
import { computeCR } from "../../src/game/tools/ChallengeRating"

void Game

const theme = "forgotten-forest"

const floors = Array.from({ length: ENCOUNTER_BOSS_FLOOR_INTERVAL * 4 }, (_, index) => index + 1)

afterEach(() => vi.restoreAllMocks())

describe("encounter planning from monster definitions", () => {
    it('returns the spare skeleton’s budget to the published classic group', () => {
        const rng = new RNG(1)
        vi.spyOn(rng, 'next').mockReturnValue(0.999)
        // Use the CR calibration profile so all eight equal shares fit without scaling.
        const stats = () => ({ ...MonsterRegistry.definition('skeleton').stats(), ...MonsterRegistry.getBaseStats('skeleton') })
        const skeleton = { name: 'skeleton', stats, challengeRating: computeCR(stats()) }
        expect(skeleton.challengeRating).toBeCloseTo(1, 12)
        const plan = planEncounter(8, rng, [skeleton])
        expect(plan.monsters).toHaveLength(ENCOUNTER_MAX_MONSTERS)
        const total = plan.monsters.reduce((sum, monster) => sum + monster.challengeRating, 0)
        expect(Math.abs(plan.targetCR - total)).toBeLessThanOrEqual(ENCOUNTER_CR_TOLERANCE)
    })

    it.each([7,9,12])('reaches the final cap of %i after CR corrections', limit => {
        let reached = false
        const seed = 1337
        for (let floor = 1; floor <= 300 && !reached; floor++) {
            const plan = planFloorEncounter(floor, theme, seed, limit)
            expect(plan.monsters.length).toBeLessThanOrEqual(limit)
            if (plan.monsters.length === limit) {
                const { scene } = createCreatureScene({ arenaDebug: { appearance: { theme, seed: 1 } } })
                Object.defineProperty(scene, 'arena', {value: {definition:{capacity:{enemies:limit}}}})
                expect(generateEncounter(scene, floor, seed).monsters.map(m => m.name)).toEqual(plan.monsters.map(m => m.name))
                reached = true
            }
        }
        expect(reached).toBe(true)
    })
    it('keeps the classic sequence, preserves bosses and supports larger common groups',()=>{
        let largest=0
        for(const floor of floors){
            const classic=planFloorEncounter(floor,theme,7)
            expect(planFloorEncounter(floor,theme,7,ENCOUNTER_MAX_MONSTERS)).toEqual(classic)
            for(const limit of [1,9,12]){
                const plan=planFloorEncounter(floor,theme,7,limit)
                if(plan.isBoss) expect(plan).toEqual(classic)
                expect(plan.monsters.length).toBeLessThanOrEqual(limit)
                largest=Math.max(largest,plan.monsters.length)
            }
        }
        expect(largest).toBeGreaterThan(ENCOUNTER_MAX_MONSTERS)
    })

    it("plans the same encounter for the same floor and seed, without building monsters", () => {
        const build = vi.spyOn(Creature.prototype, "createAnimations")

        const first = floors.map((floor) => planFloorEncounter(floor, theme))
        const second = floors.map((floor) => planFloorEncounter(floor, theme))

        expect(second).toEqual(first)
        expect(build).not.toHaveBeenCalled()
    })

    it("a different seed can change the plan", () => {
        const plans = floors.map((floor) => JSON.stringify(planFloorEncounter(floor, theme, 1337)))
        const reseeded = floors.map((floor) => JSON.stringify(planFloorEncounter(floor, theme, 7)))

        expect(reseeded).not.toEqual(plans)
    })

    it.each(floors)("floor %i: plan size and boss rule", (floor) => {
        const plan = planFloorEncounter(floor, theme)
        const names = new Set(MonsterRegistry.names())

        expect(plan.isBoss).toBe(isBossFloor(floor))
        expect(plan.targetCR).toBe(encounterTargetCR(floor))
        if (plan.isBoss) {
            expect(plan.monsters).toHaveLength(1)
            expect(plan.monsters[0].bossTargetCR).toBe(plan.targetCR)
        } else {
            expect(plan.monsters.length).toBeGreaterThanOrEqual(1)
            expect(plan.monsters.length).toBeLessThanOrEqual(ENCOUNTER_MAX_MONSTERS)
        }
        for (const monster of plan.monsters) {
            expect(names.has(monster.name)).toBe(true)
            expect(Number.isFinite(monster.challengeRating)).toBe(true)
            expect(monster.challengeRating).toBeGreaterThan(0)
            expect(monster.scaleSteps.every((mult) => mult >= 1)).toBe(true)
        }
    })

    it.each(floors)("floor %i: builds exactly the planned monsters, with the planned CR and size", (floor) => {
        const plan = planFloorEncounter(floor, theme)
        const { scene } = createCreatureScene({ arenaDebug: { appearance: { theme, seed: 1 } } })
        const build = vi.spyOn(Creature.prototype, "createAnimations")
        const create = vi.spyOn(MonsterRegistry, "create")

        const encounter = generateEncounter(scene, floor)

        expect(create).toHaveBeenCalledTimes(plan.monsters.length)
        expect(build).toHaveBeenCalledTimes(plan.monsters.length)
        expect(encounter.isBoss).toBe(plan.isBoss)
        expect(encounter.monsters.map((monster) => monster.name)).toEqual(plan.monsters.map((monster) => monster.name))
        encounter.monsters.forEach((monster, index) => {
            expect(monster.challengeRating).toBe(plan.monsters[index].challengeRating)
            expect(monster.baseScale).toBe(plan.monsters[index].baseScale)
            expect(monster.boss).toBe(plan.isBoss)
        })
    })
})

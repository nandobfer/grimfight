import { afterEach, describe, expect, it, vi } from "vitest"

const phaser = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    const runtime = createPhaserRuntimeStub()
    ;(globalThis as Record<string, unknown>).Phaser = runtime
    return { runtime }
})
vi.mock("phaser", () => new Proxy({ __esModule: true }, {
    get: (target, key) => (key === "default" ? phaser.runtime : key in target ? Reflect.get(target, key) : phaser.runtime[key]),
    has: () => true,
}))

import { Game } from "../../src/game/scenes/Game"
import { ENCOUNTER_CATALOG, LEGACY_ENCOUNTER_CATALOG, MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { MonsterDefinition } from "../../src/game/creature/monsters/MonsterDefinition"
import { generateEncounter, planFloorEncounter } from "../../src/game/tools/Encounter"
import { ENCOUNTER_BOSS_FLOOR_INTERVAL, isBossFloor, planEncounter } from "../../src/game/tools/EncounterPlan"
import { RNG } from "../../src/game/tools/RNG"
import { ItemRegistry } from "../../src/game/systems/Items/ItemRegistry"
import { createCreatureScene } from "../support/creatureWorld"

void Game
afterEach(() => vi.restoreAllMocks())

const commons = ["ice_elemental", "forest_wolf", "forest_spider"]
const bosses = ["skeleton_king", "glacial_guardian", "ancient_ent"]
const names = (definitions: readonly { name: string }[]) => definitions.map((d) => d.name)

describe("Tower encounter catalogs", () => {
    it("adds the dungeon commons to every draw and the dungeon bosses to boss floors only", () => {
        const legacy = names(MonsterRegistry.normalDefinitions())
        const normal = names(MonsterRegistry.encounterDefinitions())
        const boss = names(MonsterRegistry.bossDefinitions())
        expect(normal).toEqual(expect.arrayContaining([...legacy, ...commons]))
        expect(normal).toHaveLength(legacy.length + commons.length)
        for (const name of bosses) expect(normal).not.toContain(name)
        expect(boss).toEqual(expect.arrayContaining([...normal, ...bosses]))
        expect(boss).toHaveLength(normal.length + bosses.length)
        expect(names(MonsterRegistry.towerDefinitions())).toEqual(boss)
        // Registration order is kept: the draw stays deterministic for a seed.
        const all = names(MonsterRegistry.definitions())
        expect(boss).toEqual(all.filter((name) => boss.includes(name)))
    })

    it("keeps the legacy catalog identical to the original Tower monsters", () => {
        const legacy = MonsterRegistry.encounterCatalog(LEGACY_ENCOUNTER_CATALOG)
        expect(legacy.normal).toEqual(MonsterRegistry.normalDefinitions())
        expect(legacy.boss).toEqual(MonsterRegistry.normalDefinitions())
        const current = MonsterRegistry.encounterCatalog()
        expect(current.normal).toEqual(MonsterRegistry.encounterDefinitions())
        expect(current.boss).toEqual(MonsterRegistry.bossDefinitions())
    })

    it("draws the legacy plan exactly as the old single list did", () => {
        for (let floor = 1; floor <= ENCOUNTER_BOSS_FLOOR_INTERVAL * 3; floor++) {
            const viaCatalog = planFloorEncounter(floor, 1337, 9, LEGACY_ENCOUNTER_CATALOG)
            const viaList = planEncounter(floor, new RNG((floor * 1103515245 + 1337) >>> 0), MonsterRegistry.normalDefinitions(), 9)
            expect(viaCatalog).toEqual(viaList)
        }
    })

    it("draws each new species in deterministic runs, never a dungeon boss on ordinary floors", () => {
        const seen = new Set<string>()
        for (let floor = 1; floor <= 400; floor++) {
            for (const seed of [1337, 7]) {
                const plan = planFloorEncounter(floor, seed, 9)
                expect(planFloorEncounter(floor, seed, 9)).toEqual(plan)
                for (const monster of plan.monsters) {
                    seen.add(monster.name)
                    if (!isBossFloor(floor)) expect(bosses).not.toContain(monster.name)
                }
                if (isBossFloor(floor)) expect(plan.monsters).toHaveLength(1)
            }
        }
        for (const name of [...commons, ...bosses]) expect(seen).toContain(name)
    })

    it.each([7, 9, 12])("respects the arena cap of %i with the expanded catalog", (limit) => {
        for (let floor = 1; floor <= 120; floor++) expect(planFloorEncounter(floor, 1337, limit).monsters.length).toBeLessThanOrEqual(limit)
    })

    it("plans without building any combatant", () => {
        const create = vi.spyOn(MonsterRegistry, "create")
        for (let floor = 1; floor <= 40; floor++) planFloorEncounter(floor, 1337, 9)
        expect(create).not.toHaveBeenCalled()
    })

    it("builds every new species with the planned CR and scale", () => {
        const { scene } = createCreatureScene()
        const found = new Set<string>()
        for (let floor = 1; floor <= 200 && found.size < 6; floor++) {
            const plan = planFloorEncounter(floor, 1337, 9)
            if (!plan.monsters.some((m) => [...commons, ...bosses].includes(m.name))) continue
            const { monsters } = generateEncounter(scene, floor, 1337, 9)
            monsters.forEach((monster, index) => {
                const planned = plan.monsters[index]
                expect(monster.name).toBe(planned.name)
                if (![...commons, ...bosses].includes(monster.name)) return
                found.add(monster.name)
                expect(monster.baseScale).toBeCloseTo(planned.baseScale, 9)
                expect(monster.boss).toBe(plan.isBoss)
            })
            for (const monster of monsters) monster.destroy()
        }
        expect(found.size).toBe(6)
    })

    it("caps the growth of the dungeon bosses the same way in plan and instance", () => {
        const king = MonsterRegistry.definition("skeleton_king") as MonsterDefinition
        expect(king.maxScale).toBeGreaterThan(0)
        const rng = new RNG(3)
        const plan = planEncounter(ENCOUNTER_BOSS_FLOOR_INTERVAL * 40, rng, [king])
        expect(plan.monsters[0].baseScale).toBeLessThanOrEqual(king.maxScale!)
        const { scene } = createCreatureScene()
        const live = MonsterRegistry.create("skeleton_king", scene)
        live.makeBoss(plan.monsters[0].bossTargetCR!)
        expect(live.baseScale).toBeCloseTo(plan.monsters[0].baseScale, 9)
        live.destroy()
    })

    it("records the encounter it built and rebuilds it without any draw", () => {
        const { scene } = createCreatureScene()
        let floor = 1
        while (!planFloorEncounter(floor, 1337, 9).monsters.some((m) => commons.includes(m.name))) floor++
        const built = generateEncounter(scene, floor, 1337, 9)
        expect(built.record).toMatchObject({ catalog: ENCOUNTER_CATALOG, floor, seed: 1337, limit: 9 })
        expect(built.record.monsters.map((m) => m.name)).toEqual(built.monsters.map((m) => m.name))
        built.record.monsters.forEach((saved, index) => expect(saved.items).toHaveLength(built.monsters[index].items.size))

        const roll = vi.spyOn(ItemRegistry, "randomCompleted")
        const next = vi.spyOn(RNG.prototype, "next")
        const rebuilt = generateEncounter(scene, floor, 1337, 9, false, { saved: built.record })
        expect(roll).not.toHaveBeenCalled()
        expect(next).not.toHaveBeenCalled()
        expect(rebuilt.record).toEqual(built.record)
        rebuilt.monsters.forEach((monster, index) => {
            const original = built.monsters[index]
            expect(monster.name).toBe(original.name)
            expect(monster.maxHealth).toBeCloseTo(original.maxHealth, 6)
            expect(monster.baseScale).toBeCloseTo(original.baseScale, 9)
            expect([...monster.items].map((i) => i.key)).toEqual([...original.items].map((i) => i.key))
        })
    })
})

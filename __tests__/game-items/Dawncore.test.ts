import { describe, expect, it, vi } from "vitest"

const phaser = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    const runtime = createPhaserRuntimeStub()
    ;(globalThis as Record<string, unknown>).Phaser = runtime
    return { runtime }
})

vi.mock("phaser", () => new Proxy({ __esModule: true }, {
    get: (target, key) => key === "default" ? phaser.runtime : key in target ? Reflect.get(target, key) : phaser.runtime[key],
    has: () => true,
}))

import { Game } from "../../src/game/scenes/Game"
import { Lizwan } from "../../src/game/creature/classes/Lizwan"
import { Skeleton } from "../../src/game/creature/monsters/Skeleton"
import { Dot } from "../../src/game/objects/StatusEffect/Dot"
import { Dawncore } from "../../src/game/systems/Items/artifact/Dawncore"
import { Bluebuff } from "../../src/game/systems/Items/completed/Bluebuff"
import { Tear } from "../../src/game/systems/Items/components/Tear"
import { ItemRegistry } from "../../src/game/systems/Items/ItemRegistry"
import { createCombatArena } from "../support/combatArena"

void Game

function setup(maxMana: number) {
    const arena = createCombatArena({ state: "idle" })
    const { scene } = arena
    Object.assign(arena.playerTeam, { saveCurrentCharacters() {} })
    Object.assign(scene, { saveProgress() {} })
    const caster = new Lizwan(scene, "caster")
    caster.baseMaxMana = maxMana
    arena.addPlayer(caster)
    const target = arena.addEnemy(new Skeleton(scene, "skeleton"), 30)
    const item = new Dawncore(scene)
    return { scene, caster, target, item }
}

function fight({ scene, caster, target }: ReturnType<typeof setup>, poisoned = true) {
    scene.state = "fighting"
    caster.target = target
    // Lizwan only completes a cast if poison remains on her target.
    if (poisoned) new Dot({ damageType: "poison", duration: 10000, tickRate: 1000, tickDamage: 1, target, user: caster, abilityName: caster.abilityName }).start()
}

function regenerateToCast(caster: Lizwan) {
    const limit = caster.maxMana
    const start = caster.startCastingAbility.bind(caster)
    const attempts: number[] = []
    const spy = vi.spyOn(caster, "startCastingAbility").mockImplementation(() => {
        attempts.push(caster.mana)
        start()
    })
    const half = (limit - caster.mana) * 500 / caster.manaPerSecond
    caster.regenMana(half)
    expect(attempts).toHaveLength(0)
    expect(caster.maxMana).toBe(limit)
    caster.regenMana(half + 1)
    expect(attempts).toEqual([limit])
    expect(caster.mana).toBe(0)
    spy.mockRestore()
}

describe("Dawncore", () => {
    it.each([[50, 35], [30, 15], [21, 15], [19, 15], [15, 15], [10, 10], [0, 0]])("equips at %i max mana and leaves %i", (base, expected) => {
        const { caster, item } = setup(base)
        const regen = caster.manaPerSecond
        expect(caster.requestEquip(item)).toBe(item)
        expect(caster.maxMana).toBe(expected)
        expect(caster.manaPerSecond).toBe(regen + 5)
    })

    it.each([
        [36, 21, 16, 15, 15],
        [34, 19, 15, 15, 15],
        [30, 15, 15, 15, 15],
        [10, 10, 10, 10, 10],
    ])("limits successive casts starting from %i base mana", (base, equipped, ...remaining) => {
        const battle = setup(base)
        const { caster, item } = battle
        caster.requestEquip(item)
        expect(caster.maxMana).toBe(equipped)
        fight(battle)
        const cast = vi.fn()
        caster.on("cast", cast)
        for (const expected of remaining) {
            regenerateToCast(caster)
            expect(caster.maxMana).toBe(expected)
        }
        expect(cast).toHaveBeenCalledTimes(remaining.length)
        caster.off("cast", cast)
    })

    it.each([
        [30, 15, 15],
        [25, 10, 10],
        [36, 15, 21],
    ])("respects Blue Buff in either equip order at %i base mana", (base, combined, blueOnly) => {
        for (const dawncoreFirst of [true, false]) {
            const { caster, item, scene } = setup(base)
            const blue = new Bluebuff(scene)
            for (const next of dawncoreFirst ? [item, blue] : [blue, item]) {
                expect(caster.requestEquip(next)).toBe(next)
            }
            expect(caster.maxMana).toBe(combined)
            caster.refreshStats()
            expect(caster.maxMana).toBe(combined)
            expect(caster.requestUnequip(item)).toBe(true)
            expect(caster.maxMana).toBe(blueOnly)
        }
    })

    it("ignores a cast aborted for lack of poison", () => {
        const battle = setup(50)
        battle.caster.requestEquip(battle.item)
        fight(battle, false)
        regenerateToCast(battle.caster)
        expect(battle.caster.maxMana).toBe(35)
    })

    it("recalculates without stacking listeners and preserves other equipment on removal", () => {
        const battle = setup(50)
        const { caster, scene, item } = battle
        caster.requestEquip(new Tear(scene))
        const withTear = caster.manaPerSecond
        caster.requestEquip(item)
        caster.refreshStats()
        caster.refreshStats()
        expect(caster.manaPerSecond).toBe(withTear + 5)
        fight(battle)
        regenerateToCast(caster)
        expect(caster.maxMana).toBe(30)
        scene.state = "idle"
        expect(caster.requestUnequip(item)).toBe(true)
        expect(caster.maxMana).toBe(50)
        expect(caster.manaPerSecond).toBe(withTear)
        fight(battle)
        regenerateToCast(caster)
        expect(caster.maxMana).toBe(50)
        scene.state = "idle"
        caster.requestEquip(item)
        expect(caster.maxMana).toBe(35)
        fight(battle)
        regenerateToCast(caster)
        expect(caster.maxMana).toBe(30)
    })

    it("describes both reductions and their shared floor in the artifact registry", () => {
        const metadata = ItemRegistry.describe("dawncore")
        expect(ItemRegistry.isArtifact(metadata)).toBe(true)
        expect(metadata.descriptionLines).toEqual([
            "+5 mana/s",
            "Passive: Reduces maximum mana by 15.",
            "Passive: Each cast reduces maximum mana by 5.",
            "Neither effect reduces maximum mana below 15.",
        ])
    })
})

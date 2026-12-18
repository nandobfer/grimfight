import { describe, expect, it, vi } from "vitest"

vi.mock("phaser", async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    const runtime = createPhaserRuntimeStub()
    vi.stubGlobal("Phaser", runtime)
    return new Proxy({ __esModule: true }, {
        get: (target, key) => (key === "default" ? runtime : key in target ? Reflect.get(target, key) : runtime[key]),
        has: () => true,
    })
})

import "../../src/game/scenes/Game"
import { Archer } from "../../src/game/creature/classes/Archer"
import { Skeleton } from "../../src/game/creature/monsters/Skeleton"
import { ItemRegistry } from "../../src/game/systems/Items/ItemRegistry"
import { createCombatArena } from "../support/combatArena"

function setup(baseAttackDamage = 80) {
    const arena = createCombatArena({ state: "idle" })
    const { scene } = arena
    Object.assign(scene, { saveProgress: vi.fn() })
    const holder = arena.addPlayer(new Archer(scene, "archer"))
    holder.baseAttackDamage = baseAttackDamage
    holder.baseCritChance = 15
    holder.baseCritDamageMultiplier = 1.5
    holder.refreshStats()
    const item = ItemRegistry.create("goldcollector", scene)
    scene.availableItems.add(item)
    holder.requestEquip(item)

    function hit(damage: number, armor = 0, shield = 0) {
        scene.state = "fighting"
        const victim = arena.addEnemy(new Skeleton(scene))
        victim.maxHealth = victim.health = 1000
        victim.armor = armor
        victim.shield = shield
        const hits = vi.spyOn(victim, "takeDamage")
        victim.takeDamage(damage, holder, "normal")
        return { victim, hits }
    }
    return { holder, item, hit }
}

describe("Gold Collector", () => {
    it.each([[80, 110], [200, 230]])("adds flat AD to %i and applies the additive crit bonuses", (base, expected) => {
        const { holder } = setup(base)
        expect(holder.attackDamage).toBe(expected)
        expect(holder.critChance).toBe(45)
        expect(holder.critDamageMultiplier).toBeCloseTo(1.8)
        holder.minDamageMultiplier = holder.maxDamageMultiplier = 1
        expect(holder.calculateDamage(holder.attackDamage, true).value).toBeCloseTo(expected * 1.8)
    })

    it("executes successive enemies at and below the threshold once each", () => {
        const { holder, hit } = setup()
        for (const remaining of [100, 50]) {
            const { victim, hits } = hit(1000 - remaining)
            expect(hits).toHaveBeenCalledTimes(2)
            expect(hits).toHaveBeenLastCalledWith(remaining, holder, "true", false, false, "Gold Collector")
            expect(victim.health).toBe(0)
        }
    })

    it("executes at the mathematical threshold despite armor and shield roundoff", () => {
        const { hit } = setup()
        // 1156 × 0.89 − 128.84 = 900, leaving just over 100 HP in floating point.
        const { victim, hits } = hit(1156, 11, 128.84)
        expect(victim.shield).toBe(0)
        expect(hits).toHaveBeenCalledTimes(2)
        expect(hits.mock.calls[1][0]).toBeCloseTo(100)
        expect(hits.mock.calls[1][2]).toBe("true")
        expect(victim.health).toBe(0)
    })

    it.each([[899, 0, 101], [1000, 20, 200], [1000, 0, 0]])(
        "does not execute after %i damage against %i armor leaves %i HP",
        (damage, armor, remaining) => {
            const { victim, hits } = setup().hit(damage, armor)
            expect(hits).toHaveBeenCalledTimes(1)
            expect(victim.health).toBe(remaining)
        }
    )

    it("removes and reapplies the same copy without stacking stats or executions", () => {
        const { holder, item, hit } = setup()
        for (let cycle = 0; cycle < 3; cycle++) {
            holder.requestUnequip(item)
            expect(holder).toMatchObject({ attackDamage: 80, critChance: 15, critDamageMultiplier: 1.5 })
            holder.requestEquip(item)
            holder.refreshStats()
            holder.refreshStats()
            expect(holder).toMatchObject({ attackDamage: 110, critChance: 45, critDamageMultiplier: 1.8 })
        }
        const { victim, hits } = hit(900)
        expect(hits).toHaveBeenCalledTimes(2)
        expect(victim.health).toBe(0)
    })

    it("no longer executes after unequipping", () => {
        const { holder, item, hit } = setup()
        holder.requestUnequip(item)
        expect(hit(900).victim.health).toBe(100)
    })

    it("describes flat AD, both crit bonuses and the inclusive true damage execution", () => {
        expect(ItemRegistry.describe("goldcollector").descriptionLines).toEqual([
            "+30 AD", "+30% crit chance", "+0.30x crit damage multiplier",
            expect.stringMatching(/10% health or less.*true damage/i),
        ])
    })
})

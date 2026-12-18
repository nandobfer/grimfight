import { describe, expect, it, vi } from "vitest"

const runtime = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    const stub = createPhaserRuntimeStub()
    ;(globalThis as Record<string, unknown>).Phaser = stub
    return stub
})
vi.mock("phaser", () => new Proxy({ __esModule: true }, {
    get: (target, key) => (key === "default" ? runtime : key in target ? Reflect.get(target, key) : runtime[key]),
    has: () => true,
}))

import { Game } from "../../src/game/scenes/Game"
import { Barbarian } from "../../src/game/creature/classes/Barbarian"
import { Chichi } from "../../src/game/creature/classes/Chichi"
import { Silvia } from "../../src/game/creature/classes/Silvia"
import { Skeleton } from "../../src/game/creature/monsters/Skeleton"
import { ItemRegistry } from "../../src/game/systems/Items/ItemRegistry"
import { PowerfulAugment } from "../../src/game/systems/Augment/PowerfulAugment"
import { createCombatArena } from "../support/combatArena"

void Game
function setup(base = 100) {
    const arena = createCombatArena({ state: "idle" })
    const { scene } = arena
    Object.assign(scene, { isHydratingSavedRun: true })
    const holder = arena.addPlayer(new Barbarian(scene, "holder"), 0, 0)
    holder.baseAbilityPower = base
    holder.refreshStats()
    const item = (key = "rabadon") => ItemRegistry.create(key, scene)
    return { arena, scene, holder, item }
}

describe("Rabadon's Death Cap", () => {
    it("merges two rods into the described amplifier", () => {
        const { holder, item } = setup()
        expect(ItemRegistry.combinationResultFor("rod", "rod")).toBe("rabadon")
        expect(ItemRegistry.describe("rabadon").descriptionLines.join(" ")).toMatch(/50% of base AP.*total AP by 30%.*additively/)
        holder.equipItem(item("rod"))
        holder.equipItem(item("rod"))
        expect(holder.abilityPower).toBe(195)
    })

    it("adds independent copies, replaces reapplications and releases only the departing source", () => {
        const { holder, item } = setup()
        const [a, b, c] = [item(), item(), item()]
        const ad = holder.attackDamage
        expect(holder.abilityPower).toBe(100)
        holder.equipItem(a)
        a.reapply(holder)
        expect(holder.abilityPower).toBe(195)
        holder.equipItem(b)
        for (let i = 0; i < 5; i++) holder.refreshStats()
        expect(holder.abilityPower).toBe(320)
        holder.addStatValue("abilityPower", 20)
        expect(holder.abilityPower).toBe(352)
        holder.addStatValue("abilityPower", -20)
        holder.equipItem(c)
        expect(holder.abilityPower).toBe(475)
        expect(holder.baseAbilityPower).toBe(100)
        expect(holder.attackDamage).toBe(ad)
        holder.unequipItem(b)
        expect(holder.abilityPower).toBe(320)
        holder.unequipItem(a)
        expect(holder.abilityPower).toBe(195)
        holder.unequipItem(c)
        expect(holder.abilityPower).toBe(100)
        holder.equipItem(a)
        expect(holder.abilityPower).toBe(195)
        a.removeFrom(holder)
        a.removeFrom(holder)
        expect(holder.abilityPower).toBe(100)
    })

    it.each([true, false])("includes flat equipment in either order, hat first: %s", (first) => {
        const { holder, item } = setup()
        const hat = item(), other = item("nashor")
        for (const equipment of first ? [hat, other] : [other, hat]) holder.equipItem(equipment)
        expect(holder.abilityPower).toBe(221)
        expect(holder.abilitySheet().abilityPower).toBe(221)
        holder.unequipItem(hat)
        expect(holder.abilityPower).toBe(120)
        holder.equipItem(hat)
        holder.unequipItem(other)
        expect(holder.abilityPower).toBe(195)
    })

    it("resolves relative artifact AP after flat equipment, before amplification", () => {
        const { holder, item } = setup()
        holder.equipItem(item("lichbane"))
        const factor = holder.abilityPower / holder.baseAbilityPower
        for (const keys of [["rabadon", "rod", "lichbane"], ["lichbane", "rod", "rabadon"]]) {
            const unit = setup()
            for (const key of keys) unit.holder.equipItem(unit.item(key))
            const result = unit.holder.abilityPower
            const artifact = [...unit.holder.items].find((entry) => entry.key === "lichbane")!
            unit.holder.unequipItem(artifact)
            expect(result).toBeCloseTo(unit.holder.abilityPower * factor)
        }
    })

    it.each([0, 73.25])("amplifies live gains and losses on base %s without rounding", (base) => {
        const { holder, item } = setup(base)
        holder.equipItem(item())
        const augment = new PowerfulAugment()
        augment.applyModifier(holder)
        const expected = base * (1.5 + augment.values.boost)
        holder.addStatValue("abilityPower", 4.75)
        expect(holder.abilityPower).toBeCloseTo((expected + 4.75) * 1.3, 10)
        holder.addStatValue("abilityPower", -4.75)
        expect(holder.abilityPower).toBeCloseTo(expected * 1.3, 10)
    })

    it("transfers to another holder and lets a clone inherit exactly the effective AP", () => {
        const { holder, arena, scene, item } = setup()
        const hat = item()
        const chichi = arena.addPlayer(new Chichi(scene, "chichi"), 50, 0)
        chichi.baseAbilityPower = 200
        holder.equipItem(hat)
        holder.unequipItem(hat)
        chichi.equipItem(hat)
        expect(holder.abilityPower).toBe(100)
        expect(chichi.makeClone().abilityPower).toBe(390)
        const enemy = arena.addEnemy(new Skeleton(scene), 250, 0)
        enemy.baseAbilityPower = 100
        enemy.equipItem(item())
        enemy.refreshStats()
        expect(enemy.abilityPower).toBe(195)
    })

    it("excludes Silvia's own amplified conversion from her health calculation", () => {
        const { arena, scene, item } = setup()
        const silvia = arena.addPlayer(new Silvia(scene, "silvia"), 50, 0)
        silvia.equipItem(item())
        const initial = silvia.abilityPower
        const health = silvia.maxHealth
        silvia.addStatValue("maxHealth", 100)
        silvia.update(0, 0)
        expect(silvia.abilityPower).toBeGreaterThan(initial)
        expect(silvia.maxHealth).toBeCloseTo(health + 100)
        silvia.addStatValue("maxHealth", -100)
        silvia.update(0, 0)
        expect(silvia.abilityPower).toBeCloseTo(initial)
        expect(silvia.maxHealth).toBeCloseTo(health)
    })
})

import { it, expect, vi } from "vitest"
import { setup } from "../support/lunaArena"
import { salvo } from "../../src/game/creature/classes/luna/LunaQuiver"
import { ArcanistTrait } from "../../src/game/systems/Traits/ArcanistTrait"
import { AdventureCombatState } from "../../src/game/systems/Adventure/AdventureCombatState"
import { ItemRegistry } from "../../src/game/systems/Items/ItemRegistry"
it("Arcanist raises only the next volley; Kraken and Guinsoo advance once", () => {
    const { scene, u, t, resolveProjectiles } = setup("middle")
    for (const key of ["krakenslayer", "guinsoo"]) u.equipItem(ItemRegistry.create(key, scene), true)
    u.refreshStats()
    u.target = t
    const trait = new ArcanistTrait(["luna", "yue"])
    trait.activeStage = 2
    u.adventureCombat = new AdventureCombatState(u, () => {})
    trait.applyModifier(u)
    const ids = new Map([[t, "enemy"]])
    const ad = u.attackDamage,
        speed = u.attackSpeed
    u.landAttack()
    const before = u.quiver!.snapshot(ids)
    resolveProjectiles()
    expect(u.attackDamage).toBeGreaterThan(ad)
    expect(u.attackSpeed).toBeGreaterThan(speed)
    const primary = [u.attackDamage, u.attackSpeed]
    scene.events.emit("update", 0, 500)
    resolveProjectiles()
    expect([u.attackDamage, u.attackSpeed]).toEqual(primary)
    for (let i = 0; i < 20; i++) u.emit("adventure-combat-time", u.adventureCombat.arcane.period)
    u.landAttack()
    expect(u.quiver!.snapshot(ids).length).toBeGreaterThan(before.length)
})
it.each([
    [0, 1],
    [49, 1],
    [50, 2],
    [100, 3],
    [500, 11],
    [10000, 201],
])("AP %i generates %i independent arrows", (ap, count) => {
    const roll = vi.fn(() => 0.5),
        shots = salvo(ap, 100, roll)
    expect(roll).toHaveBeenCalledTimes(count)
    expect(shots).toHaveLength(count)
    expect(new Set(shots.map((s) => s.bend)).size).toBe(count)
    expect(shots.every((s) => s.wait >= 100 && s.wait <= 450 && s.power === 35)).toBe(true)
})
it("keeps previous volleys intact while AP grows", () => {
    const { u, t, scene } = setup("middle")
    const ids = new Map([[t, "t"]])
    u.landAttack()
    const before = u.quiver!.snapshot(ids)
    u.addStatValue("abilityPower", 50)
    u.landAttack()
    expect(u.quiver!.snapshot(ids)).toHaveLength(2 * before.length + 1)
    scene.events.emit("update", 0, 451)
    expect(u.quiver!.snapshot(ids).every((s) => !s.wait)).toBe(true)
    scene.events.emit("gamestate")
    expect(u.quiver!.snapshot(ids)).toEqual([])
})

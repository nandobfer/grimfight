import { describe, expect, it, vi } from "vitest"

vi.mock("phaser", async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    const runtime = createPhaserRuntimeStub()
    ;(globalThis as Record<string, unknown>).Phaser = runtime
    return new Proxy({ __esModule: true }, {
        get: (target, key) => (key === "default" ? runtime : key in target ? Reflect.get(target, key) : runtime[key]),
        has: () => true,
    })
})

import { Game } from "../../src/game/scenes/Game"
import { Archer } from "../../src/game/creature/classes/Archer"
import { Helyna } from "../../src/game/creature/classes/Helyna"
import { HELYNA_TRANSFORMATION_DURATION_MS } from "../../src/game/creature/classes/HelynaForms"
import { Skeleton } from "../../src/game/creature/monsters/Skeleton"
import { Titanresolve } from "../../src/game/systems/Items/completed/Titanresolve"
import { ItemRegistry } from "../../src/game/systems/Items/ItemRegistry"
import { createCombatArena } from "../support/combatArena"

void Game

function setup() {
    const arena = createCombatArena({ state: "idle" })
    const { scene } = arena
    scene.isHydratingSavedRun = true
    const holder = arena.addPlayer(new Archer(scene, "holder"))
    const enemy = arena.addEnemy(new Skeleton(scene))
    Object.assign(holder, { baseAttackDamage: 37, baseAbilityPower: 63, baseScale: 1.2 })
    holder.refreshStats()
    const { armor, attackSpeed, attackDamage, abilityPower, scale } = holder
    const item = new Titanresolve(scene)
    holder.equipItem(item)
    expect(scene.startRound()).toBe(true)
    const hit = (count = 1) => {
        for (let i = 0; i < count; i++) holder.takeDamage(1, enemy, "normal")
    }
    const check = (stacks: number, extraArmor: number, grown = false) => {
        expect(item.stacks).toBe(stacks)
        expect(holder.armor).toBeCloseTo(armor + extraArmor)
        expect(holder.attackSpeed).toBeCloseTo(attackSpeed + holder.baseAttackSpeed * 0.1)
        expect(holder.attackDamage).toBeCloseTo(attackDamage + 37 * stacks / 100)
        expect(holder.abilityPower).toBeCloseTo(abilityPower + 63 * stacks / 100)
        expect(holder.scale).toBeCloseTo(scale * (grown ? 1.5 : 1))
    }
    return { arena, scene, holder, enemy, item, hit, check, armor, attackSpeed }
}

describe("Titan's Resolve", () => {
    it("describes flat armor, base stats and growth in the registered tooltip", () => {
        expect(ItemRegistry.describe("titanresolve").descriptionLines).toEqual([
            "+10% AS", "+5 Armor",
            "Passive: Whenever the holder takes damage, gain 1% base AD, 1% base AP and 0.5 Armor, stacking up to 25 times per combat. At maximum stacks, grow in size.",
        ])
    })

    it("grows on the 25th incoming hit and stops there", () => {
        const { arena, holder, enemy, hit, check } = setup()
        check(0, 5)
        holder.target = enemy
        const health = enemy.health
        holder.landAttack()
        arena.resolveProjectiles()
        expect(enemy.health).toBeLessThan(health)
        check(0, 5)
        hit()
        check(1, 5.5)
        hit(23)
        check(24, 17)
        hit()
        check(25, 17.5, true)
        expect(holder.listenerCount("damage-taken")).toBe(0)
        hit()
        check(25, 17.5, true)
    })

    it("keeps armor earned before and during Helyna's bear form", () => {
        const arena = createCombatArena()
        const { scene } = arena
        const holder = arena.addPlayer(new Helyna(scene, "holder"))
        const control = arena.addPlayer(new Helyna(scene, "control"))
        const enemy = arena.addEnemy(new Skeleton(scene))
        const item = new Titanresolve(scene)
        holder.equipItem(item, true)
        holder.refreshStats()
        const humanArmor = control.armor
        const hit = (count: number) => {
            for (let i = 0; i < count; i++) holder.takeDamage(1, enemy, "normal")
        }
        hit(4)
        expect(holder.armor - humanArmor).toBeCloseTo(7)
        const timers = vi.spyOn(scene.time, "delayedCall")
        for (const unit of [holder, control]) {
            vi.spyOn(unit, "getPlacement").mockReturnValue("front")
            unit.castAbility()
            expect(unit.druidForm).toBe("bear")
        }
        expect(holder.armor - control.armor).toBeCloseTo(7)
        hit(6)
        expect(holder.armor - control.armor).toBeCloseTo(10)
        const timer = timers.mock.calls.find(([delay]) => delay === HELYNA_TRANSFORMATION_DURATION_MS)
        if (!timer) throw new Error("Missing transformation timer")
        timer[1]()
        expect(holder.druidForm).toBe("human")
        expect(holder.armor - humanArmor).toBeCloseTo(10)
        hit(15)
        expect(item.stacks).toBe(25)
        expect(holder.armor - humanArmor).toBeCloseTo(17.5)
    })

    it("uses base stats even when the holder is buffed", () => {
        const { holder, hit } = setup()
        holder.addStatValue("attackDamage", 70)
        holder.addStatValue("abilityPower", 40)
        const { attackDamage, abilityPower } = holder
        hit(3)
        expect(holder.attackDamage - attackDamage).toBeCloseTo(37 * 0.03)
        expect(holder.abilityPower - abilityPower).toBeCloseTo(63 * 0.03)
    })

    it("restores stacks after all layers, immediately outside refresh, and never twice", () => {
        const { holder, hit, check, armor } = setup()
        hit(3)
        const rebuilt = vi.fn(() => expect(holder.isRefreshing).toBe(false))
        holder.once("stats-rebuilt", rebuilt)
        vi.spyOn(holder, "applyAuras").mockImplementationOnce(() => {
            expect(holder.armor).toBeCloseTo(armor + 5)
            expect(rebuilt).not.toHaveBeenCalled()
        })
        holder.refreshStats()
        expect(rebuilt).toHaveBeenCalledOnce()
        check(3, 6.5)
        holder.refreshStats()
        holder.applyItems()
        check(3, 6.5)
        expect(holder.listenerCount("stats-rebuilt")).toBe(0)
        expect(holder.listenerCount("damage-taken")).toBe(1)
        hit()
        check(4, 7)
    })

    it("skips failed rebuilds and releases pending callbacks on removal", () => {
        const { holder, item, hit } = setup()
        hit()
        const rebuilt = vi.fn()
        holder.once("stats-rebuilt", rebuilt)
        vi.spyOn(holder, "applyAuras").mockImplementationOnce(() => { throw new Error("failed layer") })
        expect(() => holder.refreshStats()).toThrow("failed layer")
        expect(holder.isRefreshing).toBe(false)
        expect(rebuilt).not.toHaveBeenCalled()
        holder.off("stats-rebuilt", rebuilt)
        holder.detachItem(item)
        expect(holder.listenerCount("stats-rebuilt")).toBe(0)
        expect(holder.listenerCount("damage-taken")).toBe(0)
    })

    it("rebuilds growth once and starts the next battle at base size", () => {
        const { scene, holder, hit, check } = setup()
        hit(25)
        holder.refreshStats()
        holder.refreshStats()
        check(25, 17.5, true)
        expect(holder.listenerCount("damage-taken")).toBe(0)
        scene.roundFlow.requestEnd()
        scene.roundFlow.reset()
        expect(scene.startRound()).toBe(true)
        check(0, 5)
        hit()
        check(1, 5.5)
    })

    it("isolates copies, re-equips cleanly and never transfers stacks", () => {
        const { holder, scene, hit, item, check, enemy, armor, attackSpeed } = setup()
        hit(3)
        const second = new Titanresolve(scene)
        holder.equipItem(second)
        hit()
        expect(second.stacks).toBe(1)
        expect(item.stacks).toBe(4)
        holder.detachItem(second)
        check(4, 7)
        holder.detachItem(item)
        expect(holder.armor).toBeCloseTo(armor)
        expect(holder.attackSpeed).toBeCloseTo(attackSpeed)
        expect(holder.listenerCount("damage-taken")).toBe(0)
        holder.equipItem(item)
        check(0, 5)
        hit()
        check(1, 5.5)
        holder.detachItem(item)
        enemy.equipItem(item)
        enemy.refreshStats()
        expect(item.stacks).toBe(0)
        enemy.takeDamage(1, holder, "normal")
        expect(item.stacks).toBe(1)
    })
})

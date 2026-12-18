import { EventEmitter } from "node:events"
import { describe, expect, it, vi } from "vitest"

const phaser = await vi.hoisted(async () => {
    const { FakeClock } = await import("../support/fakePhaser")
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    const runtime = createPhaserRuntimeStub()
    ;(globalThis as Record<string, unknown>).Phaser = runtime
    return { runtime, FakeClock }
})
vi.mock("phaser", () => new Proxy({ __esModule: true }, {
    get: (target, key) => (key === "default" ? phaser.runtime : key in target ? Reflect.get(target, key) : phaser.runtime[key]),
    has: () => true,
}))

import { Game } from "../../src/game/scenes/Game"
import { Barbarian } from "../../src/game/creature/classes/Barbarian"
import { Lucio } from "../../src/game/creature/classes/Lucio"
import { calculateLucioPoisonBubbleTickDamage } from "../../src/game/creature/classes/LucioPoisonBubble"
import { Mage } from "../../src/game/creature/classes/Mage"
import { Skeleton } from "../../src/game/creature/monsters/Skeleton"
import { CombatClock } from "../../src/game/systems/CombatClock"
import { ItemRegistry } from "../../src/game/systems/Items/ItemRegistry"
import { INTERVAL_MS, STACK_PERCENT } from "../../src/game/systems/Items/completed/Archangelstaff"
import { DeathEaterTrait } from "../../src/game/systems/Traits/DeathEaterTrait"
import { createCombatArena } from "../support/combatArena"

void Game
const key = "archangelstaff"

function setup(ap = 100, mana = 10) {
    const arena = createCombatArena({ state: "idle" })
    const { scene } = arena
    const events = new EventEmitter()
    const time = new phaser.FakeClock()
    Object.assign(scene, { events, time, combatClock: new CombatClock(), isHydratingSavedRun: true })
    const holder = arena.addPlayer(new Barbarian(scene, "holder"), 0, 0)
    const enemy = arena.addEnemy(new Skeleton(scene), 260, 0)
    Object.assign(holder, { baseAbilityPower: ap, baseManaPerSecond: mana })
    const staff = ItemRegistry.create(key, scene)
    const resources = () => [events.listenerCount("preupdate"), events.listenerCount("update"), events.listenerCount("gamestate"), time.pending]
    const advance = (ms: number) => {
        const delta = scene.combatClock.advance(ms)
        events.emit("preupdate", scene.combatClock.nowMs, ms)
        time.advance(delta)
        events.emit("update", scene.combatClock.nowMs, ms)
    }
    const start = () => expect(scene.startRound()).toBe(true)
    return { arena, scene, holder, enemy, staff, resources, advance, start }
}

describe("Archangel's Staff", () => {
    it.each([true, false])("amplifies earned AP exactly once through refresh, death and removal (hat first: %s)", (first) => {
        const { scene, holder, enemy, arena, staff, resources, start, advance } = setup()
        arena.addPlayer(new Barbarian(scene, "survivor"), 100, 0)
        const hat = ItemRegistry.create("rabadon", scene)
        const baseline = resources()
        for (const item of first ? [hat, staff] : [staff, hat]) holder.equipItem(item)
        expect(holder.abilityPower).toBe(221)
        start()
        const active = resources()
        const gain = holder.baseAbilityPower * STACK_PERCENT / 100
        advance(INTERVAL_MS * 1.5)
        expect(holder.abilityPower).toBeCloseTo(221 + gain * 1.3)
        for (let i = 0; i < 3; i++) holder.refreshStats()
        expect(holder.abilityPower).toBeCloseTo(221 + gain * 1.3)
        expect(resources()).toEqual(active)
        advance(INTERVAL_MS / 2)
        const stacked = 221 + gain * 2 * 1.3
        expect(holder.abilityPower).toBeCloseTo(stacked)
        holder.takeDamage(holder.health + holder.shield + 1, enemy, "true")
        advance(INTERVAL_MS)
        expect(holder.abilityPower).toBe(221)
        holder.revive()
        expect(holder.abilityPower).toBeCloseTo(stacked)
        holder.unequipItem(hat)
        expect(holder.abilityPower).toBeCloseTo(120 + gain * 2)
        holder.equipItem(hat)
        expect(holder.abilityPower).toBeCloseTo(stacked)
        scene.roundFlow.requestEnd()
        expect(holder.abilityPower).toBe(221)
        scene.roundFlow.reset()
        holder.team.reset()
        start()
        expect(holder.abilityPower).toBe(221)
        advance(INTERVAL_MS)
        holder.unequipItem(staff)
        expect(holder.abilityPower).toBe(195)
        expect(resources()).toEqual(baseline)
    })

    it("registers the recipe and describes the actual base-stat bonuses", () => {
        expect(ItemRegistry.combinationResultFor("rod", "tear")).toBe(key)
        expect(ItemRegistry.describe(key).descriptionLines).toEqual([
            "+20% AP", "+20% base mana/s", "Passive: Gains 3% of base AP every 2 seconds during combat.",
        ])
    })

    it("starts at the state transition even without a stat refresh", () => {
        const { scene, holder, staff, advance, resources } = setup()
        const baseline = resources()
        holder.equipItem(staff)
        advance(14_500)
        scene.changeState("fighting")
        advance(1999)
        expect(holder.abilityPower).toBe(120)
        scene.events.emit("gamestate", "fighting")
        advance(1)
        expect(holder.abilityPower).toBe(123)
        scene.changeState("idle")
        expect(resources()).toEqual(baseline)
        expect(holder.abilityPower).toBe(120)
    })

    it("counts full combat intervals only and clears the bonus before the next preparation", () => {
        const { scene, holder, staff, advance, start } = setup()
        holder.equipItem(staff)
        advance(14_500)
        expect(holder).toMatchObject({ abilityPower: 120, manaPerSecond: 12 })
        start()
        expect(holder.abilityPower).toBe(120)
        advance(1999)
        expect(holder.abilityPower).toBe(120)
        advance(1)
        expect(holder.abilityPower).toBe(123)
        advance(2000)
        expect(holder.abilityPower).toBe(126)
        advance(6000)
        expect(holder.abilityPower).toBe(135)
        scene.roundFlow.requestEnd()
        expect(holder.abilityPower).toBe(120)
        scene.roundFlow.reset()
        holder.team.reset()
        advance(9000)
        expect(holder.abilityPower).toBe(120)
        start()
        advance(1999)
        expect(holder.abilityPower).toBe(120)
        advance(1)
        expect(holder.abilityPower).toBe(123)
    })

    it.each([[50, 0], [175, 7]])("uses base AP %i and base mana/s %i even when equipped mid-fight", (ap, mana) => {
        const { scene, holder, staff, advance, start } = setup(ap, mana)
        start()
        advance(7000)
        holder.equipItem(staff)
        expect(holder.manaPerSecond).toBeCloseTo(mana * 1.2)
        holder.addStatValue("abilityPower", 45)
        scene.combatClock.setSpeed(2)
        advance(999)
        expect(holder.abilityPower).toBeCloseTo(ap * 1.2 + 45)
        advance(1)
        expect(holder.abilityPower).toBeCloseTo(ap * 1.23 + 45)
        advance(9500)
        expect(holder.abilityPower).toBeCloseTo(ap * 1.5 + 45)
        scene.roundFlow.requestEnd()
        expect(holder.abilityPower).toBeCloseTo(ap * 1.2 + 45)
    })

    it("preserves stacks and partial intervals through refreshes without multiplying subscriptions", () => {
        const { holder, staff, resources, advance, start } = setup()
        const baseline = resources()
        for (let i = 0; i < 3; i++) {
            holder.equipItem(staff)
            holder.unequipItem(staff)
            expect(resources()).toEqual(baseline)
        }
        holder.equipItem(staff)
        start()
        const active = resources()
        advance(3000)
        for (let i = 0; i < 3; i++) holder.refreshStats()
        expect(resources()).toEqual(active)
        expect(holder.abilityPower).toBe(123)
        advance(999)
        expect(holder.abilityPower).toBe(123)
        advance(1)
        expect(holder.abilityPower).toBe(126)
    })

    it("keeps copies independent and starts fresh on another holder", () => {
        const { arena, scene, holder, staff, advance, start } = setup()
        const other = arena.addPlayer(new Barbarian(scene, "other"), 40, 0)
        other.baseAbilityPower = 200
        holder.equipItem(staff)
        holder.equipItem(ItemRegistry.create(key, scene))
        start()
        advance(4500)
        holder.refreshStats()
        expect(holder.abilityPower).toBe(152)
        other.equipItem(staff)
        expect(holder.abilityPower).toBe(126)
        expect(other.abilityPower).toBe(240)
        advance(1500)
        expect(holder.abilityPower).toBe(129)
        expect(other.abilityPower).toBe(240)
        advance(500)
        expect(other.abilityPower).toBe(246)
    })

    it("suspends the passive while dead and resumes once after revive without re-equipping", () => {
        const { arena, scene, holder, enemy, staff, advance, start, resources } = setup()
        arena.addPlayer(new Barbarian(scene, "survivor"), 100, 0)
        holder.equipItem(staff)
        start()
        const active = resources()
        advance(2500)
        expect(holder.abilityPower).toBe(123)
        holder.takeDamage(holder.health + holder.shield + 1, enemy, "true")
        expect(holder.active).toBe(false)
        expect(scene.state).toBe("fighting")
        expect(holder.abilityPower).toBe(120)
        advance(5000)
        expect(holder.abilityPower).toBe(120)
        holder.revive()
        expect(holder.abilityPower).toBe(123)
        advance(1499)
        expect(holder.abilityPower).toBe(123)
        advance(1)
        expect(holder.abilityPower).toBe(126)
        advance(2000)
        expect(holder.abilityPower).toBe(129)
        expect(resources()).toEqual(active)
    })

    it("includes Staff stacks in poison when a flying bubble hits in Death Eater's revive frame", () => {
        const { arena, scene, enemy, staff, advance, start } = setup()
        const lucio = arena.addPlayer(new Lucio(scene, "lucio"), 40, 0)
        lucio.equipItem(staff)
        start()
        const trait = new DeathEaterTrait([lucio.name])
        trait.activeStage = Math.min(...trait.stages.keys())
        trait.applyModifier(lucio)
        advance(3500)
        const stackedAP = lucio.abilityPower
        lucio.target = enemy
        lucio.landAttack()
        const scheduled = vi.spyOn(scene, "scheduleRoundCall")
        lucio.takeDamage(lucio.health + lucio.shield + 1, enemy, "true")
        expect(lucio.active).toBe(false)
        advance(scheduled.mock.calls[0][0])
        expect(lucio.active).toBe(true)

        // Physics resolves after the timer, before the next PRE_UPDATE. Only remove damage RNG.
        const expectedAP = stackedAP + lucio.baseAbilityPower * trait.stages.get(trait.activeStage)!.statsMultiplier
        vi.spyOn(lucio, "calculateDamage").mockImplementation((value) => ({ value, crit: false }))
        enemy.armor = 0
        const health = enemy.health
        arena.resolveProjectiles()
        enemy.selfUpdate(1)
        expect(health - enemy.health).toBeCloseTo(calculateLucioPoisonBubbleTickDamage(expectedAP))
        expect(lucio.abilityPower).toBeCloseTo(expectedAP)
        advance(500)
        expect(lucio.abilityPower).toBeCloseTo(expectedAP + lucio.baseAbilityPower * 0.03)
    })

    it("uses the new stack when Mage regenerates the last mana on the interval boundary", () => {
        const { arena, scene, enemy, staff, advance, start } = setup()
        const mage = arena.addPlayer(new Mage(scene, "mage"), 40, 0)
        // Mage starts with 65% of 120 mana. The Staff brings regeneration to 21/s.
        Object.assign(mage, { baseAbilityPower: 100, baseManaPerSecond: 17.5 })
        scene.events.on("update", () => mage.selfUpdate(scene.combatClock.frameDeltaMs))
        mage.equipItem(staff)
        start()
        mage.target = enemy
        const damage = vi.spyOn(mage, "calculateDamage")
        const health = enemy.health
        advance(1999)
        expect(mage.mana).toBeLessThan(mage.maxMana)
        expect(damage).not.toHaveBeenCalled()
        advance(1)
        expect(damage.mock.calls[0]?.[0]).toBe(123 * 3)
        expect(mage.mana).toBe(0)
        expect(enemy.health).toBeLessThan(health)
    })

    it.each(["destroy", "unequip", "idle"])("releases the passive on %s", (end) => {
        const { scene, holder, staff, advance, start, resources } = setup()
        start()
        const baseline = resources()
        holder.equipItem(staff)
        advance(2000)
        expect(holder.abilityPower).toBe(123)
        if (end === "unequip") holder.unequipItem(staff)
        else if (end === "idle") scene.changeState("idle")
        else holder.emit(end, holder)
        expect(resources()).toEqual(baseline)
        advance(6000)
        expect(holder.abilityPower).toBe(end === "unequip" ? 100 : 120)
    })
})

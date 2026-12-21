import { EventEmitter } from "node:events"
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
import { Archer } from "../../src/game/creature/classes/Archer"
import { Skeleton } from "../../src/game/creature/monsters/Skeleton"
import { TitanicHydra } from "../../src/game/systems/Items/artifact/TitanicHydra"
import { TitanicHydraCone } from "../../src/game/systems/Items/TitanicHydraCone"
import { createCombatArena } from "../support/combatArena"
import { ItemRegistry } from "../../src/game/systems/Items/ItemRegistry"
void Game
// The damage source the Recount shows is the item's current display name.
const hydraName = ItemRegistry.describe("titanichydra").name

function setup() {
    const arena = createCombatArena({ state: "idle" })
    const { scene } = arena
    Object.assign(arena.playerTeam, { saveCurrentCharacters() {} })
    Object.assign(scene, { saveProgress() {} })
    const holder = arena.addPlayer(new Archer(scene, "holder"))
    const enemy = (x: number, y = 0) => arena.addEnemy(new Skeleton(scene, "skeleton"), x, y)
    const victim = enemy(160)
    const item = new TitanicHydra(scene)
    expect(holder.requestEquip(item)).toBe(item)
    const roll = vi.spyOn(holder, "calculateDamage").mockImplementation(value => ({ value, crit: false }))
    scene.state = "fighting"
    return { ...arena, holder, victim, enemy, item, roll }
}

describe("Titanic Hydra", () => {
    it("hits the extended sector through its rim and samples positions again on each attack", () => {
        const { holder, victim, enemy } = setup()
        const cone = new TitanicHydraCone(holder, victim)
        const extended = enemy(225) // 81 px from the apex, outside the old sector
        extended.canBeTargeted = false
        const rim = enemy(cone.x + cone.radius)
        const outside = enemy(rim.x + 0.01)
        const immune = enemy(extended.x)
        vi.spyOn(immune, "isInvulnerable", "get").mockReturnValue(true)
        for (const unit of [extended, rim, outside, immune]) unit.armor = unit.shield = 0
        const hp = [extended, rim, outside, immune].map(unit => unit.health)
        const damage = holder.maxHealth * 0.03
        holder.onAttackLand("normal", victim)
        expect(extended.health).toBeCloseTo(hp[0] - damage)
        expect(rim.health).toBeCloseTo(hp[1] - damage)
        expect(outside.health).toBe(hp[2])
        expect(immune.health).toBe(hp[3])
        outside.teleportTo(extended.x, 0)
        holder.onAttackLand("normal", victim)
        expect(outside.health).toBeCloseTo(hp[2] - damage)
    })

    it("lands one arrow and one physical bonus per eligible enemy, including summons", () => {
        const { holder, scene, victim, enemy, enemyTeam, addPlayer, resolveProjectiles, roll } = setup()
        const sprites = vi.spyOn(scene.add, 'sprite')
        const ally = addPlayer(new Archer(scene, "ally"), 185)
        const armored = enemy(190)
        const summon = new Skeleton(scene, "skeleton")
        enemyTeam.minions.add(summon)
        summon.refreshStats()
        summon.teleportTo(200, 15)
        const inactive = enemy(180)
        inactive.active = false
        const missed = [ally, inactive, enemy(130), enemy(160, 35), enemy(260)]
        const untouched = missed.map(unit => unit.health)
        victim.armor = victim.shield = 0
        const takeDamage = victim.takeDamage.bind(victim)
        const primaryLosses: number[] = []
        const proc = vi.spyOn(victim, "takeDamage").mockImplementation((...args) => {
            const before = victim.health
            const result = takeDamage(...args)
            if (args[5] === hydraName) primaryLosses.push(before - victim.health)
            return result
        })
        const events = vi.fn()
        holder.on("dealt-damage", events)
        holder.target = victim
        holder.landAttack()
        expect(proc).not.toHaveBeenCalled()
        armored.armor = 25
        armored.shield = 1
        summon.armor = 0
        const hp = armored.health
        const summonHp = summon.health
        const cones = () => sprites.mock.calls.filter(call => call[2] === 'fx-titanic-hydra')
        expect(cones()).toHaveLength(0)
        resolveProjectiles()
        const bonus = holder.maxHealth * 0.03
        expect(proc).toHaveBeenCalledTimes(2)
        expect(proc).toHaveBeenLastCalledWith(bonus, holder, "normal", false, false, hydraName)
        expect(primaryLosses).toHaveLength(1)
        expect(primaryLosses[0]).toBeCloseTo(bonus)
        expect(roll).toHaveBeenCalledTimes(4)
        expect(events).toHaveBeenCalledTimes(1)
        expect(armored.health).toBeCloseTo(hp - bonus * 0.75 + 1)
        expect(armored.shield).toBe(0)
        expect(summon.health).toBeCloseTo(summonHp - bonus)
        expect(missed.map(unit => unit.health)).toEqual(untouched)
        expect(cones()).toHaveLength(1)
    })

    it("keeps the finishing cone alive through the synchronous change to idle", () => {
        const { holder, victim, scene, resolveProjectiles } = setup()
        const sprites = vi.spyOn(scene.add, 'sprite')
        Object.assign(scene, { events: new EventEmitter(), perRoundFx: new Phaser.GameObjects.Group(scene) })
        victim.armor = victim.shield = 0
        victim.health = holder.attackDamage + 1
        holder.target = victim
        holder.landAttack()
        resolveProjectiles()
        expect(scene.state).toBe("idle")
        const index = sprites.mock.calls.findIndex(call => call[2] === 'fx-titanic-hydra')
        const graphic = sprites.mock.results[index].value as Phaser.GameObjects.Sprite
        vi.spyOn(graphic,'destroy')
        expect(graphic.active).toBe(true)
        expect(scene.perRoundFx.contains(graphic)).toBe(false)
        scene.disposeRoundResources()
        scene.events.emit("gamestate", "idle") // preparation of the next floor
        expect(graphic.destroy).not.toHaveBeenCalled()
        scene.events.emit("shutdown")
        expect(graphic.destroy).toHaveBeenCalledOnce()
    })

    it("keeps a lethal hit's direction without damaging the corpse again", () => {
        const { holder, victim, enemy } = setup()
        const behind = enemy(185)
        const hp = behind.health
        const hit = vi.spyOn(victim, "takeDamage")
        victim.health = 1
        holder.onAttackLand("normal", victim)
        expect(victim.active).toBe(false)
        expect(hit).toHaveBeenCalledTimes(1)
        expect(behind.health).toBeLessThan(hp)
    })

    it("uses the current max HP and forwards crit without reacting to invalid hits", () => {
        const { holder, victim, roll, scene } = setup()
        holder.emit("afterAttack")
        holder.emit("attack-impact")
        holder.onHit(holder)
        scene.state = "idle"
        holder.onHit(victim)
        expect(roll).not.toHaveBeenCalled()
        scene.state = "fighting"
        const hit = vi.spyOn(victim, "takeDamage")
        holder.maxHealth *= 2
        roll.mockReturnValue({ value: 21, crit: true })
        holder.onHit(victim)
        expect(roll).toHaveBeenCalledWith(holder.maxHealth * 0.03)
        expect(hit).toHaveBeenCalledWith(21, holder, "normal", true, false, hydraName)
    })

    it("renews stats and listeners across resets, re-equipping, transfer and destruction", () => {
        const { holder, victim, scene, item, roll, addPlayer } = setup()
        const next = addPlayer(new Archer(scene, "next"))
        for (let round = 0; round < 3; round++) {
            scene.state = "idle"
            holder.reset()
            holder.refreshStats()
            expect(holder.maxHealth).toBeCloseTo(holder.baseMaxHealth * 1.35)
            expect(holder.health).toBeCloseTo(holder.maxHealth)
            expect(holder.attackDamage).toBeCloseTo(holder.baseAttackDamage * 1.35)
            scene.state = "fighting"
            holder.onHit(victim)
            expect(roll).toHaveBeenCalledTimes(round + 1)
            scene.state = "idle"
            holder.unequipItem(item)
            scene.state = "fighting"
            holder.onHit(victim)
            expect(roll).toHaveBeenCalledTimes(round + 1)
            scene.state = "idle"
            expect((round === 2 ? next : holder).requestEquip(item)).toBe(item)
        }
        scene.state = "fighting"
        const hit = vi.spyOn(victim, "takeDamage")
        holder.onHit(victim)
        next.onHit(victim)
        expect(hit).toHaveBeenCalledTimes(1)
        expect(hit.mock.calls[0][1]).toBe(next)
        next.destroy()
        expect(next.listenerCount("afterAttack")).toBe(0)
        expect(next.listenerCount("attack-impact")).toBe(0)
    })

    it("keeps independent copies on the opposing team", () => {
        const { scene, holder, victim, item } = setup()
        const other = new TitanicHydra(scene)
        item.removeFrom(holder)
        item.reapply(victim)
        other.reapply(victim)
        const hit = vi.spyOn(holder, "takeDamage")
        victim.onHit(holder)
        expect(hit).toHaveBeenCalledTimes(2)
        other.removeFrom(victim)
        victim.onHit(holder)
        expect(hit).toHaveBeenCalledTimes(3)
    })
})

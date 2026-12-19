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
import type { Creature } from "../../src/game/creature/Creature"
import { Antonio } from "../../src/game/creature/classes/Antonio"
import { Archer } from "../../src/game/creature/classes/Archer"
import { Freud } from "../../src/game/creature/classes/Freud"
import { Helyna } from "../../src/game/creature/classes/Helyna"
import { Lucio } from "../../src/game/creature/classes/Lucio"
import { Reno } from "../../src/game/creature/classes/Reno"
import { Robilton } from "../../src/game/creature/classes/Robilton"
import { Vania } from "../../src/game/creature/classes/Vania"
import { Skeleton } from "../../src/game/creature/monsters/Skeleton"
import { Demonic } from "../../src/game/creature/monsters/Demonic"
import type { PoisonBubble } from "../../src/game/objects/Projectile/PoisonBubble"
import { Dot } from "../../src/game/objects/StatusEffect/Dot"
import { Bramblevest } from "../../src/game/systems/Items/completed/Bramblevest"
import { ItemRegistry } from "../../src/game/systems/Items/ItemRegistry"
import { createCombatArena } from "../support/combatArena"

void Game

function vest(unit: Creature) {
    unit.equipItem(new Bramblevest(unit.scene), true)
    unit.refreshStats()
    unit.manaLocked = true
}

function prepare(attacker: Creature, holder: Creature) {
    vest(holder)
    attacker.target = holder
    attacker.manaLocked = true
    attacker.armor = 0
    attacker.maxHealth = attacker.health = 1_000
    attacker.unamplifiedAttackDamage = 10
    attacker.lifesteal = 0
    return vi.spyOn(attacker, "takeDamage")
}

function melee() {
    const arena = createCombatArena()
    const holder = arena.addPlayer(new Archer(arena.scene, "holder"))
    const attacker = arena.addEnemy(new Skeleton(arena.scene))
    const reply = prepare(attacker, holder)
    return { arena, attacker, holder, reply }
}

describe("Bramble Vest", () => {
    it.each([[1, 1_000, 20], [500, 1_000, 20], [500, 100, 2], [1, 2_000, 40]])(
        "floor %i, %i max health: retaliates for %i before armor, regardless of current health or crit",
        (floor, maxHealth, damage) => {
            const { arena, holder, attacker, reply } = melee()
            arena.scene.floor = floor
            attacker.maxHealth = maxHealth
            attacker.health = 100
            vi.spyOn(attacker, "tryCrit").mockReturnValue(true)
            vi.spyOn(holder, "tryCrit").mockReturnValue(true)
            holder.critDamageMultiplier = 10
            const roll = vi.spyOn(holder, "calculateDamage")
            attacker.landAttack()
            expect(reply).toHaveBeenCalledExactlyOnceWith(damage, holder, "normal", false, false, "Bramble Vest")
            expect(attacker.health).toBeCloseTo(100 - damage)
            expect(roll).not.toHaveBeenCalled()
        }
    )

    it("applies armor and then shield to the physical reply", () => {
        const { attacker, reply } = melee()
        attacker.armor = 25
        attacker.landAttack()
        expect(reply.mock.calls[0][0]).toBe(20)
        expect(attacker.health).toBe(985)
        attacker.shield = 10
        attacker.landAttack()
        expect(attacker.shield).toBe(0)
        expect(attacker.health).toBe(980)
    })

    it("reacts to absorbed and blocked hits but not idle hits", () => {
        const { arena, attacker, holder, reply } = melee()
        const hp = holder.health
        holder.shield = 1000
        attacker.landAttack()
        expect(holder.shield).toBeLessThan(1000)
        holder.shield = 0
        holder.armor = 100
        attacker.landAttack()
        expect(holder.health).toBe(hp)
        expect(attacker.health).toBe(960)
        arena.scene.state = "idle"
        attacker.landAttack()
        expect(reply).toHaveBeenCalledTimes(2)
    })

    it.each([true, false])("death precedes retaliation (surviving ally: %s)", survivingAlly => {
        const { arena, attacker, holder, reply } = melee()
        if (survivingAlly) arena.addPlayer(new Archer(arena.scene, "ally"))
        holder.armor = 0
        holder.health = 1
        attacker.landAttack()
        expect(holder.active).toBe(false)
        expect(reply).not.toHaveBeenCalled()
        expect(attacker.health).toBe(1000)
        expect(arena.scene.state).toBe(survivingAlly ? "fighting" : "idle")
        arena.flushTimers()
        expect(arena.outcomes).toEqual(survivingAlly ? [] : ["defeat"])
    })

    it("stops the bubble collision when thorns kill the last Lucio and dispose the projectile", () => {
        const arena = createCombatArena()
        const lucio = arena.addPlayer(new Lucio(arena.scene, "lucio"))
        const holder = arena.addEnemy(new Skeleton(arena.scene), 80, 0)
        const reply = prepare(lucio, holder)
        lucio.health = 1
        const onHit = vi.spyOn(lucio, "onHit")
        const spawn = vi.spyOn(arena.scene.add, "sprite")
        lucio.landAttack()
        const contact = arena.overlaps.find(hit => hit.group === arena.enemyTeam)!
        const bubble = contact.projectile as PoisonBubble
        // Phaser clears the scene on destruction; the runtime stub only deactivates the sprite.
        bubble.once("destroy", () => Object.assign(bubble, { scene: undefined }))

        expect(() => contact.callback(bubble, holder)).not.toThrow()
        expect(reply).toHaveBeenCalledTimes(1)
        expect(lucio.active).toBe(false)
        expect(bubble.scene).toBeUndefined()
        expect(spawn.mock.calls.filter(([, , key]) => key === "fx-poison-bubble-burst")).toHaveLength(1)
        expect(onHit).not.toHaveBeenCalled()
        expect(arena.scene.state).toBe("idle")
        arena.flushTimers()
        expect(arena.outcomes).toEqual(["defeat"])
    })

    it("Lucio triggers thorns at basic bubble contact, never on poison ticks or Poison Nova", () => {
        const arena = createCombatArena()
        const lucio = arena.addPlayer(new Lucio(arena.scene, "lucio"))
        const holder = arena.addEnemy(new Skeleton(arena.scene), 80, 0)
        const reply = prepare(lucio, holder)
        const hp = holder.health
        lucio.landAttack()
        expect(lucio.health).toBe(1000)
        const basic = arena.overlaps.find(hit => hit.group === arena.enemyTeam)!
        basic.callback(basic.projectile, holder)
        expect(holder.health).toBe(hp)
        expect(lucio.health).toBe(980)
        const poison = [...holder.statusEffects].find(effect => effect instanceof Dot)!
        poison.tick()
        expect(holder.health).toBeLessThan(hp)
        expect(lucio.health).toBe(980)

        const start = arena.overlaps.length
        lucio.castAbility()
        const nova = arena.overlaps.slice(start).find(hit => hit.group === arena.enemyTeam)!
        nova.callback(nova.projectile, holder)
        const novaPoison = [...holder.statusEffects].find(effect => effect instanceof Dot && effect !== poison)
        expect(novaPoison).toMatchObject({ abilityName: lucio.abilityName })
        expect(lucio.health).toBe(980)
        expect(reply).toHaveBeenCalledTimes(1)
    })

    it.each([Vania, Antonio, Robilton].map(Attacker => ({ name: Attacker.name, Attacker })))("$name lands one custom basic hit and takes one reply", ({ Attacker }) => {
        const arena = createCombatArena()
        const attacker = arena.addPlayer(new Attacker(arena.scene, "attacker"))
        const holder = arena.addEnemy(new Skeleton(arena.scene), 30, 0)
        const reply = prepare(attacker, holder)
        const hp = holder.health
        const hits = vi.spyOn(holder, "takeDamage")
        if (attacker instanceof Vania) {
            attacker.attacksCount = 2
            Object.assign(attacker, { anims: { currentAnim: { key: "vania-attacking1-right" } } })
        }
        attacker.landAttack()
        if (attacker instanceof Robilton) {
            const arrow = arena.overlaps.find(hit => hit.group === holder)!
            expect(attacker.health).toBe(1000)
            arrow.callback(arrow.projectile, holder)
        } else if (attacker instanceof Vania) {
            expect(attacker.health).toBe(1000)
            arena.resolveProjectiles()
            expect(hits.mock.calls[0][2]).toBe("true")
        }
        expect(holder.health).toBeLessThan(hp)
        expect(reply).toHaveBeenCalledExactlyOnceWith(20, holder, "normal", false, false, "Bramble Vest")
        expect(attacker.health).toBe(980)
    })

    it("only retaliates on the actual arrow collision, not a miss or a physical Volley", () => {
        const arena = createCombatArena()
        const attacker = arena.addPlayer(new Archer(arena.scene, "archer"))
        const holder = arena.addEnemy(new Skeleton(arena.scene))
        const other = arena.addEnemy(new Skeleton(arena.scene))
        const reply = prepare(attacker, holder)
        attacker.landAttack()
        const arrow = arena.overlaps.find(hit => hit.group === arena.enemyTeam)!
        arrow.callback(arrow.projectile, other)
        expect(other.health).toBeLessThan(other.maxHealth)
        attacker.landAttack()
        expect(reply).not.toHaveBeenCalled()
        attacker.maxHealth = 2_000
        arena.resolveProjectiles()
        expect(attacker.health).toBe(960)
        const before = holder.health
        attacker.castAbility()
        arena.resolveProjectiles()
        expect(holder.health).toBeLessThan(before)
        expect(reply).toHaveBeenCalledTimes(1)
    })

    it("distinguishes a basic fireball from a cast, periodic or generic damage labeled Attack", () => {
        const arena = createCombatArena()
        const holder = arena.addPlayer(new Archer(arena.scene, "holder"))
        const attacker = arena.addEnemy(new Demonic(arena.scene))
        const reply = prepare(attacker, holder)
        attacker.attributes.power.reset(10)
        attacker.landAttack()
        arena.resolveProjectiles()
        expect(attacker.health).toBe(980)
        const before = holder.health
        const calls = vi.spyOn(arena.scene, "scheduleRoundCall")
        attacker.castAbility()
        calls.mock.calls[0][1]()
        arena.resolveProjectiles()
        expect(holder.health).toBeLessThan(before)
        const dot = new Dot({ user: attacker, target: holder, abilityName: "Attack", tickDamage: 5, tickRate: 100, duration: 500, damageType: "poison" })
        const beforeTick = holder.health
        dot.tick()
        expect(holder.health).toBeLessThan(beforeTick)
        holder.takeDamage(5, attacker, "normal")
        expect(reply).toHaveBeenCalledTimes(1)
    })

    it("reflects only the primary Soul Knife hit even when Mente Afiada also deals damage", () => {
        const arena = createCombatArena()
        const attacker = arena.addPlayer(new Freud(arena.scene, "freud"))
        const holder = arena.addEnemy(new Skeleton(arena.scene))
        const reply = prepare(attacker, holder)
        vi.spyOn(attacker, "tryCrit").mockReturnValue(true)
        attacker.attributes.power.reset(10)
        const hits = vi.spyOn(holder, "takeDamage")
        attacker.landAttack()
        arena.resolveProjectiles()
        expect(hits.mock.calls.map(call => call[5])).toEqual(["Attack", "Mente Afiada"])
        expect(attacker.shield).toBeGreaterThan(0)
        expect(attacker.health).toBe(980)
        expect(reply).toHaveBeenCalledTimes(1)
    })

    it("a strengthened piercing shot triggers once per holder despite repeated overlaps", () => {
        const arena = createCombatArena()
        const attacker = arena.addPlayer(new Reno(arena.scene, "reno"))
        const first = arena.addEnemy(new Skeleton(arena.scene))
        const second = arena.addEnemy(new Skeleton(arena.scene))
        const reply = prepare(attacker, first)
        vest(second)
        attacker.attacksCount = 4
        attacker.landAttack()
        const shot = arena.overlaps.find(hit => hit.group === arena.enemyTeam)!
        for (const target of [first, first, second]) shot.callback(shot.projectile, target)
        expect(reply.mock.calls.map(call => call[1])).toEqual([first, second])
        expect(attacker.health).toBe(960)
    })

    it("each wearer hit by the same bear cleave retaliates independently", () => {
        const arena = createCombatArena()
        const attacker = arena.addPlayer(new Helyna(arena.scene, "bear"))
        const first = arena.addEnemy(new Skeleton(arena.scene))
        const second = arena.addEnemy(new Skeleton(arena.scene))
        const reply = prepare(attacker, first)
        vest(second)
        Object.assign(first.body!, { x: 10, y: 0 })
        Object.assign(second.body!, { x: 50, y: 0 })
        attacker["hitBearCleave"]({ minX: -100, minY: -100, maxX: 100, maxY: 100 })
        expect(reply).toHaveBeenCalledTimes(2)
        expect(reply.mock.calls[0][1]).toBe(first)
        expect(reply.mock.calls[1][1]).toBe(second)
        expect(attacker.health).toBe(960)
    })

    it("two opposing vests do not recurse and a pending bonus does not trigger extra thorns", () => {
        const { attacker, holder, reply } = melee()
        vest(attacker)
        attacker.target = holder
        attacker.armor = 0
        const hits = vi.spyOn(holder, "takeDamage")
        const before = attacker.health
        const hp = holder.health
        attacker.pendingAttackBonuses.set("bonus", victim => victim.takeDamage(1, attacker, "normal"))
        attacker.landAttack()
        attacker.landAttack()
        expect(holder.health).toBeLessThan(hp)
        expect(hits).toHaveBeenCalledTimes(3)
        expect(reply).toHaveBeenCalledTimes(2)
        expect(attacker.health).toBeCloseTo(before - 0.04 * attacker.maxHealth)
    })

    it("keeps the recipe, stats and one reaction per equipped copy across refreshes and rounds", () => {
        expect(ItemRegistry.combinationResultFor("vest", "vest")).toBe("bramblevest")
        const arena = createCombatArena({ state: "idle" })
        arena.scene.saveProgress = vi.fn()
        const holder = arena.addPlayer(new Archer(arena.scene, "holder"))
        const attacker = arena.addEnemy(new Skeleton(arena.scene))
        const hp = holder.maxHealth
        const armor = holder.armor
        const first = new Bramblevest(arena.scene)
        const second = new Bramblevest(arena.scene)
        arena.scene.availableItems.add(first)
        arena.scene.availableItems.add(second)
        const hit = (copies: number) => {
            arena.scene.state = "fighting"
            attacker.target = holder
            attacker.armor = 0
            const before = attacker.health
            attacker.landAttack()
            expect(attacker.health).toBeCloseTo(before - attacker.maxHealth * 0.02 * copies)
            expect(holder.listenerCount("basic-attack-taken")).toBe(copies)
        }
        holder.requestEquip(first)
        expect(holder.maxHealth).toBeCloseTo(hp + holder.baseMaxHealth * 0.05)
        expect(holder.armor).toBe(armor + 15)
        hit(1)
        holder.refreshStats()
        holder.refreshStats()
        hit(1)
        arena.scene.state = "idle"
        holder.requestUnequip(first)
        hit(0)
        arena.scene.state = "idle"
        holder.requestEquip(first)
        hit(1)
        arena.scene.state = "idle"
        holder.requestEquip(second)
        holder.reset()
        holder.refreshStats()
        hit(2)
        arena.scene.state = "idle"
        holder.requestUnequip(first)
        hit(1)
    })
})

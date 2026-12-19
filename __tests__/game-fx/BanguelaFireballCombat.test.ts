import { afterEach, expect, it, vi } from "vitest"

const runtime = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    return Object.assign(globalThis, { Phaser: createPhaserRuntimeStub() }).Phaser
})
vi.mock("phaser", () => new Proxy({ __esModule: true }, {
    get: (target, key) => key === "default" ? runtime : key in target ? Reflect.get(target, key) : runtime[key],
    has: () => true,
}))

import { Game } from "../../src/game/scenes/Game"
import Phaser from "phaser"
import { EventBus } from "../../src/game/tools/EventBus"
import { Banguela } from "../../src/game/creature/classes/Banguela"
import { Skeleton } from "../../src/game/creature/monsters/Skeleton"
import { Fireball } from "../../src/game/objects/Projectile/Fireball"
import { FireHit } from "../../src/game/fx/FireHit"
import { EdnoSpectralShield } from "../../src/game/fx/EdnoSpectralShield"
import { permissive } from "../support/phaserRuntimeStub"
import { createCombatArena } from "../support/combatArena"

afterEach(() => {
    EventBus.emit("gamestate", "idle")
    vi.restoreAllMocks()
})

function combat() {
    const arena = createCombatArena()
    const { scene } = arena
    const attacker = arena.addPlayer(new Banguela(scene, "dragon"))
    const victim = arena.addEnemy(new Skeleton(scene), 50, 70)
    victim.health = victim.maxHealth = 5000
    attacker.target = victim
    const contacts: FireHit[] = []
    scene.onHitFx = Game.prototype.onHitFx
    Object.assign(scene.add, { existing: (sprite: unknown) => {
        if (sprite instanceof FireHit) contacts.push(sprite)
    } })
    const damage = vi.spyOn(victim, "takeDamage")
    const landed = vi.spyOn(attacker, "onAttackLand")
    const roll = vi.spyOn(attacker, "calculateDamage").mockReturnValue({ value: 100, crit: true })
    return { ...arena, attacker, victim, contacts, damage, landed, roll }
}

it.each(["normal", "fire"])("shows the actual %s health loss above the FireHit", type => {
    const { attacker, victim, contacts, scene, frame, resolveProjectiles } = combat()
    const entries: (Phaser.GameObjects.Sprite & { front: { text: string; tint: number } })[] = []
    // Real showDamageText, with stateful display objects in place of the arena's no-op factories.
    Object.assign(scene.add, {
        text: () => Object.assign(new Phaser.GameObjects.Sprite(scene, 0, 0, ""), {
            text: "",
            setShadow() { return this },
            setText(text: string) { this.text = text; return this },
        }),
        container: () => {
            const entry = new Phaser.GameObjects.Sprite(scene, 0, 0, "") as typeof entries[number]
            entries.push(entry)
            return entry
        },
    })
    if (type === "normal") attacker.landAttack()
    else {
        const timers = vi.spyOn(scene.time, "delayedCall")
        attacker.castAbility()
        frame(Math.max(...timers.mock.calls.map(([ms]) => ms)))
    }
    const before = victim.health
    resolveProjectiles()
    const lost = before - victim.health
    expect(lost).toBeGreaterThan(0)
    expect(entries.length).toBeGreaterThan(0)
    expect(contacts).toHaveLength(entries.length)
    for (const [i, entry] of entries.entries()) {
        expect(contacts[i]).toMatchObject({ sprite: "fx-firehit", x: victim.x, y: victim.y })
        expect(entry.visible).toBe(true)
        expect(entry.alpha).toBe(1)
        expect(Math.abs(entry.x - victim.x)).toBeLessThanOrEqual(2)
        expect(entry.y).toBe(victim.y - 18)
        expect(entry.front.text).toBe(String(Math.round(lost / entries.length)))
        expect(entry.front.tint).toBe(type === "normal" ? 0xf2eee3 : 0xff6b6b)
    }
})

it.each([0, 5000])("replaces normal feedback once without changing basic damage, shield %i", shield => {
    const { attacker, victim, contacts, damage, landed, overlaps } = combat()
    victim.shield = shield
    const normal = vi.spyOn(victim, "onNormalHit")
    const bonus = vi.fn(() => 0), after = vi.fn(), taken = vi.fn(), dealt = vi.fn()
    attacker.pendingAttackBonuses.set("test", bonus)
    attacker.on("afterAttack", after)
    attacker.on("dealt-damage", dealt)
    victim.on("basic-attack-taken", taken)
    const mana = vi.spyOn(attacker, "gainMana")
    attacker.landAttack()
    expect(contacts).toHaveLength(0)
    const { projectile, callback } = overlaps.find(o => o.projectile instanceof Fireball)!
    callback(projectile, victim)
    callback(projectile, victim)
    expect(landed).toHaveBeenCalledExactlyOnceWith("normal", victim)
    expect(damage).toHaveBeenCalledExactlyOnceWith(100, attacker, "normal", true, true, "Attack", "basic-attack")
    expect(dealt.mock.calls[0][2]).toBe("normal")
    expect(bonus).toHaveBeenCalledExactlyOnceWith(victim)
    expect(mana).toHaveBeenCalledExactlyOnceWith(attacker.manaPerAttack)
    expect(after).toHaveBeenCalledExactlyOnceWith(victim)
    expect(taken).toHaveBeenCalledOnce()
    expect(normal).not.toHaveBeenCalled()
    expect(contacts).toHaveLength(1)
    expect(contacts[0]).toMatchObject({ x: victim.x, y: victim.y, sprite: "fx-firehit" })
    contacts[0].emit("animationcomplete")
    expect(contacts[0].active).toBe(false)
})

it("skips inactive targets, blocks and unrelated item damage", () => {
    const { victim, attacker, contacts, damage, roll, resolveProjectiles } = combat()
    const normal = vi.spyOn(victim, "onNormalHit")
    attacker.landAttack()
    victim.active = false
    resolveProjectiles()
    expect(damage).not.toHaveBeenCalled()
    victim.active = true
    roll.mockReturnValue({ value: 0, crit: false })
    resolveProjectiles()
    expect(damage).toHaveBeenCalledOnce()
    victim.takeDamage(1, attacker, "normal", false, true, "Item")
    expect(normal).toHaveBeenCalledOnce()
    expect(contacts).toHaveLength(0)
})

it("uses the actual collision victim after retargeting, including lethal hits", () => {
    const { attacker, victim, contacts, overlaps, addEnemy, scene } = combat()
    attacker.landAttack()
    attacker.target = addEnemy(new Skeleton(scene), 90, 70)
    victim.health = 1
    const { projectile, callback } = overlaps.find(o => o.projectile instanceof Fireball)!
    callback(projectile, victim)
    expect(victim.active).toBe(false)
    expect(contacts).toHaveLength(1)
    expect(contacts[0]).toMatchObject({ x: 50, y: 70 })
})

it("keeps the first eligible minion contact even when aiming at another enemy", () => {
    const { attacker, scene, enemyTeam, damage, contacts, overlaps } = combat()
    const minion = new Skeleton(scene)
    enemyTeam.minions.add(minion)
    minion.refreshStats()
    minion.health = minion.maxHealth = 5000
    minion.setPosition(25, 35)
    attacker.landAttack()
    const overlap = overlaps.find(o => o.projectile instanceof Fireball && o.group === enemyTeam.minions)!
    overlap.callback(overlap.projectile, minion)
    expect(contacts).toHaveLength(1)
    expect(contacts[0]).toMatchObject({ x: 25, y: 35 })
    expect(overlap.projectile.active).toBe(false)
    expect(damage).not.toHaveBeenCalled()
})

it.each(["wall", "shield", "destroy"])("does not spawn a basic FireHit on %s", reason => {
    const { attacker, scene, victim, damage, contacts, overlaps } = combat()
    Object.assign(scene, { projectiles: permissive({}) })
    attacker.landAttack()
    const shot = overlaps.find(o => o.projectile instanceof Fireball)!.projectile as Fireball
    if (reason === "shield") {
        const barrier = new EdnoSpectralShield(victim, 1, () => {})
        const shield = overlaps.find(o => o.group === scene.projectiles)!
        shield.callback(shield.projectile, shot)
        barrier.cleanup()
    } else if (reason === "wall") shot.onHitWall()
    else shot.destroy()
    expect(shot.active).toBe(false)
    expect(damage).not.toHaveBeenCalled()
    expect(contacts).toHaveLength(0)
})

it("creates one independent contact per Flaming Orb without triggering a basic attack", () => {
    const { attacker, victim, damage, contacts, landed, scene, frame, resolveProjectiles, overlaps } = combat()
    const timers = vi.spyOn(scene.time, "delayedCall")
    attacker.castAbility()
    const shots = new Set(overlaps.map(o => o.projectile).filter(p => p instanceof Fireball))
    expect(shots.size).toBeGreaterThan(0)
    frame(Math.max(...timers.mock.calls.map(([ms]) => ms)))
    expect(contacts).toHaveLength(0)
    resolveProjectiles()
    expect(damage).toHaveBeenCalledTimes(shots.size)
    expect(contacts).toHaveLength(shots.size)
    for (const args of damage.mock.calls) expect(args).toEqual([100, attacker, "fire", true, true, attacker.abilityName])
    for (const effect of contacts) expect(effect).toMatchObject({ x: victim.x, y: victim.y })
    expect(landed).not.toHaveBeenCalled()
})

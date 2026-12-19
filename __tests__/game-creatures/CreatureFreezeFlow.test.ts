import "../support/skeletonRuntime"
import { EventEmitter } from "node:events"
import "../../src/game/scenes/Game"
import { expect, it, vi } from "vitest"
import { createCombatArena } from "../support/combatArena"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { Freeze } from "../../src/game/objects/StatusEffect/Freeze"

function setup(name = "skeleton") {
    const arena = createCombatArena()
    const unit = arena.addEnemy(MonsterRegistry.create(name, arena.scene))
    const hero = arena.addPlayer(CharacterRegistry.create("freud", arena.scene, "f"), 40, 0)
    unit.target = hero
    return { ...arena, unit, hero, freeze: new Freeze(unit, hero, 100) }
}

it.each(["skeleton", "skeleton_archer"])("cancels %s before impact even after thaw", name => {
    const { unit, hero, freeze, playAnimation, overlaps, resolveProjectiles } = setup(name)
    const hit = vi.fn()
    unit.on("afterAttack", hit)
    unit.startAttack()
    expect(unit.attacking).toBe(true)
    const health = hero.health
    freeze.start()
    unit.startAttack()
    expect(unit.attacking).toBe(false)
    playAnimation(unit)
    freeze.cancel()
    playAnimation(unit)
    expect(hit).not.toHaveBeenCalled()
    expect(hero.health).toBe(health)
    expect(overlaps).toHaveLength(0)
    unit.startAttack()
    playAnimation(unit)
    freeze.start()
    const mana = unit.mana
    resolveProjectiles()
    // An arrow already in flight still damages the victim, but cannot trigger
    // post-attack passives on the immobilized archer. Melee landed before freeze.
    expect(hero.health).toBeLessThan(health)
    expect(hit).toHaveBeenCalledTimes(name === "skeleton_archer" ? 0 : 1)
    expect(unit.mana).toBe(mana)
})

it("keeps full mana through overlaps and casts once after the last release", () => {
    const { unit, hero, freeze } = setup()
    Object.assign(unit.scene, { events: new EventEmitter() })
    unit.casting = true
    unit.gainMana(unit.maxMana)
    freeze.start()
    unit.casting = false
    const cast = vi.fn()
    unit.on("cast", cast)
    const published = vi.fn()
    unit.scene.events.on("creature-cast", published)
    const second = new Freeze(unit, hero, freeze.duration * 2)
    second.start()
    expect(second.fxSprite).toBe(freeze.fxSprite)
    unit.startCastingAbility()
    unit.update(0, freeze.duration)
    expect(unit.frozen).toBe(true)
    expect(unit.mana).toBe(unit.maxMana)
    expect(cast).not.toHaveBeenCalled()
    expect(published).not.toHaveBeenCalled()
    unit.update(0, freeze.duration)
    unit.update(0, 0)
    unit.update(0, 0)
    expect(cast).toHaveBeenCalledOnce()
    expect(published).toHaveBeenCalledOnce()
    unit.scene.events.off("creature-cast", published)
    expect(unit.mana).toBe(0)
})

it("retains independent locks through renewal, cancellation and reverse expiry", () => {
    const { unit, hero, freeze } = setup()
    unit.startChanneling()
    const interruption = vi.fn()
    unit.on("frozen", interruption)
    freeze.start()
    const short = new Freeze(unit, hero, freeze.duration / 2)
    short.start()
    unit.update(0, short.duration)
    expect(short.active).toBe(false)
    freeze.resetDuration()
    unit.update(0, short.duration)
    expect(unit.frozen).toBe(true)
    expect(interruption).toHaveBeenCalledOnce()
    freeze.cancel()
    expect(unit).toMatchObject({ frozen: false, attackLocked: true, manaLocked: true, moveLocked: true })
    freeze.start()
    unit.refreshStats()
    expect(freeze.active).toBe(false)
    expect(unit.frozen).toBe(false)
    expect(unit.body.moves).not.toBe(false)
})

it("allows healing and shields, and never casts during lethal cleanup", () => {
    const { unit, hero, freeze } = setup()
    unit.casting = true
    unit.gainMana(unit.maxMana)
    freeze.start()
    unit.casting = false
    const cast = vi.fn()
    unit.on("cast", cast)
    unit.takeDamage(unit.health / 2, hero, "true")
    const hp = unit.health
    unit.heal(hp / 2)
    expect(unit.health).toBeGreaterThan(hp)
    unit.gainShield(hp)
    expect(unit.shield).toBeGreaterThan(0)
    unit.takeDamage(unit.health + unit.shield + 1, hero, "true")
    expect(unit.active).toBe(false)
    expect(freeze.active).toBe(false)
    expect(cast).not.toHaveBeenCalled()
})

it("blocks gain, drain, regen and spending without preventing damage or rage gain", () => {
    const { unit, hero, freeze } = setup()
    unit.gainMana(unit.maxMana / 3)
    const mana = unit.mana
    freeze.start()
    unit.gainMana(-1)
    unit.regenMana(1000)
    hero.onHit(unit)
    unit.gainMana(7)
    expect(unit.mana).toBe(mana)
    expect(unit.spendResource(1)).toBe(false)
    unit.setResourceType("energy")
    const energy = unit.energy
    expect(unit.spendResource(1)).toBe(false)
    unit.gainEnergy(-5)
    expect(unit.energy).toBe(energy)
    unit.setResourceType("rage")
    unit.maxRage = 100
    unit.takeDamage(unit.health / 4, hero, "true")
    expect(unit.rage).toBeGreaterThan(0)
    expect(unit.spendResource(unit.rage)).toBe(false)
})

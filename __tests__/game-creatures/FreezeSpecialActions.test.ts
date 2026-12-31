import "../support/skeletonRuntime"
import "../../src/game/scenes/Game"
import { afterEach, expect, it, vi } from "vitest"
import { createCombatArena } from "../support/combatArena"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { Freeze } from "../../src/game/objects/StatusEffect/Freeze"
import { DRANHO_CHANNEL_TICK_MS } from "../../src/game/creature/classes/DranhoChannel"
import { slimeSplitHealthThreshold } from "../../src/game/creature/monsters/Slime"
import { WinterTrait } from "../../src/game/systems/Traits/WinterTrait"
import { RNG } from "../../src/game/tools/RNG"
import { CombatClock } from "../../src/game/systems/CombatClock"
import { EventBus } from "../../src/game/tools/EventBus"
import { Blizzard, BLIZZARD_DOT_TICK_RATE_MS } from "../../src/game/fx/Blizzard"

afterEach(() => {
    EventBus.emit("gamestate", "idle")
    vi.restoreAllMocks()
})

function duel(name: string, monster = "skeleton", distance = 30) {
    const arena = createCombatArena()
    const hero = arena.addPlayer(CharacterRegistry.create(name, arena.scene, name), 100, 100)
    const enemy = arena.addEnemy(MonsterRegistry.create(monster, arena.scene), 100 + distance, 100)
    hero.target = enemy
    enemy.target = hero
    return { ...arena, hero, enemy, freeze: new Freeze(hero, enemy, 10000) }
}

it("keeps Blizzard active during caster freeze and ticks damage on the immobilized target", () => {
    const { hero, enemy, overlaps, freeze } = duel("jadis")
    hero.regenMana(Math.ceil(1000 * (hero.maxMana - hero.mana) / hero.manaPerSecond))
    const overlap = overlaps.find(o => o.projectile instanceof Blizzard)!
    const storm = overlap.projectile as Blizzard
    freeze.start()
    overlap.callback(storm, enemy)
    expect(enemy.frozen).toBe(true)
    const hp = enemy.health
    const mana = enemy.mana
    enemy.update(0, BLIZZARD_DOT_TICK_RATE_MS)
    expect(enemy.health).toBeLessThan(hp)
    expect(enemy.mana).toBe(mana)
    expect(enemy.frozen).toBe(true)
    storm.destroy()
    expect(hero.frozen).toBe(true)
    expect(hero.moveLocked).toBe(false)
})

it("interrupts Dranho immediately and starts a fresh channel after thaw", () => {
    const { hero, enemy, freeze } = duel("dranho")
    hero.update(0, DRANHO_CHANNEL_TICK_MS / 2)
    expect(hero.attackLocked).toBe(true)
    freeze.start()
    expect(hero.attackLocked).toBe(false)
    const hp = enemy.health
    hero.update(100, DRANHO_CHANNEL_TICK_MS * 2)
    expect(enemy.health).toBe(hp)
    freeze.cancel()
    hero.update(200, DRANHO_CHANNEL_TICK_MS)
    expect(enemy.health).toBeLessThan(hp)
})

it("keeps Saulo outside the clamp without emitting gas", () => {
    const { hero, freeze } = duel("saulo")
    hero.setPosition(-50, -20)
    freeze.start()
    hero.update(0, freeze.duration / 2)
    expect([hero.x, hero.y]).toEqual([-50, -20])
    expect(hero).toMatchObject({ gasClouds: [] })
})

it("does not spend Ragnaros' retaliation cooldown", () => {
    const { hero, enemy, freeze, scene } = duel("ragnaros")
    Object.assign(scene, { combatClock: new CombatClock() })
    const cast = vi.fn()
    hero.on("cast", cast)
    freeze.start()
    hero.takeDamage(1, enemy, "true")
    expect(cast).not.toHaveBeenCalled()
    freeze.cancel()
    hero.takeDamage(1, enemy, "true")
    expect(cast).toHaveBeenCalledOnce()
})

it("keeps the original Slime frozen through a passive split", () => {
    const { enemy, hero, enemyTeam } = duel("mordred", "slime")
    new Freeze(enemy, hero, 2000).start()
    enemy.takeDamage(enemy.health * (1 - slimeSplitHealthThreshold / 2), hero, "true")
    expect(enemyTeam.getChildren().length).toBeGreaterThan(1)
    expect(enemy.frozen).toBe(true)
})

it.each(["front", "middle"] as const)("blocks Helyna's %s form skills and energy changes", placement => {
    const { hero, enemy, freeze } = duel("helyna")
    vi.spyOn(hero, "getPlacement").mockReturnValue(placement)
    hero.gainMana(hero.maxMana)
    expect(hero.resourceType).toBe(placement === "front" ? "rage" : "energy")
    freeze.start()
    hero.takeDamage(hero.health * 0.8, enemy, "true")
    const before = hero.getCurrentResourceValue()
    const effects = [...hero.statusEffects]
    const hp = enemy.health
    hero.update(0, 500)
    expect(hero.getCurrentResourceValue()).toBe(before)
    expect(enemy.health).toBe(hp)
    expect([...hero.statusEffects]).toEqual(effects)
})

it("cancels Fandral's approach and rejects a late landing", () => {
    const { hero, enemy, freeze, tweens } = duel("fandral", "skeleton", 500)
    hero.gainMana(hero.maxMana)
    const jump = tweens.find(t => t.config.targets === hero && "x" in t.config)!
    freeze.start()
    expect(jump.stopped).toBe(true)
    expect(hero.casting).toBe(false)
    freeze.cancel()
    if (typeof jump.config.onComplete === "function") jump.config.onComplete()
    expect(hero.x).toBe(100)
    expect(enemy.health).toBe(enemy.maxHealth)
})

it("Winter freezes an attacking monster and Mordred cannot teleport while frozen", () => {
    const { hero, enemy, freeze, playAnimation } = duel("mordred")
    // Keep this contact a basic attack: Mordred normally starts one hit away from Shadow Step.
    hero.mana = 0
    const winter = new WinterTrait([hero.name])
    winter.activeStage = Math.min(...winter.stages.keys())
    winter.applyModifier(hero)
    vi.spyOn(RNG, "chance").mockReturnValue(0)
    const healthBeforeAttack = enemy.health
    enemy.startAttack()
    hero.startAttack()
    playAnimation(hero)
    expect(enemy.health).toBeLessThan(healthBeforeAttack)
    expect(enemy.health).toBeGreaterThan(0)
    expect(enemy.frozen).toBe(true)
    expect(enemy.attacking).toBe(false)
    freeze.start()
    const x = hero.x
    const hp = enemy.health
    hero.startCastingAbility()
    expect(hero.x).toBe(x)
    expect(enemy.health).toBe(hp)
    winter.removeFrom(hero)
})

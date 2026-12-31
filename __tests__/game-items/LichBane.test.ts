import { expect, it, vi } from "vitest"

vi.mock("phaser", async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    const runtime = createPhaserRuntimeStub()
    ;(globalThis as Record<string, unknown>).Phaser = runtime
    return new Proxy({ __esModule: true }, {
        get: (target, key) => key === "default" ? runtime : key in target ? Reflect.get(target, key) : runtime[key],
        has: () => true,
    })
})

import { Game } from "../../src/game/scenes/Game"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { Antonio } from "../../src/game/creature/classes/Antonio"
import { Helyna } from "../../src/game/creature/classes/Helyna"
import { mitigatedDamage } from "../../src/game/creature/components/CreatureDamage"
import { Skeleton } from "../../src/game/creature/monsters/Skeleton"
import { ItemRegistry } from "../../src/game/systems/Items/ItemRegistry"
import { SorcererTrait } from "../../src/game/systems/Traits/SorcererTrait"
import { thrust } from "../../src/game/systems/FallenLegion/FallenLegionRules"
import { DamageChart } from "../../src/game/tools/DamageChart"
import { createCombatArena } from "../support/combatArena"
void Game

function setup(key: string) {
    const arena = createCombatArena({ state: "idle" })
    const { scene, playerTeam } = arena
    Object.assign(playerTeam, { saveCurrentCharacters() {} })
    Object.assign(scene, { saveProgress() {} })
    const hero = arena.addPlayer(CharacterRegistry.create(key, scene, key), 200, 300)
    const victim = arena.addEnemy(new Skeleton(scene), 240, 300)
    const item = ItemRegistry.create("lichbane", scene)
    expect(hero.requestEquip(item)).toBe(item)
    const chart = new DamageChart(playerTeam)
    Object.assign(playerTeam, { damageChart: chart })
    scene.state = "fighting"
    victim.health = victim.maxHealth = 10000
    victim.armor = victim.shield = 0
    hero.target = victim
    hero.minDamageMultiplier = hero.maxDamageMultiplier = 1
    hero.critChance = -1
    const bonus = () => {
        chart.flush()
        return chart.getState().damage[0].details.find(d => d.name === "Lich Bane")?.magical ?? 0
    }
    return { ...arena, hero, victim, bonus }
}

it.each(["maximus", "laherce", "antonio"])("%s: cast, basic hit and real Recount credit only once", key => {
    const { hero, victim, bonus, playAnimation, resolveProjectiles } = setup(key)
    hero.gainMana(hero.maxMana)
    expect(hero.pendingAttackBonuses.size).toBe(1)
    resolveProjectiles() // Volley is a spell
    expect(bonus()).toBe(0)
    const hp = victim.health
    const expected = hero.abilityPower * 2
    const dealt = vi.fn()
    const taken = vi.fn()
    victim.on("basic-attack-taken", taken)
    hero.on("dealt-damage", dealt)
    hero.startAttack()
    playAnimation(hero)
    if (key === "laherce") expect(victim.health).toBe(hp)
    resolveProjectiles()
    const legionDamage = key === "maximus" ? thrust(hero.attackDamage) : 0
    expect(hp - victim.health).toBeCloseTo(expected + hero.attackDamage + legionDamage)
    const strikes = dealt.mock.calls.filter(([, , , source]) => source === hero.abilityName)
    expect(strikes).toHaveLength(key === "maximus" ? 1 : 0)
    expect(dealt.mock.calls).toHaveLength(1 + strikes.length)
    expect(taken).toHaveBeenCalledOnce()
    if (hero instanceof Antonio) expect(hero["eggs"].get(victim)?.eggs).toBeGreaterThan(0)
    expect(bonus()).toBeCloseTo(expected)
    hero.landAttack()
    resolveProjectiles()
    expect(bonus()).toBeCloseTo(expected)
})

it("keeps the armed hit on a miss, death or invulnerability", () => {
    const { hero, victim, bonus } = setup("maximus")
    hero.gainMana(hero.maxMana)
    hero.target = undefined
    hero.landAttack()
    expect(hero.pendingAttackBonuses.size).toBe(1)
    hero.target = victim
    victim.active = false
    hero.landAttack()
    victim.active = true
    const immune = vi.spyOn(victim, "isInvulnerable", "get").mockReturnValue(true)
    hero.landAttack()
    expect(hero.pendingAttackBonuses.size).toBe(1)
    immune.mockRestore()
    hero.landAttack()
    expect(bonus()).toBeCloseTo(hero.abilityPower * 2)
})

it("rearms after a projectile in flight spends the initial charge before Sorcerer's extra cast", () => {
    const { hero, scene, frame, resolveProjectiles, bonus } = setup("melo")
    const trait = new SorcererTrait([hero.name])
    trait.activeStage = Math.min(...trait.stages.keys())
    trait.tryApply(hero)
    const scheduled = vi.spyOn(scene, "scheduleRoundCall")
    hero.landAttack()
    hero.startCastingAbility()
    resolveProjectiles()
    const damage = hero.abilityPower * 2
    expect(bonus()).toBeCloseTo(damage)
    expect(hero.pendingAttackBonuses.size).toBe(0)
    frame(scheduled.mock.calls[0][0])
    expect(scheduled).toHaveBeenCalledOnce()
    expect(hero.pendingAttackBonuses.size).toBe(1)
    hero.landAttack()
    resolveProjectiles()
    expect(bonus()).toBeCloseTo(damage * 2)
})

it.each(["antonio", "maximus"])("%s: lethal bonus still triggers one Hydra cone without hitting the corpse", key => {
    const { hero, victim, scene, addEnemy, bonus } = setup(key)
    scene.state = "idle"
    const hydra = ItemRegistry.create("titanichydra", scene)
    expect(hero.requestEquip(hydra)).toBe(hydra)
    scene.state = "fighting"
    hero.target = victim
    hero.startCastingAbility()
    const behind = addEnemy(new Skeleton(scene), victim.x + 30, victim.y)
    behind.armor = 0
    const hp = behind.health
    victim.health = hero.attackDamage + 1
    const hit = vi.spyOn(victim, "takeDamage")
    const sprites = vi.spyOn(scene.add, "sprite")
    hero.landAttack()
    expect(victim.active).toBe(false)
    expect(hit).toHaveBeenCalledOnce()
    expect(bonus()).toBeCloseTo(2 * hero.abilityPower)
    const legionDamage = key === "maximus" ? thrust(hero.attackDamage) : 0
    expect(hp - behind.health).toBeCloseTo(hero.maxHealth * 0.03 + legionDamage)
    expect(sprites.mock.calls.filter(call => call[2] === "fx-titanic-hydra")).toHaveLength(1)
})

it.each(["lucio", "vania", "freud", "reno"])("%s: only the basic contact spends the charge", key => {
    const { hero, victim, bonus, resolveProjectiles } = setup(key)
    if (key === "lucio") hero.startCastingAbility()
    else hero.emit("cast") // passive characters: simulate an already armed source
    resolveProjectiles()
    expect(hero.pendingAttackBonuses.size).toBe(1)
    if (key === "vania") {
        Object.assign(hero, { attacksCount: 2, anims: { ...hero.anims, currentAnim: { key: "vania-attacking1-right" } } })
    }
    if (key === "reno") Object.assign(hero, { attacksCount: 4 })
    const hp = victim.health
    hero.landAttack()
    resolveProjectiles()
    expect(hp - victim.health).toBeGreaterThanOrEqual(hero.abilityPower * 2)
    expect(bonus()).toBeCloseTo(hero.abilityPower * 2)
    expect(hero.pendingAttackBonuses.size).toBe(0)
})

it("bear sweep prioritizes the primary and keeps a new charge from the same sweep", () => {
    const { hero, victim, bonus, addEnemy, scene } = setup("helyna")
    if (!(hero instanceof Helyna)) throw Error("Helyna expected")
    const primary = addEnemy(new Skeleton(scene), 230, 300)
    primary.health = 10000
    primary.armor = 0
    for (const unit of [primary, victim]) Object.assign(unit.body!, { x: unit.x, y: unit.y })
    hero.target = primary
    hero.emit("cast")
    hero.once("afterAttack", () => hero.emit("cast"))
    const hp = victim.health
    hero["hitBearCleave"]({ minX: -100, minY: -100, maxX: 500, maxY: 500 })
    expect(hp - victim.health).toBeCloseTo(hero.attackDamage)
    expect(10000 - primary.health).toBeCloseTo(hero.attackDamage + hero.abilityPower * 2)
    expect(bonus()).toBeCloseTo(hero.abilityPower * 2)
    expect(hero.pendingAttackBonuses.size).toBe(1)
})

it("reserves the cast triggered by the current hit and uses impact AP, armor and shield", () => {
    const { hero, victim, bonus } = setup("maximus")
    hero.mana = hero.maxMana - hero.manaPerAttack
    hero.landAttack()
    expect(hero.pendingAttackBonuses.size).toBe(1)
    expect(bonus()).toBe(0)
    hero.attributes.power.reset(123)
    victim.armor = 20
    victim.shield = 5
    const hp = victim.health
    hero.landAttack()
    const dark = mitigatedDamage(hero.abilityPower * 2, "dark", victim.armor)
    expect(bonus()).toBeCloseTo(dark)
    const physical = mitigatedDamage(hero.attackDamage, "normal", victim.armor)
    const legionDamage = mitigatedDamage(thrust(hero.attackDamage), "normal", victim.armor)
    expect(hp - victim.health).toBeCloseTo(dark + physical + legionDamage - 5)
})

it("does not arm on abort or hit the corpse after lethal bonus damage", () => {
    const { hero, victim, bonus, addEnemy, scene } = setup("maximus")
    addEnemy(new Skeleton(scene))
    vi.spyOn(hero, "castAbility").mockReturnValueOnce(false)
    hero.startCastingAbility()
    expect(hero.pendingAttackBonuses.size).toBe(0)
    hero.startCastingAbility()
    hero.startCastingAbility()
    victim.health = 1
    const hit = vi.spyOn(victim, "takeDamage")
    hero.landAttack()
    expect(victim.active).toBe(false)
    expect(hit).toHaveBeenCalledOnce()
    expect(bonus()).toBeCloseTo(hero.abilityPower * 2)
})

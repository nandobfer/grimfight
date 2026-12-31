import { expect, it, vi } from "vitest"
import { setup } from "../support/bolor"
import { harvest } from "../../src/game/creature/classes/BolorSpores"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
it("acerta em uma célula, sem projétil, e consome inclusive o ataque que completa a mana", () => {
    const { a, z, overlaps, playAnimation, spores, emit } = setup()
    const hp = z.health
    a.health /= 2
    a.gainMana(a.maxMana)
    expect(a.mana).toBe(a.maxMana)
    expect(a.attackRange).toBe(1)
    a.startAttack()
    playAnimation(a)
    expect(z.health).toBeLessThan(hp)
    expect(overlaps).toHaveLength(0)
    expect(a.mana).toBe(0)
    expect(spores()).toEqual([])
    expect(emit.mock.calls.map((c) => c[0]).filter((k) => k.startsWith("spore"))).toEqual(["sporePlant", "sporeHarvest", "sporeHeal"])
})
it("isola donos, bloqueio e crítico; cura uma vez sem reinfectar ou exigir alvo", () => {
    const { a, b, z, s, spores } = setup()
    a.critChance = 100
    z.shield = 999
    a.landAttack()
    b.landAttack()
    z.landAttack()
    s.landAttack()
    a.takeDamage(1, z, "poison")
    expect(spores()).toEqual([
        { target: "z", count: 2 },
        { target: "s", count: 1 },
    ])
    a.target = undefined
    z.shield = 0
    a.health = a.maxHealth / 2
    const hp = a.health,
        first = z.health,
        second = s.health
    const heal = vi.spyOn(a, "heal")
    expect(a.castAbility()).toBe(true)
    expect(heal).toHaveBeenCalledOnce()
    expect(a.health - hp).toBeCloseTo(harvest(a.attackDamage, a.maxHealth, 3).heal)
    expect(z.health).toBeLessThan(first)
    expect(s.health).toBeLessThan(second)
    expect(spores()).toEqual([])
    expect(spores(b)).toEqual([{ target: "z", count: 1 }])
    expect(a.castAbility()).toBe(false)
})
it("o contato que completa a mana participa da colheita mesmo com a armadura bloqueando o básico", () => {
    const { a, z, spores } = setup()
    a.health /= 2
    a.gainMana(a.maxMana - a.manaPerAttack)
    z.armor = 100
    const hp = a.health,
        enemy = z.health
    a.landAttack()
    expect(a.health - hp).toBeCloseTo(harvest(a.attackDamage, a.maxHealth, 1).heal)
    expect(z.health).toBe(enemy)
    expect(spores()).toEqual([])
    expect(a.mana).toBe(0)
})
it("mantém colônias após golpe letal no dono e descarta os vínculos ao terminar", () => {
    const { a, z, spores, scene } = setup()
    a.health = 1
    z.landAttack()
    expect(a.health).toBeLessThanOrEqual(0)
    expect(spores()).toEqual([{ target: "z", count: 1 }])
    scene.events.emit("gamestate", "idle")
    expect(spores()).toEqual([])
})
it("recebe esporo só na colisão da flecha, com o atirador distante", () => {
    const { a, scene, addEnemy, resolveProjectiles, ids, spores } = setup()
    const archer = addEnemy(MonsterRegistry.create("skeleton_archer", scene), 240, 0)
    ids.set(archer, "archer")
    archer.target = a
    const hp = a.health
    archer.landAttack()
    expect(spores()).toEqual([])
    resolveProjectiles()
    expect(a.health).toBeLessThan(hp)
    expect(spores()).toEqual([{ target: "archer", count: 1 }])
})
it("Deatheater recupera os esporos da morte e converte os dois bônus antes da colheita", async () => {
    const { DeathEaterTrait } = await import("../../src/game/systems/Traits/DeathEaterTrait")
    const runtime = globalThis.Phaser
    const { FakeClock } = await import("../support/fakePhaser")
    Object.assign(globalThis, { Phaser: runtime })
    const { a, z, scene, spores } = setup()
    const time = new FakeClock()
    Object.assign(scene, { time })
    const trait = new DeathEaterTrait([a.name])
    trait.activeStage = Math.min(...trait.stages.keys())
    trait.applyModifier(a)
    const scheduled = vi.spyOn(scene, "scheduleRoundCall")
    const ad = a.attackDamage
    a.health = 1
    z.landAttack()
    expect(a.active).toBe(false)
    time.advance(scheduled.mock.calls[0][0])
    expect(a.active).toBe(true)
    expect(a.attackDamage - ad).toBeCloseTo((a.baseAttackDamage + a.baseAbilityPower) * trait.stages.get(trait.activeStage)!.statsMultiplier)
    const before = z.health
    a.gainMana(a.maxMana)
    expect(z.health).toBeLessThan(before)
    expect(spores()).toEqual([])
})
it("Poisoner dispara um único dano extra sem nova infecção", async () => {
    const { PoisonerTrait } = await import("../../src/game/systems/Traits/PoisonerTrait")
    const { a, z, spores } = setup()
    const trait = new PoisonerTrait([a.name])
    trait.activeStage = Math.min(...trait.stages.keys())
    trait.applyModifier(a)
    a.landAttack()
    const hits = vi.spyOn(z, "takeDamage")
    const hp = z.health
    a.gainMana(a.maxMana)
    expect(hits.mock.calls.map((c) => c[2])).toEqual(["poison", "true"])
    expect(hp - z.health).toBeGreaterThan(0)
    expect(spores()).toEqual([])
})

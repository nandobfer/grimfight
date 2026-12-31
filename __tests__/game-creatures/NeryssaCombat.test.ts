import { setup } from "../support/neryssaArena"
import { afterEach, expect, it, vi } from "vitest"
import { characterPortraitPath } from "../../src/game/creature/visual/CreatureRigCatalog"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { TraitsRegistry } from "../../src/game/systems/Traits/TraitsRegistry"
import { Neryssa } from "../../src/game/creature/classes/Neryssa"
import { ItemRegistry } from "../../src/game/systems/Items/ItemRegistry"
import { heroFactor } from "../../src/game/systems/Adventure/Expedition/AdventureBalance"
import { lifeTideImpactCount } from "../../src/game/creature/classes/NeryssaAbility"
import { RNG } from "../../src/game/tools/RNG"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { installMemoryStorage } from "../support/creatureWorld"
import { Stun } from "../../src/game/objects/StatusEffect/Stun"

afterEach(() => {
    vi.unstubAllGlobals()
})

it("Winter usa a vítima congelada da Maré e preserva a mira do ataque básico", () => {
    const { arena, scene, unit, target, refill, tick } = setup()
    const ally = arena.addPlayer(CharacterRegistry.create("jacrost", scene, "ally"), 110, 410)
    const basic = arena.addEnemy(MonsterRegistry.create("skeleton", scene), 280, 160)
    unit.target = basic
    const winter = TraitsRegistry.create("Winter")
    winter.startApplying([unit, ally])
    winter.tryApply(unit)
    const bonus = winter.stages.get(winter.activeStage)!.critChanceBonus
    vi.spyOn(RNG, "chance").mockReturnValue(unit.critChance + bonus / 2)
    scene.state = "fighting"
    const stun = new Stun(target, ally, 1000)
    stun.start()
    expect(target.frozen).toBe(true)
    expect(unit.tryCrit(0, target)).toBe(false)
    stun.expire()
    target.health /= 2
    target.frozen = true
    const before = target.health
    refill()
    tick()
    expect(before - target.health).toBeGreaterThan(unit.abilityPower * unit.maxDamageMultiplier)
    expect(unit.target).toBe(basic)
    expect(basic.health).toBe(basic.maxHealth)
})
it("AP do nível, equipamento e ficha concordam; os saltos ficam fixos", () => {
    vi.stubGlobal("localStorage", undefined)
    installMemoryStorage()
    const { scene, unit, refill, tick } = setup()
    for (const level of [1, 2, 4]) {
        const sheet = CharacterRegistry.definition("neryssa").sheet(level)
        expect(Neryssa.describeAbility(sheet)).toContain("3 impacts")
        unit.setAdventureLevel(level, heroFactor(level))
        unit.refreshStats()
        expect(Neryssa.describeAbility(unit.abilitySheet())).toContain("3 impacts")
    }
    unit.equipItem(ItemRegistry.create("rabadon", scene))
    unit.equipItem(ItemRegistry.create("archangelstaff", scene))
    const n = lifeTideImpactCount(unit.abilityPower, unit.baseAbilityPower)
    expect(n).toBeGreaterThan(3)
    expect(Neryssa.describeAbility(unit.abilitySheet())).toContain(`${n} impacts`)
    refill()
    unit.addStatValue("abilityPower", unit.baseAbilityPower)
    expect([...unit.currents][0].state.total).toBe(n)
    for (let i = 0; i < n; i++) tick()
    expect(unit.currents.size).toBe(0)
    expect(unit.shield).toBeGreaterThan(0)
})
it("a esfera do ataque básico acerta o alvo e gera mana", () => {
    const { unit, arena, target } = setup()
    const before = unit.mana
    unit.landAttack()
    arena.resolveProjectiles()
    expect(target.health).toBeLessThan(target.maxHealth)
    expect(unit.mana).toBeGreaterThan(before)
})
it("regenera mana e resolve inimigo, própria Neryssa e o mesmo inimigo", () => {
    const { unit, target, refill, tick, events } = setup()
    expect(characterPortraitPath("neryssa")).toBe("portraits/neryssa-rig.webp")
    expect(
        TraitsRegistry.entries()
            .filter((t) => t.entry.comp.includes(unit.name))
            .map((t) => t.name)
            .sort(),
    ).toEqual(["Druid", "Sorcerer", "Winter"])
    const before = target.health
    refill()
    expect(unit.mana).toBe(0)
    expect(unit.casting).toBe(false)
    tick(0)
    expect(target.health).toBe(before)
    tick()
    const first = target.health
    expect(first).toBeLessThan(before)
    expect([target.x, target.y]).not.toEqual([320, 160])
    tick()
    expect(unit.shield).toBeGreaterThan(0)
    tick()
    expect(target.health).toBeLessThan(first)
    expect(unit.currents.size).toBe(0)
    events.emit("shutdown")
    expect(events.listenerCount("postupdate")).toBe(0)
})
it("Sorcerer cria um eco independente e os dois escudos acumulam", () => {
    const { arena, scene, unit, target, refill, tick } = setup()
    const trait = TraitsRegistry.create("Sorcerer")
    trait.activeStage = Math.min(...trait.stages.keys())
    trait.tryApply(unit)
    const schedule = vi.spyOn(scene, "scheduleRoundCall")
    refill()
    tick(10)
    arena.frame(schedule.mock.calls[0][0])
    expect(unit.currents.size).toBe(2)
    expect([...unit.currents].map((c) => c.state.multiplier)).toEqual([1, trait.stages.get(trait.activeStage)!.apMultiplier])
    unit.frozen = true
    tick()
    tick()
    tick()
    expect(unit.currents.size).toBe(0)
    expect(target.health).toBeLessThan(target.maxHealth)
    expect(unit.shield).toBeGreaterThan(unit.abilityPower * 0.8 * unit.maxDamageMultiplier)
})
it("Winter recebe o impacto de gelo e o congelamento impede o empurrão", () => {
    const { arena, scene, unit, target, refill, tick } = setup()
    const ally = arena.addPlayer(CharacterRegistry.create("jacrost", scene, "ally"), 110, 410)
    const trait = TraitsRegistry.create("Winter")
    trait.startApplying([unit, ally])
    trait.tryApply(unit)
    vi.spyOn(RNG, "chance").mockReturnValue(1)
    refill()
    tick()
    expect(target.health).toBeLessThan(target.maxHealth)
    expect(target.frozen).toBe(true)
    expect(target.y).toBe(160)
})

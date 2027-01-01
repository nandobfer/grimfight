import { setup } from "../support/neryssaArena"
import { expect, it } from "vitest"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
it("atravessa outra criatura, respeita imunidade de movimento e encerra sem novo alvo", () => {
    const { unit, arena, target, scene, tick, refill } = setup()
    const middle = arena.addEnemy(MonsterRegistry.create("skeleton", scene), 328, 56)
    target.health /= 2
    target.rooted = true
    refill()
    tick()
    expect(target.health).toBeLessThan(target.maxHealth / 2)
    expect(target.y).toBe(160)
    expect(middle.health).toBe(middle.maxHealth)
    target.active = middle.active = false
    tick()
    expect(unit.currents.size).toBe(0)
})

it("mantém mana se não há alvo e troca o morto sem consumir impacto", () => {
    const { arena, scene, unit, target, refill, tick } = setup()
    target.active = false
    refill()
    expect(unit.mana).toBe(unit.maxMana)
    target.active = true
    refill()
    tick(10)
    const other = arena.addEnemy(MonsterRegistry.create("skeleton", scene), 350, 210)
    target.takeDamage(target.health * 10, unit, "cold")
    tick()
    expect(other.health).toBeLessThan(other.maxHealth)
    expect([...unit.currents][0].state.done).toBe(1)
    tick()
    expect(unit.shield).toBeGreaterThan(0)
})
it("continua após a morte e não permite novo lançamento do cadáver", () => {
    const { unit, scene, target, arena, events, tick, refill } = setup()
    const ally = arena.addPlayer(CharacterRegistry.create("jacrost", scene, "ally"), 110, 410)
    refill()
    tick(2)
    unit.takeDamage(unit.maxHealth * 10, target, "cold")
    expect(unit.active).toBe(false)
    const listeners = events.listenerCount("postupdate")
    expect(unit.castAbility()).toBe(false)
    expect(events.listenerCount("postupdate")).toBe(listeners)
    tick()
    tick()
    expect(ally.shield).toBeGreaterThan(0)
    const health = target.health
    scene.state = "idle"
    events.emit("gamestate", "idle")
    tick()
    expect(target.health).toBe(health)
    expect(unit.currents.size).toBe(0)
})

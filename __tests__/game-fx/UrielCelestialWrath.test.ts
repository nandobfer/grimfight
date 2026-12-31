import { solarArena } from "../support/solarArena"
import { it, expect, vi } from "vitest"
import { slamMs, sealPeriod, sealTicks } from "../../src/game/creature/classes/UrielRules"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"

it("keeps the seal on the original tile even after death; last tick precedes expiry", () => {
    const { hero, fill, tick, damage, victim, addPlayer, scene } = solarArena()
    addPlayer(CharacterRegistry.create("melo", scene, "survivor"))
    fill()
    tick(slamMs - 1)
    expect(damage).not.toHaveBeenCalled()
    tick(1)
    expect(damage.mock.calls[0][2]).toBe("holy")
    hero.teleportTo(500, 500)
    victim.x = 800
    tick(sealPeriod)
    victim.x = 240
    hero.takeDamage(100000, victim, "true")
    expect(hero.active).toBe(false)
    tick(sealPeriod * (sealTicks - 1) - 1)
    expect(hero.solar.seals.length).toBe(1)
    tick(1)
    expect(hero.solar.seals.length).toBe(0)
    tick(sealPeriod)
    expect(damage.mock.calls.filter((c) => c[5] === "Solo Consagrado")).toHaveLength(sealTicks - 1)
})
it("rejects a lethal contact and cancels an interrupted preparation", () => {
    const { hero, fill, tick, damage, victim, events, addPlayer, scene } = solarArena()
    addPlayer(CharacterRegistry.create("melo", scene, "survivor"))
    fill()
    hero.emit("frozen")
    tick(slamMs)
    expect(damage).not.toHaveBeenCalled()
    hero.regenMana(((hero.maxMana - hero.manaOnHit) * 1000) / hero.manaPerSecond)
    const play = vi.spyOn(hero, "play")
    const cast = vi.spyOn(hero, "castAbility")
    victim.onAttackLand("normal", hero, 100000)
    expect(hero.active).toBe(false)
    expect(hero.mana).toBe(hero.maxMana)
    expect(cast).not.toHaveBeenCalled()
    const before = events.listenerCount("update")
    play.mockClear()
    expect(hero.castAbility()).toBe(false)
    expect(hero.mana).toBe(hero.maxMana)
    expect(hero.solar.cast).toBeUndefined()
    expect(play).not.toHaveBeenCalled()
    expect(events.listenerCount("update")).toBe(before)
})

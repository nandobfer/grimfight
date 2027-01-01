import { solarArena } from "../support/solarArena"
import { expect, it, vi } from "vitest"
import { TraitsRegistry } from "../../src/game/systems/Traits/TraitsRegistry"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
it("heals and ignites on the cast alone", () => {
    const { scene, hero, victim, addPlayer, fill, tick } = solarArena()
    const ally = addPlayer(CharacterRegistry.create("melo", scene, "melo"))
    const fire = addPlayer(CharacterRegistry.create("yue", scene, "fire"))
    ally.health = 1
    for (const name of ["Holy", "Incendiary"]) {
        const t = TraitsRegistry.create(name)
        t.startApplying([hero, ally, fire])
        t.tryApply(hero)
    }
    const heal = vi.spyOn(ally, "heal")
    fill()
    expect(ally.health).toBeGreaterThan(1)
    expect([...victim.statusEffects].some((s) => s.abilityName === "Incendiary")).toBe(true)
    tick(6000)
    expect(heal).toHaveBeenCalledOnce()
})

import { solarArena } from "../support/solarArena"
import { expect, it } from "vitest"
import { heatPeriod } from "../../src/game/creature/classes/UrielRules"
import { Titanresolve } from "../../src/game/systems/Items/completed/Titanresolve"

it("uses the axes of rectangular cells and rechecks occupants per pulse", () => {
    const { hero, victim, tick, enemy, clock } = solarArena()
    const edge = enemy(120, 180),
        out = enemy(120, 180.01)
    const hp = edge.health
    tick(heatPeriod - 1)
    expect(edge.health).toBe(hp)
    tick(1)
    expect(edge.health).toBeLessThan(hp)
    expect(out.health).toBe(hp)
    hero.x = victim.x
    clock.setSpeed(2)
    tick(heatPeriod / 2)
    expect(victim.health).toBeLessThan(hp)
})
it("grows through Titan's Resolve, then shrinks on cleanup", () => {
    const { hero, scene } = solarArena()
    const item = new Titanresolve(scene)
    item.applyModifier(hero)
    expect(hero.radius).toBe(1.5)
    for (let i = 0; i < 100 && hero.radius === 1.5; i++) hero.emit("damage-taken", 1)
    expect(hero.radius).toBe(2.25)
    item.removeFrom(hero)
    expect(hero.radius).toBe(1.5)
})

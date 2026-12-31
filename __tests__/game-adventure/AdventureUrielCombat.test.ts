import { solarArena } from "../support/solarArena"
import { expect, it } from "vitest"
import { tile } from "../../src/game/systems/Adventure/Dungeon/DungeonGenerator"
import { slamMs } from "../../src/game/creature/classes/UrielRules"
import { Titanresolve } from "../../src/game/systems/Items/completed/Titanresolve"

it("checks sight from the captured center, including a minion outside melee", () => {
    const { hero, victim, scene, tick, fill, damage } = solarArena()
    let clear = false
    Object.assign(hero, {
        control: { canCast: () => hero.canStartAbility(), clearLine: () => clear },
        adventureCombat: { fighting: true, contact() {} },
    })
    const item = new Titanresolve(scene)
    item.expedition = { spent: false, hits: 0, preview: false, elapsed: 0 }
    item.applyModifier(hero)
    for (let i = 0; i < 100 && hero.radius === 1.5; i++) hero.emit("damage-taken", 1)
    expect(hero.radius).toBe(2.25)
    scene.enemyTeam.remove(victim)
    scene.enemyTeam.minions.add(victim)
    victim.x = hero.x + 4 * tile
    fill()
    expect(hero.mana).toBe(hero.maxMana)
    clear = true
    hero.regenMana(1)
    expect(hero.solar.cast?.radius).toBe(4.5)
    item.removeFrom(hero)
    expect(hero.radius).toBe(1.5)
    tick(slamMs)
    expect(damage.mock.calls.map((c) => c[2])).toEqual(["holy"])
    clear = false
    tick(1000)
    expect(damage).toHaveBeenCalledOnce()
})

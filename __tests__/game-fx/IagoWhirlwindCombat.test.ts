import { iagoArena } from "../support/iagoArena"
import { expect, it, vi } from "vitest"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { IAGO_WHIRLWIND_DIE_FACES as faces, iagoWhirlwindDamage } from "../../src/game/creature/classes/IagoDice"

it.each([3,5,6])("rolls Destiny only after a surviving basic attack and keeps the best of %i dice", n => {
    const { hero, target, sprites, roll } = iagoArena()
    hero.destinyRolls = n
    const dice = [...Array(n-1).fill(1),faces-1,1,faces,...Array(n-2).fill(2)]
    roll.mockImplementation((min, max) => (min === 1 && max === faces ? dice.shift()! : min))
    hero.landAttack()
    expect(sprites).toHaveLength(0)
    hero.landAttack()
    expect(sprites).toHaveLength(1)
    target.health = 1
    hero.landAttack()
    expect(target.active).toBe(false)
    expect(roll.mock.calls.filter(([min, max]) => min === 1 && max === faces)).toHaveLength(2 * hero.destinyRolls)
})

it("samples at launch and each step, including the exact edge, once per victim per storm", () => {
    const { hero, target, enemy, tick, enemyTeam, scene, overlaps } = iagoArena()
    const origin = enemy(0),
        edge = enemy(42, 26),
        outside = enemy(42, 26.001),
        hidden = enemy(42),
        dead = enemy(42)
    const minion = enemy(84)
    enemyTeam.remove(minion)
    enemyTeam.minions.add(minion)
    hidden.canBeTargeted = false
    dead.setActive(false)
    const feedback = vi.spyOn(scene, "onHitFx")
    const victims = [origin, edge, outside, hidden, dead, minion, target]
    const hits = victims.map((u) => vi.spyOn(u, "takeDamage"))
    const damage = vi.spyOn(hero, "calculateDamage")
    hero.landAttack()
    expect(origin.health).toBeLessThan(origin.maxHealth)
    expect(damage).toHaveBeenLastCalledWith(iagoWhirlwindDamage(hero.attackDamage, hero.abilityPower))
    expect(hits[0]).toHaveBeenCalledWith(expect.any(Number), hero, "normal", expect.any(Boolean), true, hero.abilityName)
    hero.landAttack()
    tick(100)
    tick(0)
    edge.y = 80
    tick(0)
    edge.y = 26
    tick(0)
    tick(100)
    expect(hits.map((h) => h.mock.calls.filter((c) => c[5] === hero.abilityName).length)).toEqual([2, 2, 0, 0, 0, 2, 2])
    expect(feedback).toHaveBeenCalledTimes(10)
    expect(overlaps).toHaveLength(0)
})

it.each([0, Math.PI, Math.PI / 2, -Math.PI / 4, Math.PI / 4])("locks direction %s across death and speed changes", (angle) => {
    const { hero, target, enemy, tick, clock, sprites, roll, addPlayer, scene } = iagoArena()
    const dx = Math.cos(angle),
        dy = Math.sin(angle)
    target.setPosition(dx * 56, dy * 56)
    const victim = enemy(dx * 126, dy * 126)
    addPlayer(CharacterRegistry.create("iago", scene, "ally"))
    const rng = vi.spyOn(Phaser.Math.RND, "pick")
    hero.landAttack()
    const calls = roll.mock.calls.length
    target.setPosition(500, 500)
    tick(100)
    expect(roll).toHaveBeenCalledTimes(calls)
    expect(rng).not.toHaveBeenCalled()
    target.die()
    hero.die()
    clock.setSpeed(2)
    tick(100)
    expect(victim.health).toBeLessThan(victim.maxHealth)
    expect(sprites[0].x).toBeCloseTo(dx * 126)
    expect(sprites[0].y).toBeCloseTo(dy * 126)
    expect(sprites[0].depth).toBe(Math.floor(sprites[0].y / 40) + 2)
})

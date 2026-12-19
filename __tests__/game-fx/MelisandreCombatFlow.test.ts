import { natureArena } from "../support/natureArena"
import { afterEach, expect, it, vi } from "vitest"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { FireEmpowerment } from "../../src/game/objects/StatusEffect/FireEmpowerment"
import type { Creature } from "../../src/game/creature/Creature"

const runtime = Phaser
afterEach(() => {
    vi.stubGlobal("Phaser", runtime)
})

function setup() {
    const arena = natureArena()
    const { scene, hero, addPlayer } = arena
    const caster = addPlayer(CharacterRegistry.create("melisandre", scene, "caster"))
    const shuffle = vi.fn((list: Creature[]) => list.reverse())
    vi.stubGlobal("Phaser", Object.assign(Object.create(Phaser), { Utils: { Array: { Shuffle: shuffle }, String: Phaser.Utils.String } }))
    const add = vi.fn()
    Object.assign(scene, { perRoundFx: { add, clear: vi.fn() } })
    return { ...arena, hero, caster, shuffle, add }
}

it("prioritizes active health fractions including summons, breaking ties by shuffled order", () => {
    const { scene, caster, hero, addPlayer, shuffle, add } = setup()
    const others = ["a", "b", "dead"].map((id) => addPlayer(CharacterRegistry.create("melo", scene, id)))
    const summon = CharacterRegistry.create("melo", scene, "summon")
    scene.playerTeam.minions.add(summon)
    const candidates = [caster, hero, ...others, summon]
    candidates.forEach((unit, i) =>
        Object.assign(unit, { maxHealth: i === 0 ? 1000 : 100, health: [200, 50, 50, 50, 1, 10][i], active: i !== 4 }),
    )
    caster.castAbility()
    expect(shuffle).toHaveBeenCalledOnce()
    expect(candidates.map((u) => u.statusEffects.size)).toEqual([1, 0, 0, 1, 0, 1])
    expect(add).toHaveBeenCalledTimes(3)
    scene.disposeRoundResources()
    expect(candidates.every((u) => !u.statusEffects.size)).toBe(true)
})

it("renews in place and deals a single credited fire hit until expiration", () => {
    const { hero, victim, caster, add } = setup()
    const base = hero.attackSpeed,
        listeners = hero.listenerCount("afterAttack")
    caster.castAbility()
    const [effect] = hero.statusEffects
    const speed = hero.attackSpeed
    expect(speed).toBeGreaterThan(base)
    effect.update(effect.duration / 2)
    for (let i = 0; i < 5; i++) caster.castAbility()
    expect(add).toHaveBeenCalledTimes(2)
    expect(hero.attackSpeed).toBe(speed)
    expect(hero.listenerCount("afterAttack")).toBe(listeners + 1)
    expect(effect.totalTimePassed).toBe(0)
    const damage = vi.spyOn(victim, "takeDamage"),
        roll = vi.spyOn(caster, "calculateDamage")
    const hp = victim.health
    hero.onHit(victim)
    expect(roll).toHaveBeenCalledOnce()
    const { value, crit } = roll.mock.results[0].value
    expect(damage).toHaveBeenCalledWith(value, hero, "fire", crit, false, caster.abilityName)
    expect(victim.health).toBeLessThan(hp)
    victim.active = false
    hero.onHit(victim)
    victim.active = true
    caster.active = false
    hero.onHit(victim)
    expect(hero.attackSpeed).toBe(speed)
    caster.active = true
    effect.update(effect.duration)
    effect.expire()
    hero.onHit(victim)
    expect(damage).toHaveBeenCalledOnce()
    expect(hero.attackSpeed).toBeCloseTo(base)
    expect(hero.listenerCount("afterAttack")).toBe(listeners)
})

it("keeps sources independent and releases both on target removal", () => {
    const { hero, caster, scene, add, victim } = setup()
    const speed = hero.attackSpeed,
        n = hero.listenerCount("afterAttack")
    // Node's EventEmitter ignores Phaser's third argument (listener context).
    const once = hero.once.bind(hero)
    vi.spyOn(hero, "once").mockImplementation((event, fn, context) => once(event, context ? fn.bind(context) : fn))
    for (const user of [caster, hero]) FireEmpowerment.apply(hero, user, 500, 0.1, 0.2)
    expect(add).toHaveBeenCalledTimes(2)
    expect(hero.listenerCount("afterAttack")).toBe(n + 2)
    const damage = vi.spyOn(victim, "takeDamage")
    hero.onHit(victim)
    expect(damage).toHaveBeenCalledTimes(2)
    scene.playerTeam.remove(hero, true, true)
    expect(scene.playerTeam.contains(hero)).toBe(false)
    expect(hero.active).toBe(false)
    expect(hero.listenerCount("afterAttack")).toBe(0)
    expect(hero.statusEffects.size).toBe(0)
    expect(hero.attackSpeed).toBeCloseTo(speed)
    expect(add.mock.calls.every(([sprite]) => !sprite.active)).toBe(true)
})

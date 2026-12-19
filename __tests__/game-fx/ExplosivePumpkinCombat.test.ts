import "../support/skeletonRuntime"
import { afterEach, expect, it, vi } from "vitest"
import { createCombatArena } from "../support/combatArena"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { ExplosivePumpkinFx } from "../../src/game/fx/ExplosivePumpkinFx"
import { EventBus } from "../../src/game/tools/EventBus"

afterEach(() => {
    EventBus.emit("gamestate", "idle")
    vi.restoreAllMocks()
})

function setup() {
    const arena = createCombatArena()
    const { scene, addEnemy, addPlayer } = arena
    const group = new Phaser.GameObjects.Group(scene)
    Object.assign(scene, { perRoundFx: group, combatClock: undefined })
    const caster = addEnemy(MonsterRegistry.create("skeleton_pyromancer", scene), 5, 5)
    const player = (id: string, x: number) => addPlayer(CharacterRegistry.create("helyna", scene, id), x, 0)
    const target = player("original", 10)
    caster.target = target
    const plant = vi.spyOn(target, "randomPointAround").mockReturnValue({ x: 0, y: 0 } as Phaser.Math.Vector2)
    const pumpkins = () => group.getChildren().filter((o): o is ExplosivePumpkinFx => o instanceof ExplosivePumpkinFx)
    return { ...arena, player, caster, target, plant, pumpkins, group }
}

it("requires a live caster and a target", () => {
    const { caster, target, plant, pumpkins } = setup()
    caster.target = undefined
    caster.castAbility()
    caster.target = target
    caster.active = false
    caster.castAbility()
    expect(plant).not.toHaveBeenCalled()
    expect(pumpkins()).toHaveLength(0)
})

it("samples live enemies including summons at detonation, in order, regardless of sprite width or caster death", () => {
    const { scene, player, caster, target, plant, pumpkins, playerTeam, flushTimers } = setup()
    const edge = player("edge", 204.8),
        outside = player("outside", 204.801),
        moving = player("enter", 400),
        leaving = player("leave", 20)
    const summon = MonsterRegistry.create("skeleton", scene)
    playerTeam.minions.add(summon)
    summon.refreshStats()
    Object.assign(summon, { x: 0, y: 10 })
    const impact = vi.spyOn(scene, "onHitFx")
    const victims = [target, edge, outside, moving, leaving, summon, caster]
    for (const u of victims) {
        u.update = () => {}
        vi.spyOn(u, "takeDamage")
    }
    const health = () => victims.map(u => u.health)
    const before = health()
    const roll = vi.spyOn(caster, "calculateDamage").mockImplementation((value) => ({ value, crit: true }))
    caster.castAbility()
    const [fx] = pumpkins()
    Object.defineProperty(fx, "displayWidth", { value: 9 })
    fx.visible = false
    fx.preUpdate(0, 1000)
    caster.active = target.active = false
    moving.x = 34
    leaving.x = 500
    fx.preUpdate(0, 540)
    expect(health()).toEqual(before)
    expect(impact).not.toHaveBeenCalled()
    flushTimers()
    expect([fx.x, fx.y]).toEqual([0, 0])
    expect(plant).toHaveBeenCalledOnce()
    const affected = [edge, moving, summon]
    expect(roll).toHaveBeenCalledTimes(affected.length)
    expect(impact).toHaveBeenCalledTimes(affected.length)
    for (const [i, u] of affected.entries()) {
        expect(u.health).toBeLessThan(before[victims.indexOf(u)])
        expect(u.takeDamage).toHaveBeenCalledOnce()
        expect(u.takeDamage).toHaveBeenCalledWith(caster.abilityPower * 2, caster, "fire", true, true, caster.abilityName)
        expect(impact).toHaveBeenNthCalledWith(i + 1, "fire", u.x, u.y, u)
    }
    for (const u of [target, outside, leaving, caster]) {
        expect(u.takeDamage).not.toHaveBeenCalled()
        expect(u.health).toBe(before[victims.indexOf(u)])
    }
    const after = health()
    flushTimers()
    expect(health()).toEqual(after)
})

it("does not damage or show impact when catch-up finishes the old clip before dispatch", () => {
    const { caster, target, pumpkins, flushTimers, scene } = setup()
    caster.update = target.update = () => {}
    const impact = vi.spyOn(scene, "onHitFx")
    const before = target.health
    caster.castAbility()
    const [fx] = pumpkins()
    fx.preUpdate(0, 1500)
    fx.preUpdate(0, 250)
    flushTimers()
    expect(target.health).toBe(before)
    expect(impact).not.toHaveBeenCalled()
})

it("dispatches independently and round disposal cancels even an armed timer", () => {
    const { caster, target, pumpkins, flushTimers, group, scene } = setup()
    caster.update = target.update = () => {}
    const hit = vi.spyOn(target, "takeDamage")
    const impact = vi.spyOn(scene, "onHitFx")
    target.health = target.maxHealth = 5000
    const before = target.health
    for (let i = 0; i < 3; i++) caster.castAbility()
    const [a, b, c] = pumpkins()
    a.preUpdate(0, 1600)
    flushTimers()
    const first = target.health
    expect(first).toBeLessThan(before)
    expect(hit).toHaveBeenCalledOnce()
    b.preUpdate(0, 1600)
    flushTimers()
    const second = target.health
    expect(second).toBeLessThan(first)
    expect(hit).toHaveBeenCalledTimes(2)
    c.preUpdate(0, 1600)
    // The stub's clear() only drops references; remove(..., true, true) calls destroy.
    for (const fx of group.getChildren()) group.remove(fx, true, true)
    flushTimers()
    expect(hit).toHaveBeenCalledTimes(2)
    expect(target.health).toBe(second)
    expect(impact).toHaveBeenCalledTimes(2)
    expect(impact).toHaveBeenCalledWith("fire", target.x, target.y, target)
})

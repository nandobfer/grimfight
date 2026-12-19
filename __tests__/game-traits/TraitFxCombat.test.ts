import { natureArena } from "../support/natureArena"
import { EventEmitter } from "node:events"
import { expect, it, vi } from "vitest"
import { FeralTrait, FERAL_THREATENED_SCALE_MULTIPLIER as factor } from "../../src/game/systems/Traits/FeralTrait"
import { FERAL_THREATENED_HEALTH_RATIO as limit } from "../../src/game/systems/Traits/formulas/FeralTraitFormulas"
import { DeathEaterTrait } from "../../src/game/systems/Traits/DeathEaterTrait"
import { DeathSkullFx } from "../../src/game/fx/DeathSkullFx"
import { SoulParticles } from "../../src/game/fx/SoulParticles"
import { FeralThreatFx } from "../../src/game/fx/FeralThreatFx"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"

it("keeps the pending return independent from the skull, displacement and stat refresh", () => {
    const { hero, scene, victim, enemy, addPlayer, frame } = natureArena()
    const ally = addPlayer(CharacterRegistry.create("arthas", scene, "ally"), 500, 500)
    const attackers = [victim, enemy()]
    // Keep AI from selecting new targets while the real round timers run.
    for (const unit of [hero, ally, ...attackers]) vi.spyOn(unit, "update").mockImplementation(() => {})
    const effects: Phaser.GameObjects.Sprite[] = []
    const schedule = vi.spyOn(scene, "scheduleRoundCall")
    Object.assign(scene, { perRoundFx: { add: (fx: Phaser.GameObjects.Sprite) => effects.push(fx) } })
    const revive = vi.spyOn(hero, "revive")
    const trait = new DeathEaterTrait([hero.name])
    trait.activeStage = trait.maxStage
    trait.applyModifier(hero)
    hero.setPosition(25, 80)
    for (const attacker of attackers) attacker.target = hero
    hero.die()
    const skull = effects.find(o => o instanceof DeathSkullFx)!
    expect(skull).toMatchObject({ x: 25, y: 80 })
    skull.emit("animationstop")
    hero.setPosition(101, 102)
    trait.applyModifier(hero)
    const [delay] = schedule.mock.calls[0]
    frame(delay - 1)
    expect(hero.active).toBe(false)
    expect(revive).not.toHaveBeenCalled()
    expect(effects.some(o => o instanceof SoulParticles)).toBe(false)
    for (const attacker of attackers) expect(attacker.target).toBe(hero)
    const expectedShield = hero.maxHealth * trait.stages.get(trait.activeStage)!.hpMultiplier
    schedule.mockClear()
    frame(1)
    expect(revive).toHaveBeenCalledOnce()
    expect(hero.active).toBe(true)
    expect(hero.shield).toBeCloseTo(expectedShield)
    expect(hero.canBeTargeted).toBe(false)
    for (const attacker of attackers) {
        expect(attacker.target).toBeUndefined()
        expect(attacker.getClosestEnemy()).toBe(ally)
    }
    expect(effects.find((o) => o instanceof SoulParticles)).toMatchObject({ x: 25, y: 80 })
    const [protection] = schedule.mock.calls[0]
    expect(protection).toBeGreaterThan(0)
    frame(protection - 1)
    expect(hero.canBeTargeted).toBe(false)
    expect(victim.getClosestEnemy()).toBe(ally)
    frame(1)
    expect(hero.canBeTargeted).toBe(true)
    expect(victim.getClosestEnemy()).toBe(hero)
    hero.die()
    expect(effects.filter((o) => o instanceof DeathSkullFx)).toHaveLength(1)
    trait.removeFrom(hero)
})

it("keeps one scale contribution across repeated hits, visual interruption, heals and death", () => {
    const { hero, scene } = natureArena()
    const events = new EventEmitter()
    Object.assign(scene, { events })
    const marker = vi.spyOn(FeralThreatFx, "play")
    const trait = new FeralTrait([hero.name])
    trait.activeStage = trait.maxStage
    trait.applyModifier(hero)
    const initial = hero.scaleX
    expect(marker).not.toHaveBeenCalled()
    for (let cycle = 0; cycle < 3; cycle++) {
        hero.health = hero.maxHealth * (cycle ? limit / 2 : limit)
        hero.emit("damage-taken", 0)
        expect(hero.scaleX).toBeCloseTo(initial * factor)
        marker.mock.results[cycle].value.destroy()
        hero.health = 1
        hero.emit("damage-taken", 0)
        expect(marker).toHaveBeenCalledTimes(cycle + 1)
        expect(hero.scaleX).toBeCloseTo(initial * factor)
        if (cycle === 2) {
            hero.setActive(false)
            hero.emit("died", hero)
        } else {
            hero.health = hero.maxHealth
            hero.emit("healed", 0)
        }
        expect(hero.scaleX).toBeCloseTo(initial)
        expect(events.listenerCount("postupdate")).toBe(0)
    }
    trait.removeFrom(hero)
})

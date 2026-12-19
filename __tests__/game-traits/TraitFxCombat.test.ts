import { natureArena } from "../support/natureArena"
import { EventEmitter } from "node:events"
import { expect, it, vi } from "vitest"
import { FeralTrait, FERAL_THREATENED_SCALE_MULTIPLIER as factor } from "../../src/game/systems/Traits/FeralTrait"
import { FERAL_THREATENED_HEALTH_RATIO as limit } from "../../src/game/systems/Traits/formulas/FeralTraitFormulas"
import { DeathEaterTrait } from "../../src/game/systems/Traits/DeathEaterTrait"
import { DeathSkullFx } from "../../src/game/fx/DeathSkullFx"
import { SoulParticles } from "../../src/game/fx/SoulParticles"
import { FeralThreatFx } from "../../src/game/fx/FeralThreatFx"

it("keeps the pending return independent from the skull, displacement and stat refresh", () => {
    const { hero, scene } = natureArena()
    const effects: Phaser.GameObjects.Sprite[] = []
    const schedule = vi.fn((_delay: number, _fn: () => void) => ({ remove: vi.fn() }))
    Object.assign(scene, { scheduleRoundCall: schedule, perRoundFx: { add: (fx: Phaser.GameObjects.Sprite) => effects.push(fx) } })
    const revive = vi.spyOn(hero, "revive")
    const drop = vi.spyOn(hero, "removeFromEnemyTarget")
    const trait = new DeathEaterTrait([hero.name])
    trait.activeStage = trait.maxStage
    trait.applyModifier(hero)
    hero.setPosition(25, 80)
    hero.emit("died", hero)
    expect(effects[0]).toBeInstanceOf(DeathSkullFx)
    expect(effects[0]).toMatchObject({ x: 25, y: 80 })
    effects[0].emit("animationstop")
    hero.setPosition(101, 102)
    trait.applyModifier(hero)
    expect(revive).not.toHaveBeenCalled()
    expect(schedule.mock.results[0].value.remove).not.toHaveBeenCalled()
    schedule.mock.calls[0][1]()
    expect(revive).toHaveBeenCalledOnce()
    expect(drop).toHaveBeenCalledWith(expect.any(Number))
    expect(effects.find((o) => o instanceof SoulParticles)).toMatchObject({ x: 25, y: 80 })
    hero.emit("died", hero)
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

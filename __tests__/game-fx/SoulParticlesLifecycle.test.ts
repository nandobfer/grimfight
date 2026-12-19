import "../support/skeletonRuntime"
import "../../src/game/scenes/Game"
import { it, expect, afterEach, vi } from "vitest"
import { createCombatArena } from "../support/combatArena"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { Necromancer } from "../../src/game/creature/classes/Necromancer"
import { SoulParticles } from "../../src/game/fx/SoulParticles"
import { Dot } from "../../src/game/objects/StatusEffect/Dot"
import { EventBus } from "../../src/game/tools/EventBus"
import { ClericTrait } from "../../src/game/systems/Traits/ClericTrait"
import { DeathEaterTrait } from "../../src/game/systems/Traits/DeathEaterTrait"

afterEach(() => {
    EventBus.emit("gamestate", "idle")
    vi.restoreAllMocks()
})
function setup() {
    const arena = createCombatArena(),
        { scene } = arena
    const unit = arena.addPlayer(new Necromancer(scene, "test"), 300, 150)
    const souls: SoulParticles[] = []
    Object.assign(scene, {
        perRoundFx: {
            add: (fx: unknown) => {
                if (fx instanceof SoulParticles) souls.push(fx)
            },
        },
    })
    return { ...arena, unit, souls }
}

it.each(["animationcomplete", "animationstop", "idle"])("cleans up on %s", (event) => {
    const { scene } = setup()
    const fx = new SoulParticles(scene, 10, 20)
    if (event === "idle") EventBus.emit("gamestate", "idle")
    else fx.emit(event)
    expect(fx.lifecycle.isReleased).toBe(true)
    expect(fx.active).toBe(false)
    fx.destroy()
})

it("samples the current recipient at each tick and skips empty teams", () => {
    const { scene, unit, souls, addEnemy } = setup()
    const d = addEnemy(MonsterRegistry.create("skeleton_drainer", scene), 120, 90)
    const ally = addEnemy(MonsterRegistry.create("skeleton", scene), 360, 110)
    d.target = unit
    ally.health = 1
    d.castAbility()
    const dot = [...unit.statusEffects].find((s) => s instanceof Dot)!
    dot.tick()
    ally.health = ally.maxHealth
    d.health = 1
    dot.tick()
    vi.spyOn(d.team, "getLowestHealth").mockReturnValue(undefined)
    dot.tick()
    expect(souls.map((s) => [s.x, s.y, s.scaleX])).toEqual([
        [ally.x, ally.y, 0.5],
        [d.x, d.y, 0.5],
    ])
    dot.expire()
})

it("emits once per cleric per death and keeps the bonus after interruption", () => {
    const { unit, scene, addPlayer, souls } = setup()
    const other = addPlayer(new Necromancer(scene, "other"), 80, 90)
    const trait = new ClericTrait([unit.name])
    trait.activeStage = trait.maxStage
    for (const cleric of [unit, other, unit, other]) trait.applyModifier(cleric)
    const before = unit.maxHealth
    unit.team.emit("died", {})
    unit.team.emit("died", {})
    expect(souls.map(s => s.x)).toEqual([unit.x, other.x, unit.x, other.x])
    const boosted = unit.maxHealth
    expect(boosted).toBeGreaterThan(before)
    for (const fx of souls) fx.emit("animationstop")
    expect(unit.maxHealth).toBe(boosted)
    trait.removeFrom(unit)
    trait.removeFrom(other)
})

it("emits at the cleric for non-summoned allies only", () => {
    const { unit, souls } = setup()
    const trait = new ClericTrait([unit.name])
    trait.activeStage = trait.maxStage
    trait.applyModifier(unit)
    unit.team.emit("died", { master: unit })
    expect(souls).toHaveLength(0)
    unit.team.emit("died", {})
    expect(souls).toHaveLength(1)
    expect(souls[0]).toMatchObject({ x: unit.x, y: unit.y, scaleX: 0.75 })
    trait.removeFrom(unit)
})

it.each([true, false])("uses the original death position only on completed revival (cancel=%s)", (cancel) => {
    const { unit, souls, scene } = setup()
    const schedule = vi.fn((_delay: number, _callback: () => void) => ({ remove: vi.fn() }))
    Object.assign(scene, { scheduleRoundCall: schedule })
    const trait = new DeathEaterTrait([unit.name])
    trait.activeStage = trait.maxStage
    trait.applyModifier(unit)
    const { x, y } = unit
    unit.emit("died", unit)
    unit.setPosition(30, 60)
    expect(souls).toHaveLength(0)
    if (cancel) trait.removeFrom(unit)
    const timer = schedule.mock.results[0].value
    expect(timer.remove.mock.calls.length).toBe(cancel ? 1 : 0)
    if (!timer.remove.mock.calls.length) schedule.mock.calls[0][1]()
    expect(souls).toHaveLength(cancel ? 0 : 1)
    if (!cancel) expect(souls[0]).toMatchObject({ x, y, scaleX: 0.75 })
    trait.removeFrom(unit)
})

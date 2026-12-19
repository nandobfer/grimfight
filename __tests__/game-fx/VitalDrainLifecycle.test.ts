import "../support/skeletonRuntime"
import "../../src/game/scenes/Game"
import { EventEmitter } from "node:events"
import { it, expect, vi, afterEach } from "vitest"
import { createCombatArena } from "../support/combatArena"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { Necromancer } from "../../src/game/creature/classes/Necromancer"
import { CombatClock } from "../../src/game/systems/CombatClock"
import { GraphicsQualityController } from "../../src/game/systems/Graphics/GraphicsQualityController"
import { VitalDrainChannel } from "../../src/game/fx/VitalDrainChannel"
import { Dot } from "../../src/game/objects/StatusEffect/Dot"
import { EventBus } from "../../src/game/tools/EventBus"

afterEach(() => {
    EventBus.emit("gamestate", "idle")
    vi.restoreAllMocks()
})
function setup() {
    const arena = createCombatArena(),
        { scene } = arena
    const caster = arena.addEnemy(MonsterRegistry.create("skeleton_drainer", scene), 240, 100)
    const target = arena.addPlayer(new Necromancer(scene, "test"), 90, 180)
    caster.target = target
    const events = new EventEmitter(),
        clock = new CombatClock()
    const quality = new GraphicsQualityController({
        bus: new EventEmitter(),
        lights: { add: () => undefined, remove: vi.fn() },
        capabilities: { webgl: false },
    })
    quality.setPreset("high")
    Object.assign(scene, { events, combatClock: clock, graphicsQuality: quality })
    return { arena, caster, target, events, clock, quality }
}

it("renders immediately, reuses all pieces through preset changes and follows the original victim", () => {
    const { arena, caster, target, events, clock, quality } = setup()
    const lines = vi.fn()
    Object.assign(VitalDrainChannel.prototype, { lineTo: lines })
    const create = vi.spyOn(arena.scene.add, "sprite")
    const channel = new VitalDrainChannel(target, caster)
    Reflect.deleteProperty(VitalDrainChannel.prototype, "lineTo")
    expect(lines).toHaveBeenCalledWith(caster.x, caster.y - 18)
    expect(lines.mock.calls.length).toBeGreaterThan(16)
    const sprites = create.mock.results.map((r) => r.value as Phaser.GameObjects.Sprite)
    const [source, receiver, pulse] = sprites
    const start = pulse.x
    clock.advance(100)
    events.emit("postupdate")
    expect(pulse.x).toBeGreaterThan(start)
    caster.target = undefined
    target.setPosition(40, 50)
    caster.setPosition(600, 70)
    quality.setPreset("low")
    events.emit("postupdate")
    expect(source).toMatchObject({ x: 40, y: 34 })
    expect(receiver).toMatchObject({ x: 600, y: 52 })
    const low = sprites.filter((s) => s.active).length
    quality.setPreset("normal")
    events.emit("postupdate")
    expect(sprites.filter((s) => s.active).length).toBeGreaterThan(low)
    quality.setPreset("high")
    events.emit("postupdate")
    expect(create).toHaveBeenCalledTimes(sprites.length)
    expect(sprites.every((s) => s.active)).toBe(true)
    target.emit("died", target)
    channel.destroy()
    channel.destroy()
    expect(sprites.every((s) => !s.active)).toBe(true)
    expect(events.listenerCount("postupdate")).toBe(0)
    quality.dispose()
})

it("leaves ticks independent of the caster visual and stops further pulses on lethal damage", () => {
    const { target, caster, events, quality } = setup()
    caster.castAbility()
    const dot = [...target.statusEffects].find((s) => s instanceof Dot)!
    // Node's EventEmitter ignores Phaser's listener context. Run the target's death cleanup explicitly.
    const hit = vi.spyOn(target, "takeDamage").mockImplementation(() => {
        target.expireStatusEffects()
        target.emit("died", target)
        return 0
    })
    caster.emit("died", caster)
    expect(events.listenerCount("postupdate")).toBe(0)
    dot.update(dot.duration)
    expect(hit).toHaveBeenCalledOnce()
    expect(caster.casting).toBe(false)
    quality.dispose()
})

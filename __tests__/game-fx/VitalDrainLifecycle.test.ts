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

function startDrain() {
    const { arena, target, caster, events, quality } = setup()
    const { scene } = arena
    // Keep a lethal tick from ending the round through a team wipe.
    arena.addPlayer(new Necromancer(scene, "survivor"), 360, 200)
    const group = new Phaser.GameObjects.Group(scene)
    Object.assign(scene, { perRoundFx: group })
    const create = vi.spyOn(scene.add, "sprite")
    const before = events.listenerCount("postupdate")
    caster.castAbility()
    const dot = [...target.statusEffects].find((s) => s instanceof Dot)!
    const beam = group.getChildren().find((o) => o instanceof VitalDrainChannel)!
    const parts = create.mock.results.map((r) => r.value as Phaser.GameObjects.Sprite)
    const keys = create.mock.calls.map(([, , key]) => key)
    expect(keys).toEqual(expect.arrayContaining(["fx-vital-drain-source", "fx-vital-drain-receiver", "fx-vital-drain-pulse"]))
    expect(beam.active).toBe(true)
    expect(parts.every((part) => part.active && part.visible)).toBe(true)
    expect(events.listenerCount("postupdate")).toBe(before + 1)
    expect(caster).toMatchObject({ casting: true, attackLocked: true, moveLocked: true, manaLocked: true })
    const expectReleased = () => {
        expect(beam.active).toBe(false)
        for (const part of parts) expect(part.active).toBe(false)
        expect(events.listenerCount("postupdate")).toBe(before)
    }
    return { scene, caster, target, dot, quality, expectReleased }
}

it("ends a live channel on lethal Life Drain damage and drops subsequent pulses", () => {
    const { scene, target, caster, dot, quality, expectReleased } = startDrain()
    target.health = 1
    const died = vi.fn()
    target.once("died", died)
    const tick = vi.spyOn(dot, "tick")
    dot.update(dot.tickRate)
    expect(target.health).toBeLessThanOrEqual(0)
    expect(died).toHaveBeenCalledOnce()
    expect(target.active).toBe(false)
    expect(scene.state).toBe("fighting")
    expect(dot.isActive).toBe(false)
    expect(target.statusEffects.has(dot)).toBe(false)
    expectReleased()
    expect(caster).toMatchObject({ active: true, casting: false, attackLocked: false, moveLocked: false, manaLocked: false })
    dot.update(dot.duration)
    expect(tick).toHaveBeenCalledOnce()
    quality.dispose()
})

it("releases the visible channel on round end while both endpoints are alive", () => {
    const { scene, target, caster, dot, quality, expectReleased } = startDrain()
    scene.changeState("idle")
    expectReleased()
    scene.disposeRoundResources()
    expectReleased()
    expect(scene.perRoundFx.getLength()).toBe(0)
    expect(dot.isActive).toBe(false)
    expect(target.active && caster.active).toBe(true)
    quality.dispose()
})

it("keeps the status ticking after the caster's death releases the visual", () => {
    const { target, caster, dot, quality, expectReleased } = startDrain()
    caster.emit("died", caster)
    expectReleased()
    const health = target.health
    dot.update(1)
    expect(target.health).toBeLessThan(health)
    dot.expire()
    quality.dispose()
})

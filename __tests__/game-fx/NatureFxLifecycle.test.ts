import { natureArena } from "../support/natureArena"
import { EventEmitter } from "node:events"
import { it, expect, vi } from "vitest"
import { Heal } from "../../src/game/fx/Heal"
import { DruidMistFx } from "../../src/game/fx/DruidMistFx"
import { RakeBiteFx } from "../../src/game/fx/RakeBiteFx"
import { EventBus } from "../../src/game/tools/EventBus"
import { GraphicsQualityController } from "../../src/game/systems/Graphics/GraphicsQualityController"

it("keeps tracking after exhausting and revoking the light budget", () => {
    const { hero, scene } = natureArena()
    const events = new EventEmitter()
    const quality = new GraphicsQualityController({
        capabilities: { webgl: true },
        bus: events,
        lights: { add: () => ({ setPosition: vi.fn() }), remove: vi.fn() },
    })
    Object.assign(scene, { events, graphicsQuality: quality })
    quality.setPreset("high")
    quality.lightBudget.setLimit(1)
    const init = vi.spyOn(Heal.prototype, "initAnimation")
    hero.onHealFx()
    const first = init.mock.contexts[0] as Heal
    const second = new Heal(hero)
    expect(first.light).toBeDefined()
    expect(second.light).toBeUndefined()
    quality.setPreset("normal")
    quality.setPreset("low")
    hero.setPosition(90, 10)
    events.emit("postupdate")
    for (const fx of [first, second]) {
        expect(fx.x).toBe(90)
        expect(fx.light).toBeUndefined()
        fx.destroy()
    }
    quality.dispose()
})

it.each(["animationcomplete", "animationstop", "idle", "shutdown", "died", "destroy", "round"])(
    "syncs only after physics and releases on %s",
    (end) => {
        const { hero, scene } = natureArena()
        const events = new EventEmitter()
        const light = { setPosition: vi.fn() }
        const removeLight = vi.fn()
        const sprites: Heal[] = []
        Object.assign(scene, { events, lights: { addLight: () => light, removeLight }, perRoundFx: { add: (s: Heal) => sprites.push(s) } })
        const fx = new Heal(hero)
        expect(sprites[0]).toBe(fx)
        for (const x of [8, 70, -25]) {
            fx.preUpdate(0, 16)
            events.emit("update")
            expect(light.setPosition).not.toHaveBeenCalled()
            hero.setPosition(x, x + 1).setDepth(x)
            events.emit("postupdate")
            expect([fx.x, fx.y, fx.depth]).toEqual([x, x + 1, x + 1])
            expect(light.setPosition).toHaveBeenCalledExactlyOnceWith(x, x + 1)
            light.setPosition.mockClear()
        }
        if (end === "idle") EventBus.emit("gamestate", "idle")
        else if (end === "shutdown") events.emit(end)
        else if (end === "died" || end === "destroy") hero.emit(end)
        else if (end === "round") sprites.forEach((s) => s.destroy())
        else fx.emit(end)
        expect(fx.active).toBe(false)
        expect(events.listenerCount("postupdate") + events.listenerCount("shutdown")).toBe(0)
        events.emit("postupdate")
        expect(light.setPosition).not.toHaveBeenCalled()
        expect(removeLight).toHaveBeenCalledOnce()
    },
)

it.each(["shutdown", "destroy"])("cancels a pending lethal contact on %s before render", (end) => {
    const { victim, scene } = natureArena()
    const events = new EventEmitter()
    Object.assign(scene, { events })
    const bite = new RakeBiteFx(victim)
    victim.setActive(false)
    EventBus.emit("gamestate", "idle")
    expect(bite.active).toBe(true)
    if (end === "shutdown") events.emit("shutdown")
    else bite.destroy()
    expect(bite.active).toBe(false)
    expect(events.listenerCount("render") + events.listenerCount("shutdown")).toBe(0)
})

it("keeps both heals and leaves contact effects at their original point without lights", () => {
    const { hero, scene } = natureArena()
    Object.assign(scene, { events: new EventEmitter(), lights: null })
    const blooms = [new Heal(hero), new Heal(hero)]
    const fixed = [new DruidMistFx(hero), new RakeBiteFx(hero)]
    const x = hero.x
    hero.setPosition(x + 100, 90)
    scene.events.emit("postupdate")
    for (const fx of blooms) expect(fx.x).toBe(x + 100)
    for (const fx of fixed) expect(fx.x).toBe(x)
    EventBus.emit("gamestate", "idle")
    for (const fx of [...blooms, ...fixed]) expect(fx.active).toBe(false)
})

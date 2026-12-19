import { natureArena } from "../support/natureArena"
import { EventEmitter } from "node:events"
import { expect, it, vi } from "vitest"
import { Chichi } from "../../src/game/creature/classes/Chichi"
import { LeavesFx } from "../../src/game/fx/LeavesFx"
import { WindBreeze } from "../../src/game/fx/WindBreezeFx"
import { GraphicsQualityController } from "../../src/game/systems/Graphics/GraphicsQualityController"
import { EventBus } from "../../src/game/tools/EventBus"

function channel() {
    const { hero: ally, scene, addPlayer, playerTeam } = natureArena()
    const events = new EventEmitter()
    Object.assign(scene, { events })
    Object.assign(playerTeam.minions, { activeTraits: [] })
    const master = addPlayer(new Chichi(scene, "master"))
    vi.spyOn(master, "getPlacement").mockReturnValue("back")
    ally.health /= 2
    master.castAbility()
    const clone = master.clone!
    const sprites = vi.spyOn(scene.add, "sprite")
    clone.healerUpdate()
    const parts = sprites.mock.results.map((r) => r.value as Phaser.GameObjects.Sprite)
    return { master, clone, ally, events, scene, parts, sprites, beam: clone.soothingMist! }
}

it.each(["died", "destroy", "shutdown", "sceneDestroy", "idle", "dispose", "expiry", "full"])(
    "releases both endpoints, pulses and listeners immediately on %s",
    (reason) => {
        const { master, clone, ally, scene, events, parts, beam } = channel()
        expect(events.listenerCount("postupdate")).toBe(1)
        if (reason === "shutdown") events.emit("shutdown")
        else if (reason === "sceneDestroy") events.emit("destroy")
        else if (reason === "dispose") scene.disposeRoundResources()
        else if (reason === "idle") EventBus.emit("gamestate", "idle")
        else if (reason === "expiry") master.destroyClone()
        else if (reason === "full") {
            ally.health = ally.maxHealth
            clone.healerUpdate()
        } else ally.emit(reason)
        expect(events.listenerCount("postupdate")).toBe(0)
        expect(clone.soothingMist).toBeUndefined()
        expect(beam.active).toBe(false)
        expect(parts.length).toBe(5)
        expect(parts.every((o) => !o.active)).toBe(true)
        events.emit("postupdate")
        beam.destroy()
    },
)

it("tracks both ends once per step without allocations or gameplay draws across presets", () => {
    const { scene, clone, ally, events, parts, sprites, beam } = channel()
    const quality = new GraphicsQualityController({
        bus: new EventEmitter(),
        lights: { add: vi.fn(), remove: vi.fn() },
        capabilities: { webgl: false },
    })
    Object.assign(scene, { graphicsQuality: quality })
    const update = vi.spyOn(beam, "updateBeamPosition")
    const pick = vi.spyOn(Phaser.Math.RND, "pick")
    const draw = vi.spyOn(Math, "random")
    for (const [i, preset] of (["low", "normal", "high"] as const).entries()) {
        quality.setPreset(preset)
        clone.setPosition(i + 50, 200 - i)
        ally.setPosition(310 - i, 300 + i)
        clone.healerUpdate()
        events.emit("update")
        expect(update).toHaveBeenCalledTimes(i)
        events.emit("postupdate")
        expect(update).toHaveBeenCalledTimes(i + 1)
        expect([parts[0].x, parts[0].y, parts[1].x, parts[1].y]).toEqual([clone.x, clone.y - 18, ally.x, ally.y - 18])
        expect(parts.filter((o) => o.visible)).toHaveLength(3 + i)
    }
    expect(sprites).toHaveBeenCalledTimes(parts.length)
    expect(pick).not.toHaveBeenCalled()
    expect(draw).not.toHaveBeenCalled()
    quality.dispose()
})

it("releases the previous channel on retarget and never restarts healing after visual disposal", () => {
    const { beam, master, clone, events } = channel()
    const hot = clone.renewingMist!
    beam.destroy()
    clone.healerUpdate()
    expect(clone.renewingMist).toBe(hot)
    expect(hot.isActive).toBe(true)
    master.health /= 2
    clone.target = master
    clone.healerUpdate()
    expect(clone.soothingMist?.target).toBe(master)
    expect(events.listenerCount("postupdate")).toBe(1)
    expect(hot.isActive).toBe(false)
})

it.each(["animationstop", "animationcomplete", "shutdown", "destroy"])("ends one-shots on %s", (reason) => {
    const { scene } = natureArena()
    const events = new EventEmitter()
    Object.assign(scene, { events })
    const fx = [new LeavesFx(scene, 10, 20, "arrival"), new LeavesFx(scene, 10, 20, "departure"), new WindBreeze(scene, 10, 20)]
    expect(new Set(fx.map((o) => o.sprite)).size).toBe(3)
    if (reason === "shutdown") events.emit(reason)
    else for (const o of fx) reason === "destroy" ? o.destroy() : o.emit(reason)
    expect(fx.every((o) => o.lifecycle.isReleased && !o.active)).toBe(true)
    expect(events.eventNames()).toEqual([])
})

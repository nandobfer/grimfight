import { iagoArena } from "../support/iagoArena"
import { expect, it, vi } from "vitest"
import { GraphicsQualityController } from "../../src/game/systems/Graphics/GraphicsQualityController"
import { iagoWhirlwindVisual as visual } from "../../src/game/fx/visual/EffectVisualRegistry"

function launch(preset: "high" | "normal" | "low" = "high", webgl = true, full = false) {
    const arena = iagoArena()
    const { scene, hero, sprites, tweens } = arena
    const light = { setPosition: vi.fn() }
    const remove = vi.fn()
    const bus = { on: vi.fn(), off: vi.fn(), emit: vi.fn() }
    const quality = new GraphicsQualityController({ capabilities: { webgl }, bus, lights: { add: () => light, remove } })
    quality.setPreset(preset)
    if (full) quality.lightBudget.setLimit(0)
    Object.assign(scene, { graphicsQuality: quality })
    const removeTween = vi.spyOn(scene.tweens, "remove")
    hero.landAttack()
    const tween = tweens.find((t) => t.config.targets === light)
    return { ...arena, light, remove, removeTween, tween, quality, sprite: sprites[0] }
}

it.each(["animationstop", "external", "gamestate", "group", "shutdown", "destroy", "distance", "exit"])("disposes once on %s", (reason) => {
    const { sprite, events, tick, scene, light, remove, removeTween, tween, quality, enemy } = launch()
    const destroy = vi.spyOn(sprite, "destroy")
    const endPoint = enemy(reason === "distance" ? 2520 : 42)
    if (reason === "external") sprite.destroy()
    else if (reason === "group") scene.disposeRoundResources()
    else if (reason === "animationstop") sprite.emit(reason)
    else if (reason === "distance") {
        tick(5500)
        expect(sprite.active).toBe(true)
        tick(500)
    } else if (reason === "exit") {
        Object.assign(scene.grid, { worldToCell: () => null })
        tick(100)
    } else events.emit(reason, "idle")
    expect(sprite.active).toBe(false)
    expect(endPoint.health < endPoint.maxHealth).toBe(reason === "exit" || reason === "distance")
    const x = sprite.x
    events.emit("shutdown")
    scene.perRoundFx.clear(true, true)
    tick(100)
    expect(sprite.x).toBe(x)
    expect(events.eventNames()).toEqual([])
    expect(destroy).toHaveBeenCalledTimes(1)
    expect(tween?.stopped).toBe(true)
    expect(removeTween).toHaveBeenCalledTimes(1)
    expect(remove).toHaveBeenCalledExactlyOnceWith(light)
    expect(quality.lightBudget.inUse).toBe(0)
    quality.dispose()
})

it("follows the sampled center across loops and survives light revocation", () => {
    const { sprite, events, tick, light, tween, quality, remove, scene } = launch()
    const animation = scene.anims.get(`rig:${visual.textureKey}:${visual.purpose}`)
    expect(animation.repeat).toBe(-1)
    expect(sprite.originX).toBe(0.5)
    expect(sprite.originY).toBe(0.5)
    for (let i = 0; i < 3; i++) {
        tick((1000 * animation.frames.length) / animation.frameRate)
        sprite.emit("animationrepeat")
        expect(sprite.active).toBe(true)
        expect(light.setPosition).toHaveBeenLastCalledWith(sprite.x, sprite.y)
    }
    quality.setPreset("low")
    expect(tween?.stopped).toBe(true)
    const x = sprite.x
    tick(100)
    expect(sprite.x).toBeGreaterThan(x)
    expect(light.setPosition).toHaveBeenCalledTimes(3)
    events.emit("gamestate", "idle")
    expect(remove).toHaveBeenCalledTimes(1)
    quality.dispose()
})

it.each([
    ["low", true, false],
    ["high", false, false],
    ["normal", true, true],
] as const)("keeps moving without a light: %s", (preset, webgl, full) => {
    const { tick, events, sprite, quality, tween, remove } = launch(preset, webgl, full)
    tick(100)
    expect(sprite.x).toBe(42)
    expect(tween).toBeUndefined()
    expect(quality.lightBudget.inUse).toBe(0)
    events.emit("shutdown")
    expect(remove).not.toHaveBeenCalled()
    quality.dispose()
})

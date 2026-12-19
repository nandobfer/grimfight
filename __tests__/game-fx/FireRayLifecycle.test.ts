import { afterEach, expect, it, vi } from "vitest"
vi.mock("phaser", async () => {
    const runtime = (await import("../support/phaserRuntimeStub")).createPhaserRuntimeStub()
    Object.assign(globalThis, { Phaser: runtime })
    return new Proxy({ default: runtime }, { get: (o, k) => (k === "default" ? o.default : runtime[k]), has: () => true })
})
import { fireRayArena } from "../support/fireRayArena"
import { GraphicsQualityController } from "../../src/game/systems/Graphics/GraphicsQualityController"
import { fxTextures } from "../support/fxTextures"
import { YUE_FIRE_RAY_DURATION_MS } from "../../src/game/creature/classes/YueFireRay"
import { RAY_CORE } from "../../src/game/fx/FireRayGeometry"
import { Yue } from "../../src/game/creature/classes/Yue"

afterEach(() => vi.restoreAllMocks())

it.each(["idle", "shutdown", "destroy", "stop", "clear", "dispose"])("cleans up once on %s and rejects stale callbacks", (reason) => {
    const { events, render, scene, clear, counters, sprites, lights, advance, yue, hit } = fireRayArena()
    yue.castAbility()
    advance(0.7)
    if (reason === "clear") clear()
    else if (reason === "dispose") scene.disposeRoundResources()
    else if (reason === "stop") counters[0].onStop()
    else if (reason === "idle") events.emit("gamestate", "idle")
    else events.emit(reason)
    expect(yue.casting).toBe(false)
    expect(sprites.every((s) => !s.active)).toBe(true)
    advance(1)
    counters[0].onComplete()
    clear()
    expect(hit).not.toHaveBeenCalled()
    expect(lights.removeLight).toHaveBeenCalledTimes(1)
    expect(events.listenerCount("gamestate") + render.listenerCount("postrender")).toBe(0)
})

it("samples actual strip geometry and temporal frames; holds the lethal flash through render", () => {
    const { events, render, counters, sprites, advance, yue, target, light, hit, clear } = fireRayArena()
    const random = vi.spyOn(Phaser.Math.RND, "pick")
    const weighted = vi.spyOn(Phaser.Math.RND, "weightedPick")
    const native = vi.spyOn(Math, "random")
    yue.castAbility()
    const [source, tip, ...strips] = sprites
    const frames = fxTextures.get(tip.texture.key)!.customData.animations.play as string[]
    for (const [distance, fraction, time] of [
        [300, 0.85, 0.72],
        [190, 0.37, 0.412],
        [10, 1, 1],
    ]) {
        yue.x += 5
        target.x = yue.x + distance
        advance(fraction, time)
        expect(source.x).toBe(yue.x)
        expect(tip.x).toBeCloseTo(yue.x + distance * fraction)
        expect(tip.y).toBe(target.y - 18)
        expect(light.setPosition).toHaveBeenLastCalledWith(tip.x, tip.y)
        expect(tip.setFrame).toHaveBeenLastCalledWith(frames[Math.min(frames.length - 2, Math.floor(time * (frames.length - 1)))])
        const shown = strips.filter((s) => s.visible)
        expect(shown).toHaveLength(Math.ceil((distance * fraction) / RAY_CORE))
        const last = shown.at(-1)!
        const density = fxTextures.get(last.texture.key)!.customData.meta.resolution
        expect(last.x + (last.scaleX * density * RAY_CORE) / 2).toBeCloseTo(tip.x)
    }
    expect(random).toHaveBeenCalledTimes(1)
    expect(weighted).not.toHaveBeenCalled()
    expect(native).not.toHaveBeenCalled()
    hit.mockImplementation(() => {
        target.emit("died")
        events.emit("gamestate", "idle")
        clear()
        return 1
    })
    counters[0].onComplete()
    expect(yue.casting).toBe(false)
    expect(tip.active && tip.visible).toBe(true)
    expect(tip.setFrame).toHaveBeenLastCalledWith(frames.at(-1))
    render.emit("postrender")
    expect(sprites.every((s) => !s.active)).toBe(true)
})

it("grows the ray as the target moves away, aligns every diagonal strip and releases them all", () => {
    const { yue, target, sprites, advance, counters } = fireRayArena()
    target.setPosition(yue.x + RAY_CORE / 2, yue.y)
    yue.castAbility()
    advance(0.25)
    const [source, tip, first] = sprites
    const initialCapacity = sprites.length - 2
    expect(first.visible).toBe(true)
    const density = fxTextures.get(first.texture.key)!.customData.meta.resolution
    for (const [dx, dy, fraction] of [[240, -180, 0.5], [-120, 160, 0.8], [-80, -60, 0.95]]) {
        target.setPosition(yue.x + dx, yue.y + dy)
        advance(fraction)
        const angle = Math.atan2(dy, dx)
        expect(source.rotation).toBeCloseTo(angle)
        expect(tip.rotation).toBeCloseTo(angle)
        expect(tip.x).toBeCloseTo(source.x + dx * fraction)
        expect(tip.y).toBeCloseTo(source.y + dy * fraction)

        const length = Math.hypot(dx, dy) * fraction
        const shown = sprites.slice(2).filter((s) => s.visible)
        expect(shown).toHaveLength(Math.ceil(length / RAY_CORE))
        expect(shown.length).toBeGreaterThan(initialCapacity)
        for (const [i, strip] of shown.entries()) {
            expect(strip.rotation).toBeCloseTo(angle)
            const half = (strip.scaleX * density * RAY_CORE) / 2
            const end = Math.min((i + 1) * RAY_CORE, length)
            expect(strip.x + half * Math.cos(strip.rotation)).toBeCloseTo(source.x + end * Math.cos(angle))
            expect(strip.y + half * Math.sin(strip.rotation)).toBeCloseTo(source.y + end * Math.sin(angle))
        }
    }
    counters[0].onStop()
    expect(sprites.every((sprite) => !sprite.active)).toBe(true)
})

it.each(["target", "yue"] as const)("hides the channel immediately when %s is destroyed", (key) => {
    const arena = fireRayArena()
    arena.yue.castAbility()
    arena.advance(0.6)
    arena[key].destroy()
    expect(arena.sprites.every((s) => !s.visible)).toBe(true)
    expect(arena.lights.removeLight).toHaveBeenCalledTimes(1)
    arena.counters[0].onComplete()
    expect(arena.hit).not.toHaveBeenCalled()
})

it.each(["low", "normal", "high", "canvas", "full"] as const)("runs simultaneous casts with %s lighting", (mode) => {
    const { events, scene, yue, lights, counters, render, hit, sprites } = fireRayArena()
    const quality = new GraphicsQualityController({
        capabilities: { webgl: mode !== "canvas" },
        bus: events,
        lights: { add: () => ({ setPosition: vi.fn() }), remove: lights.removeLight },
    })
    Object.assign(scene, { graphicsQuality: quality })
    quality.setPreset(mode === "canvas" ? "high" : mode === "full" ? "normal" : mode)
    if (mode === "full") for (let i = 0; i < quality.profile.lights.maxDynamicLights; i++) quality.lightBudget.acquire(0, 0, 1, 1, 1)
    const other = new Yue(scene, "second")
    scene.playerTeam.add(other)
    yue.castAbility()
    other.castAbility()
    expect(quality.lightBudget.inUse).toBe(
        mode === "full" ? quality.profile.lights.maxDynamicLights : mode === "low" || mode === "canvas" ? 0 : 2,
    )
    quality.setPreset("low")
    expect(quality.lightBudget.inUse).toBe(0)
    expect(sprites.filter((s) => s.visible)).toHaveLength(2)
    for (const c of counters) c.onComplete()
    expect(hit).toHaveBeenCalledTimes(2)
    render.emit("postrender")
    quality.dispose()
})

it.each([1, 2, "switch"])("uses the scene tween clock at %s", (speed) => {
    const { scene, counters, advance, hit, yue, render } = fireRayArena()
    scene.setGameSpeed(speed === 2 ? 2 : 1)
    yue.castAbility()
    let elapsed = 0,
        wall = 0
    const tick = YUE_FIRE_RAY_DURATION_MS / 20
    while (elapsed < counters[0].duration && wall < 2 * YUE_FIRE_RAY_DURATION_MS) {
        if (speed === "switch" && wall >= YUE_FIRE_RAY_DURATION_MS / 2) scene.setGameSpeed(2)
        elapsed += tick * scene.tweens.timeScale
        wall += tick
        advance(elapsed / counters[0].duration)
        expect(hit).not.toHaveBeenCalled()
    }
    expect(wall).toBeCloseTo(YUE_FIRE_RAY_DURATION_MS * (speed === "switch" ? 0.75 : 1 / Number(speed)))
    counters[0].onComplete()
    render.emit("postrender")
    expect(hit).toHaveBeenCalledTimes(1)
})

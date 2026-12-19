import { afterEach, expect, it, vi } from "vitest"
import { FakeScene, FakeEmitter } from "../support/fakePhaser"
import { GraphicsQualityController } from "../../src/game/systems/Graphics/GraphicsQualityController"
import { fxTextures } from "../support/fxTextures"
vi.mock("phaser", async () => (await import("../support/fakePhaser")).fakePhaserModule)
vi.mock("../../src/game/tools/EventBus", async () => ({ EventBus: new (await import("../support/fakePhaser")).FakeEmitter() }))
const { EventBus } = await import("../../src/game/tools/EventBus")
const { ExplosivePumpkinFx } = await import("../../src/game/fx/ExplosivePumpkinFx")
afterEach(() => EventBus.emit("gamestate", "idle"))

function setup(fps?: number, lit?: boolean) {
    const scene = Object.assign(new FakeScene(), { cameras: { main: { shake: vi.fn() } } })
    const quality = new GraphicsQualityController({
        capabilities: { webgl: true },
        bus: new FakeEmitter(),
        lights: { add: () => scene.lights.addLight(), remove: (light) => scene.lights.removeLight(light) },
    })
    if (lit) Object.assign(scene, { graphicsQuality: quality })
    const before = scene.snapshot()
    const atlas = fxTextures.get("fx-explosive-pumpkin")!.customData
    if (fps) atlas.clips.play.fps = fps
    Object.assign(scene, { textures: { get: () => ({ customData: atlas, has: (name: string) => name in atlas.frames }) } })
    const fx = new ExplosivePumpkinFx(scene as never, 50, 30, 1)
    const frame = vi.fn()
    Object.assign(fx, { setFrame: frame })
    const hit = vi.fn()
    fx.onExplode = hit
    const step = (dt: number) => {
        scene.frame(dt)
        if (fx.active) fx.preUpdate(0, dt)
    }
    return { fx, scene, before, hit, step, frame, atlas, quality }
}

it("survives light revocation and handles shutdown while armed", () => {
    const { scene, quality, step, before, hit, fx } = setup(undefined, true)
    expect(scene.snapshot().lights).toBe(1)
    step(1200)
    quality.setPreset("low")
    expect(scene.snapshot().lights).toBe(0)
    step(400)
    scene.events.emit("shutdown")
    step(500)
    expect(fx.active).toBe(false)
    expect(hit).not.toHaveBeenCalled()
    expect(scene.snapshot()).toEqual(before)
    expect(scene.events.listenerCount("shutdown")).toBe(0)
})

// Step counts from the old 1-based frame 24 at 15 fps, followed by one clock dispatch.
it.each([
    [1000 / 60, 92, 1],
    [20, 77, 1],
    [25, 62, 1],
    [20, 39, 2],
])("arms after %i ms × %i steps at %ix", (dt, ticks, speed) => {
    const { fx, scene, step, hit, frame, atlas, before } = setup()
    scene.setGameSpeed(speed)
    for (let i = 1; i <= ticks; i++) {
        step(dt)
        expect(fx.scaleX).toBe(1 / atlas.meta.resolution)
        expect(scene.snapshot().timers).toBe(Number(i === ticks))
    }
    expect(hit).not.toHaveBeenCalled()
    step(dt)
    expect(hit).toHaveBeenCalledOnce()
    expect(fx.scaleX).toBe(2 / atlas.meta.resolution)
    const rupture = atlas.clips.play.phases.find(([name]: [string, number]) => name === "rupture")[1]
    expect(frame).toHaveBeenCalledWith(atlas.animations.play[Math.ceil(rupture * atlas.clips.play.count)])
    step(atlas.clips.play.duration)
    expect(hit).toHaveBeenCalledOnce()
    expect(scene.snapshot()).toEqual(before)
    expect(scene.events.listenerCount("shutdown")).toBe(0)
})

it("discards the pumpkin when a 15x step crosses both frame 24 and legacy completion", () => {
    const { scene, fx, before, step, hit } = setup()
    scene.setGameSpeed(15)
    for (let i = 0; i < 6; i++) step(1000 / 60)
    expect(fx.active).toBe(true)
    expect(scene.snapshot().timers).toBe(0)
    step(1000 / 60) // 1500 -> 1750 ms: animationcomplete used to cancel the pending callback.
    step(1000 / 60)
    expect(hit).not.toHaveBeenCalled()
    expect(scene.cameras.main.shake).not.toHaveBeenCalled()
    expect(fx.active).toBe(false)
    expect(scene.snapshot()).toEqual(before)
})

it.each(["pending", "stop", "destroy", "idle", "after"])("releases everything on %s", (mode) => {
    const { fx, scene, step, hit, before } = setup()
    step(mode === "stop" ? 200 : 1550)
    if (mode === "after") step(16)
    if (mode === "destroy") fx.destroy()
    else if (mode === "idle") EventBus.emit("gamestate", "idle")
    else fx.emit("animationstop")
    step(4000)
    expect(hit).toHaveBeenCalledTimes(Number(mode === "after"))
    expect(fx.active).toBe(false)
    expect(scene.snapshot()).toEqual(before)
})

it.each([5, 120])("ignores authored fps %i for combat through pause and speed switch", (fps) => {
    const { scene, step, hit } = setup(fps)
    step(523)
    step(0)
    scene.setGameSpeed(2)
    step(505)
    expect(scene.snapshot().timers).toBe(0)
    step(1)
    expect(hit).not.toHaveBeenCalled()
    step(16)
    expect(hit).toHaveBeenCalledOnce()
})

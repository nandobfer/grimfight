import { expect, it, vi } from "vitest"
import { FakeScene } from "../support/fakePhaser"
import { installChainScene } from "../support/chainScene"
import { fxTextures } from "../support/fxTextures"
import { FreezingNovaFx } from "../../src/game/fx/FreezingNovaFx"
import { NOVA_FRONT_RATIO } from "../../src/game/fx/NovaGeometry"
import { EventBus } from "../../src/game/tools/EventBus"

vi.mock("phaser", async () => (await import("../support/fakePhaser")).fakePhaserModule)

it.each([0.25, 4])("samples the full source independent of trim and clip duration at %sx", (factor) => {
    const scene = new FakeScene()
    const { pulses } = installChainScene(scene)
    const baseline = EventBus.listenerCount("gamestate")
    const texture = fxTextures.get("fx-freezing-nova")!
    const { meta, animations, clips, frames } = texture.customData
    meta.resolution *= factor
    clips.play.fps /= factor
    clips.play.duration *= factor
    for (const frame of Object.values(frames) as { sourceSize: { w: number }; spriteSourceSize: { x: number } }[]) {
        frame.sourceSize.w *= factor
        frame.spriteSourceSize.x += 2
    }
    Object.assign(scene, { textures: { get: () => texture } })
    const wave = new FreezingNovaFx(scene as never, 0, 0, 1)
    const second = new FreezingNovaFx(scene as never, 0, 0, 1)
    const setFrame = vi.fn()
    const sprite = Object.assign(pulses[0], { setFrame })
    for (const progress of [0, 0.2, 0.65, 0.99, 1]) {
        const radius = 170 * (1 - (1 - progress) ** 3)
        wave.sample(radius, 15, radius, progress)
        const frame = animations.play[Math.min(animations.play.length - 1, Math.floor(progress * animations.play.length))]
        expect(setFrame).toHaveBeenLastCalledWith(frame)
        expect(sprite.scaleX * frames[frame].sourceSize.w * NOVA_FRONT_RATIO).toBeCloseTo(radius)
        expect([sprite.x, sprite.y]).toEqual([radius, 15])
    }
    sprite.destroy()
    wave.sample(1, 1, 1, 0)
    wave.destroy()
    expect(setFrame).toHaveBeenCalledTimes(5)
    expect(pulses[1].active).toBe(true)
    scene.events.emit("shutdown")
    second.destroy()
    expect(pulses[1].active).toBe(false)
    expect(EventBus.listenerCount("gamestate")).toBe(baseline)
    expect(scene.events.listenerCount("shutdown")).toBe(0)
    expect(scene.tweens.getTweens()).toHaveLength(0)
})

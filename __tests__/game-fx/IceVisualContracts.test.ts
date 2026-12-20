import { expect, it, vi } from "vitest"
import { EffectVisualRegistry, iceVisuals } from "../../src/game/fx/visual/EffectVisualRegistry"
import { FakeAnimationManager } from "../support/fakeAnimationManager"
import { fxTextures } from "../support/fxTextures"
import { applyCombatBounds } from "../../src/game/fx/CombatGeometry"
import { shardBounds, largeShardBounds, stormBounds } from "../../src/game/fx/IceCombatGeometry"

it("loads all ice clips once and rejects mismatched definitions", () => {
    const atlas = vi.fn(),
        anims = new FakeAnimationManager()
    EffectVisualRegistry.preload({ textures: { exists: () => false }, load: { atlas } } as unknown as Phaser.Scene)
    const timings = {
        iceshard: [3, 5, -1], coldhit: [4, 15, 0], blizzard: [5, 15, -1], frozen: [9, 15, 0],
        froststrike: [16, 16, 0], "froststrike-wide": [16, 16, 0], icespike: [8, 40, 0],
        "froststrike-rim": [4, 4, 0],
        "freezing-nova": [10, 24, 0],
        "reno-frost-charge": [24, 30, -1], "reno-frost-release": [9, 45, 0],
        "reno-frost-lance": [12, 36, -1], "reno-frost-impact": [12, 40, 0],
    }
    for (const visual of Object.values(iceVisuals)) {
        expect(atlas.mock.calls.filter(([key]) => key === visual.textureKey)).toHaveLength(1)
        const texture = fxTextures.get(visual.textureKey)!
        const sprite = {
            scene: { anims, textures: { get: () => texture } },
            setOrigin() {
                return this
            },
            setScale() {
                return this
            },
        } as unknown as Phaser.GameObjects.Sprite
        const key = visual.createAnimation(sprite)
        const animation = anims.get(key)
        expect([animation.frames.length, animation.frameRate, animation.repeat]).toEqual(timings[visual.id as keyof typeof timings])
        expect(animation.frames[0].textureFrame).toEqual(visual.firstFrame)
        expect(visual.createAnimation(sprite)).toEqual(key)
        expect(() => visual.createAnimation(sprite, { frameRate: 1 })).toThrow(/Conflicting/)
        delete texture.customData.frames[visual.firstFrame]
        expect(() => visual.createAnimation(sprite)).toThrow(/Invalid/)
    }
    expect(anims.createCalls).toBe(Object.keys(timings).length)
})

it.each([0.25, 1, 1.75])("preserves measured world edges at scale %s", (scale) => {
    for (const [bounds, left, width] of [
        [shardBounds, -7.2, 1.44],
        [largeShardBounds, -18, 36],
        [stormBounds(2), -192, 384],
    ] as const) {
        const sprite = { scaleX: scale, scaleY: scale, displayOriginX: 128, displayOriginY: 64, setSize: vi.fn(), setOffset: vi.fn() }
        applyCombatBounds(sprite as unknown as Phaser.Physics.Arcade.Sprite, bounds)
        const [x, y] = sprite.setOffset.mock.calls[0]
        expect((x - 128) * scale).toBeCloseTo(left)
        expect((y - 64) * scale).toBeCloseTo(left)
        for (const size of sprite.setSize.mock.calls[0]) expect(size * scale).toBeCloseTo(width)
    }
})

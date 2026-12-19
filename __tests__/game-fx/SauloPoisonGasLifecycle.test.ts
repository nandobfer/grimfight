import { expect, it, vi } from 'vitest'
import { FakeAnimationManager } from '../support/fakeAnimationManager'
import { GRAPHICS_PROFILES } from '../../src/game/systems/Graphics/GraphicsQuality'
import { SauloPoisonGasFx } from '../../src/game/fx/SauloPoisonGasFx'
import { SAULO_GAS_CLOUD_DURATION_MS as life, SAULO_GAS_RADIUS as radius } from '../../src/game/creature/classes/SauloPoisonGas'
import atlas from '../../public/assets/particles/rig/saulo-poison-gas.json'

function setup() {
    const objects = new Set<object>()
    const anims = new FakeAnimationManager()
    const scene = {
        graphicsQuality: {profile: GRAPHICS_PROFILES.high},
        anims,
        textures: { get: () => ({ customData: atlas, has: (name: string) => name in atlas.frames }) },
        perRoundFx: { add: (o: object) => objects.add(o), remove: (o: object) => objects.delete(o) },
        add: {
            sprite: vi.fn((x: number, y: number, key: string, frame: string) => ({
                x, y, key, frame, scene: scene as unknown, active: true,
                setFrame: vi.fn(), setRotation: vi.fn().mockReturnThis(), setOrigin: vi.fn().mockReturnThis(),
                setScale: vi.fn().mockReturnThis(), setDepth: vi.fn().mockReturnThis(),
                destroy: vi.fn(function(this: {scene: unknown}) { this.scene = undefined }),
            })),
            graphics: vi.fn(() => ({ scene: {}, active: true, clear: vi.fn(), setDepth: vi.fn(), destroy: vi.fn(),
                lineStyle: vi.fn(), beginPath: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(), strokePath: vi.fn() })),
        },
    }
    const fx = new SauloPoisonGasFx(scene as never)
    const a = { x: 11, y: 17, age: 0, alive: true }, b = { ...a, x: a.x + radius }
    fx.add(a)
    fx.add(b)
    return { fx, a, b, objects, anims, scene, sprites: scene.add.sprite.mock.results.map(r => r.value),
        outline: scene.add.graphics.mock.results[0].value }
}

it('updates only decoration on resume with a changed preset and stationary clouds', () => {
    const {fx, a, b, scene, outline, sprites} = setup()
    const repaint = (profile: typeof GRAPHICS_PROFILES.high) => {
        for (const spy of [outline.clear, outline.moveTo, outline.lineTo, outline.lineStyle]) spy.mockClear()
        scene.graphicsQuality.profile = profile
        fx.sync([a, b])
        fx.sync([a, b])
        expect(outline.clear).toHaveBeenCalledOnce()
        const decoration = outline.lineStyle.mock.invocationCallOrder[1]
        const border = (spy: typeof outline.lineTo) => spy.mock.calls.filter((_, i) => spy.mock.invocationCallOrder[i] < decoration)
        const starts = border(outline.moveTo)
        return {starts, vertices: border(outline.lineTo), dashes: outline.moveTo.mock.calls.length - starts.length}
    }
    const low = repaint(GRAPHICS_PROFILES.low)
    const high = repaint(GRAPHICS_PROFILES.high)
    expect(low.starts.length).toBeGreaterThan(0)
    expect(low.starts).toEqual(high.starts)
    expect(low.vertices).toEqual(high.vertices)
    expect(low.dashes).toBeLessThan(high.dashes)
    expect(scene.add.graphics).toHaveBeenCalledOnce()
    for (const sprite of sprites) expect(sprite.setFrame).not.toHaveBeenCalled()
})

it('samples once per changed frame, revealing the surviving perimeter on expiry', () => {
    const random = vi.spyOn(Math, 'random')
    try {
        const { fx, a, b, objects, anims, sprites, outline } = setup()
        expect(objects.size).toBe(3)
        expect(anims.createCalls).toBe(1)
        const frames = atlas.animations.play
        expect(sprites[0]).toMatchObject({x:a.x,y:a.y,frame:frames[0]})
        outline.clear.mockClear()
        for (let i = 0; i < frames.length; i++) {
            a.age = life * (i + .5) / frames.length
            fx.sync([a,b])
            fx.sync([a,b])
        }
        expect(sprites[0].setFrame.mock.calls).toEqual(frames.slice(1).map(f => [f]))
        expect(sprites[1].setFrame).not.toHaveBeenCalled()
        expect(outline.clear).not.toHaveBeenCalled()
        outline.moveTo.mockClear()
        fx.remove(a)
        fx.sync([b])
        expect(outline.moveTo.mock.calls[0]).toEqual([b.x + radius,b.y])
        expect(objects.size).toBe(2)
        fx.destroy()
        fx.destroy()
        expect(outline.destroy).toHaveBeenCalledOnce()
        expect(objects.size).toBe(0)
        expect(random).not.toHaveBeenCalled()
    } finally { random.mockRestore() }
})

it('tolerates a round group cleared before controller disposal', () => {
    const {fx, objects, sprites, outline, a, b} = setup()
    objects.clear()
    for (const sprite of sprites) sprite.destroy()
    outline.scene = undefined
    fx.remove(a)
    fx.sync([b])
    fx.destroy()
    expect(objects.size).toBe(0)
    for (const sprite of sprites) expect(sprite.destroy).toHaveBeenCalledOnce()
})

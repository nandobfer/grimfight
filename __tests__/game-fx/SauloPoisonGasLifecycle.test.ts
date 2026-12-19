import { expect, it, vi } from 'vitest'
import { FakeAnimationManager } from '../support/fakeAnimationManager'
import { GRAPHICS_PRESETS, type GraphicsPreset } from '../../src/game/systems/Graphics/GraphicsQuality'
import { SauloPoisonGasFx } from '../../src/game/fx/SauloPoisonGasFx'
import { gasFrontPlacement, gasVisualRotation } from '../../src/game/fx/SauloPoisonGasGeometry'
import { SAULO_GAS_CLOUD_DURATION_MS as life, SAULO_GAS_RADIUS as radius } from '../../src/game/creature/classes/SauloPoisonGas'
import atlas from '../../public/assets/particles/rig/saulo-poison-gas.json'
import front from '../../public/assets/particles/rig/saulo-poison-gas-front.json'
import { fxTextures } from '../support/fxTextures'

function setup() {
    const objects = new Set<object>()
    const anims = new FakeAnimationManager()
    const scene = {
        graphicsQuality: {preset: 'high' as GraphicsPreset},
        anims,
        textures: fxTextures,
        grid: {worldToCell: () => ({row: 3}), geometry: () => ({top:0,rows:6,cellH:50})},
        perRoundFx: { add: (o: object) => objects.add(o), remove: (o: object) => objects.delete(o) },
        add: {
            sprite: vi.fn((x: number, y: number, key: string, frame: string) => ({
                x, y, key, frame, scene: scene as unknown, active: true, visible: true, alpha: 1, flipX: false,
                setFrame: vi.fn(), setRotation: vi.fn().mockReturnThis(), setOrigin: vi.fn().mockReturnThis(),
                setScale: vi.fn().mockReturnThis(), setDepth: vi.fn().mockReturnThis(),
                destroy: vi.fn(function(this: {scene: unknown}) { this.scene = undefined }),
            })),
            graphics: vi.fn(),
        },
    }
    const fx = new SauloPoisonGasFx(scene as never)
    const a = { x: 11, y: 17, age: 0, alive: true }, b = { ...a, x: a.x + radius }
    fx.add(a)
    fx.add(b)
    return { fx, a, b, objects, anims, scene, sprites: scene.add.sprite.mock.results.map(r => r.value) }
}

it('keeps two stationary planes per cloud across presets and overlaps', () => {
    const {fx, a, b, scene, objects} = setup()
    const clouds = [a, b, {...a}, {...a, x: a.x + 4 * radius}]
    for (const cloud of clouds) fx.add(cloud)
    for (const preset of GRAPHICS_PRESETS) {
        scene.graphicsQuality.preset = preset
        fx.sync(clouds)
        expect(scene.add.graphics).not.toHaveBeenCalled()
        expect(scene.add.sprite).toHaveBeenCalledTimes(2 * clouds.length)
        expect(objects.size).toBe(2 * clouds.length)
        clouds.forEach(({x,y}, i) => {
            const sprite = scene.add.sprite.mock.results[2*i].value
            const veil = scene.add.sprite.mock.results[2*i+1].value
            expect(veil.key).toBe('fx-saulo-poison-gas-front')
            const pose = gasFrontPlacement(gasVisualRotation(i,x,y), y, scene.grid.geometry())
            expect(veil.setDepth).toHaveBeenLastCalledWith(pose.depth)
            expect(veil).toMatchObject({x:x+pose.offsetX,y:y+pose.offsetY,flipX:pose.flip})
            expect(veil.alpha).toBeGreaterThan(0)
            expect(veil.alpha).toBeLessThanOrEqual(pose.alpha)
            expect(veil.setScale).toHaveBeenLastCalledWith(pose.width/front.meta.resolution,pose.height/front.meta.resolution)
            expect(veil.setOrigin).toHaveBeenCalledWith(front.meta.anchor.x,front.meta.anchor.y)
            expect(veil.setRotation).not.toHaveBeenCalled()
            expect(sprite.setDepth).toHaveBeenLastCalledWith(-1.5)
            expect(objects.has(sprite)).toBe(true)
            expect(sprite).toMatchObject({x, y, key: 'fx-saulo-poison-gas'})
            expect(sprite.setFrame).not.toHaveBeenCalled()
            expect(sprite.setScale).toHaveBeenLastCalledWith(1 / atlas.meta.resolution, 1 / atlas.meta.resolution)
        })
    }
    fx.destroy()
    expect(objects.size).toBe(0)
})

it('skips redundant fronts on low and catches up immediately when switching back', () => {
    const {fx,a,b,scene,sprites,objects} = setup()
    const other = new SauloPoisonGasFx(scene as never)
    const overlapping = [{...a},{...a}]
    for (const c of overlapping) other.add(c)
    const waiting = scene.add.sprite.mock.results.at(-1)!.value
    const visible = () => scene.add.sprite.mock.results.filter(r=>r.value.visible).length
    expect(visible()).toBe(objects.size)
    scene.graphicsQuality.preset = 'low'
    fx.sync([a,b])
    overlapping[1].age = life / 2
    other.sync(overlapping)
    expect(visible()).toBe(objects.size - 1)
    expect(sprites[0].visible).toBe(true)
    expect(waiting.visible).toBe(false)
    expect(waiting.setFrame).not.toHaveBeenCalled()
    expect(sprites[3].visible).toBe(true)
    scene.graphicsQuality.preset = 'high'
    fx.sync([a,b])
    expect(visible()).toBe(objects.size)
    expect(waiting.setFrame).toHaveBeenCalledWith(front.animations.play[Math.floor(front.animations.play.length/2)])
    scene.graphicsQuality.preset = 'low'
    other.add({...a,age:0})
    expect(visible()).toBe(objects.size - 2)
    other.destroy()
    expect(sprites[1].visible).toBe(true)
    fx.destroy()
    expect(objects.size).toBe(0)
})

it('keeps both dense fronts when a third emitter arrives on low and promotes at current age', () => {
    const {fx,a,b,scene,sprites,objects} = setup()
    fx.remove(b)
    scene.graphicsQuality.preset = 'low'
    const second = new SauloPoisonGasFx(scene as never)
    const third = new SauloPoisonGasFx(scene as never)
    const middle = {...a, age: life / 3}, newest = {...a}
    a.age = life / 2
    fx.sync([a])
    second.add(middle)
    const firstFront = sprites[1], secondFront = scene.add.sprite.mock.results.at(-1)!.value
    const opacity = [firstFront.alpha,secondFront.alpha]
    third.add(newest)
    const waiting = scene.add.sprite.mock.results.at(-1)!.value
    expect([firstFront.visible,secondFront.visible,waiting.visible]).toEqual([true,true,false])
    expect([firstFront.alpha,secondFront.alpha]).toEqual(opacity)
    newest.age = life / 3
    third.sync([newest])
    expect(waiting.setFrame).not.toHaveBeenCalled()
    const interval = life / front.animations.play.length
    a.age = life - interval / 2
    fx.sync([a])
    const unattenuated = secondFront.alpha
    expect(unattenuated).toBeGreaterThan(opacity[1])
    a.age = life
    fx.remove(a)
    expect(objects.size).toBe(4)
    expect(waiting.visible).toBe(true)
    expect(waiting.setFrame).toHaveBeenLastCalledWith(front.animations.play[Math.floor(front.animations.play.length/3)])
    expect(secondFront.alpha).toBe(unattenuated)
    // The promoted and expired fronts have identical positions and full-strength weights.
    for (let i = 0; i < 4; i++) {
        const previous = secondFront.alpha
        newest.age += interval / 4
        middle.age += interval / 4
        third.sync([newest])
        second.sync([middle])
        expect(secondFront.visible && waiting.visible).toBe(true)
        expect(secondFront.alpha).toBeLessThan(previous)
        expect(previous - secondFront.alpha).toBeLessThan((unattenuated - opacity[1]) / 2)
        const paused = secondFront.alpha
        third.sync([newest])
        expect(secondFront.alpha).toBe(paused)
    }
    expect(secondFront.alpha).toBeCloseTo(opacity[1], 8)
    fx.destroy(); second.destroy(); third.destroy()
    expect(objects.size).toBe(0)
})

it('smooths residual attenuation when a long step skips the last frame at expiry', () => {
    const {fx,a,b,scene,objects} = setup()
    fx.remove(b)
    const young = new SauloPoisonGasFx(scene as never)
    const fresh = {...a, age: life / 3}
    const step = life / front.animations.play.length
    a.age = life - 1.2 * step
    fx.sync([a])
    young.add(fresh)
    const survivor = scene.add.sprite.mock.results.at(-1)!.value
    const base = gasFrontPlacement(gasVisualRotation(0,a.x,a.y),a.y,scene.grid.geometry()).alpha
    const before = survivor.alpha
    expect(before).toBeLessThan(base)
    a.age += 1.28 * step
    fresh.age += 1.28 * step
    fx.remove(a)
    expect(objects.size).toBe(2)
    expect(survivor.alpha).toBe(before)
    young.sync([fresh])
    expect(survivor.alpha).toBeLessThan((base + before) / 2)
    const paused = survivor.alpha
    young.sync([fresh])
    expect(survivor.alpha).toBe(paused)
    for (let i = 0; i < 4; i++) {
        fresh.age += step / 4
        young.sync([fresh])
        if (!i) expect(survivor.alpha).toBeGreaterThan(paused)
    }
    expect(survivor.alpha).toBeCloseTo(base,8)
    young.destroy(); fx.destroy()
    expect(objects.size).toBe(0)
})

it('gradually restores a younger front during dissipation with no jump at release', () => {
    const {fx,a,b,scene,sprites} = setup()
    fx.remove(b)
    const young = new SauloPoisonGasFx(scene as never)
    const fresh = {...a}
    const count = front.animations.play.length
    const start = front.clips.play.phases.find(([name])=>name==='dissipation')![1] as number
    a.age = life * (Math.floor(start * count) - .5) / count
    fx.sync([a])
    young.add(fresh)
    const survivor = scene.add.sprite.mock.results.at(-1)!.value
    const initial = survivor.alpha
    const base = gasFrontPlacement(gasVisualRotation(0,a.x,a.y),a.y,scene.grid.geometry()).alpha
    let previous = initial
    for (let i = Math.floor(start * count); i < count; i++) {
        a.age = life * (i + .5) / count
        fx.sync([a])
        expect(survivor.alpha).toBeGreaterThan(previous)
        expect(survivor.alpha - previous).toBeLessThan((base - initial) / 2)
        previous = survivor.alpha
        fx.sync([a])
        expect(survivor.alpha).toBe(previous)
    }
    expect(sprites[1].visible).toBe(true)
    fx.remove(a)
    expect(survivor.alpha).toBeCloseTo(previous, 8)
    expect(survivor.alpha).toBeCloseTo(base, 8)
    young.destroy()
    fx.destroy()
})

it('shares local opacity across emitters and restores it on disposal', () => {
    const {fx, a, b, scene, sprites} = setup()
    fx.remove(b)
    const veil = sprites[1]
    const base = gasFrontPlacement(gasVisualRotation(0,a.x,a.y),a.y,scene.grid.geometry()).alpha
    expect(veil.alpha).toBeCloseTo(base)
    const other = new SauloPoisonGasFx(scene as never)
    other.add({...a,x:a.x+radius*3})
    expect(veil.alpha).toBeCloseTo(base)
    other.add({...a})
    expect(veil.alpha).toBeLessThan(base)
    other.destroy()
    expect(veil.alpha).toBeCloseTo(base)
    fx.destroy()
})

it('samples once per changed frame and removes only the expired cloud', () => {
    const random = vi.spyOn(Math, 'random')
    try {
        const { fx, a, b, objects, anims, sprites } = setup()
        expect(objects.size).toBe(4)
        expect(anims.createCalls).toBe(2)
        const frames = atlas.animations.play
        expect(sprites[0]).toMatchObject({x:a.x,y:a.y,frame:frames[0]})
        for (let i = 0; i < frames.length; i++) {
            a.age = life * (i + .5) / frames.length
            fx.sync([a,b])
            fx.sync([a,b])
        }
        expect(sprites[0].setFrame.mock.calls).toEqual(frames.slice(1).map(f => [f]))
        expect(sprites[1].setFrame.mock.calls).toEqual(front.animations.play.slice(1).map(f => [f]))
        expect(sprites[2].setFrame).not.toHaveBeenCalled()
        fx.remove(a)
        fx.sync([b])
        expect([...objects]).toEqual(sprites.slice(2))
        fx.destroy()
        fx.destroy()
        expect(objects.size).toBe(0)
        expect(random).not.toHaveBeenCalled()
    } finally { random.mockRestore() }
})

it('tolerates a round group cleared before controller disposal', () => {
    const {fx, objects, sprites, a, b} = setup()
    objects.clear()
    for (const sprite of sprites) sprite.destroy()
    fx.remove(a)
    fx.sync([b])
    fx.destroy()
    expect(objects.size).toBe(0)
    for (const sprite of sprites) expect(sprite.destroy).toHaveBeenCalledOnce()
})

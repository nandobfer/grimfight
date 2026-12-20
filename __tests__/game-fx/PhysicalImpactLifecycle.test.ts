import { expect, it, vi } from "vitest"
import { EventEmitter } from "node:events"
import { createRequire } from "node:module"
import { createPhaserRuntimeStub } from "../support/phaserRuntimeStub"
import { fxTextures } from "../support/fxTextures"
import { BloodPoolFx } from "../../src/game/fx/BloodPoolFx"
import { burstBlood, burstParticles, createBurstEmitter } from "../../src/game/fx/Blood"
import { ParticleBurstPool } from "../../src/game/fx/ParticleBurstPool"
import { GRAPHICS_PROFILES } from "../../src/game/systems/Graphics/GraphicsQuality"
import type { Game } from "../../src/game/scenes/Game"

const buildTween = createRequire(import.meta.url)("phaser/src/tweens/builders/TweenBuilder") as (
    manager: Phaser.Tweens.TweenManager,
    config: Phaser.Types.Tweens.TweenBuilderConfig,
) => Phaser.Tweens.Tween

it.each(["destroy", "complete"])("ends the fade once on %s", (reason) => {
    vi.stubGlobal("Phaser", createPhaserRuntimeStub())
    try {
        const group = vi.fn()
        let fade!: Phaser.Tweens.Tween
        const scene = {
            textures: fxTextures,
            floor: 3,
            perRoundFx: { add: group },
            tweens: {
                timeScale: 1,
                add(config: Phaser.Types.Tweens.TweenBuilderConfig) {
                    fade = buildTween(scene.tweens, config)
                    fade.reset()
                    return fade
                },
            },
        } as unknown as Game
        new BloodPoolFx(scene, 40, 30, 5)
        const mark = group.mock.calls[0][0]
        mark.setFrame = vi.fn()
        const stop = vi.spyOn(fade, "stop")
        const names = fxTextures.get("fx-blood-pool")!.customData.animations.play
        fade.update(0)
        const step = fade.duration / names.length
        let elapsed = 0
        for (const at of [1.9, 2.1, 6.35, 9.7]) {
            fade.update(at * step - elapsed)
            elapsed = at * step
            expect(mark.alpha).toBeCloseTo(0.95 * (1 - Math.cos((Math.PI * elapsed) / (2 * fade.duration))))
            expect(mark.setFrame).toHaveBeenLastCalledWith(names[Math.floor(at)])
        }
        if (reason === "complete") {
            fade.update(fade.duration - elapsed)
            expect(mark.setFrame).toHaveBeenLastCalledWith(names.at(-1))
            expect(mark.active).toBe(true)
        }
        mark.destroy()
        mark.destroy()
        expect(stop).toHaveBeenCalledTimes(reason === "complete" ? 0 : 1)
    } finally {
        vi.unstubAllGlobals()
    }
})

it("keeps occupied slots through reset, hides only physical particles and reuses emitters", () => {
    const particles = [{ alpha: 1 }, { alpha: 1 }, { alpha: 1 }]
    let index = 0
    const create = vi.fn(() => {
        const live = particles[index++]
        return {
            maxAliveParticles: 1,
            explode: vi.fn(),
            destroy: vi.fn(),
            getAliveParticleCount: () => 1,
            forEachAlive: (visit: (p: Phaser.GameObjects.Particles.Particle) => void) => visit(live as Phaser.GameObjects.Particles.Particle),
        }
    })
    const pool = new ParticleBurstPool(create, () => GRAPHICS_PROFILES.high)
    for (const style of ["blood", "bone", "smoke"] as const) pool.burst(style, 0, 0, 1)
    pool.hideImpacts()
    pool.hideImpacts()
    expect(particles.map((p) => p.alpha)).toEqual([0, 0, 1])
    expect(pool.aliveParticles).toBe(3)
    pool.burst("bone", 0, 0, 1)
    expect(create).toHaveBeenCalledTimes(3)
    pool.dispose()
    pool.dispose()
    for (const emitter of create.mock.results) expect(emitter.value.destroy).toHaveBeenCalledTimes(1)
})

it('uses a centered smoke atlas without tint and releases the temporary timer',()=>{
    const remove = vi.fn()
    const emitter = Object.assign(new EventEmitter(), {explode:vi.fn()})
    const particles = vi.fn(()=>emitter)
    const scene = {textures:fxTextures,add:{particles},time:{delayedCall:()=>({remove})}} as unknown as Game
    burstParticles(scene,'smoke',7,8,10)
    const atlas=fxTextures.get('fx-threshold-smoke')!.customData
    expect(particles).toHaveBeenCalledWith(7,8,'fx-threshold-smoke',expect.objectContaining({
        frame:atlas.animations.play,scale:{start:1/atlas.meta.resolution,end:0},gravityY:expect.any(Number)
    }))
    expect(particles.mock.calls[0].at(-1)).not.toHaveProperty('tint')
    expect(emitter.explode).toHaveBeenCalledOnce()
    emitter.emit('destroy')
    expect(remove).toHaveBeenCalledOnce()
})

it("uses the atlas variants in the fallback and cancels its cleanup on destroy", () => {
    const remove = vi.fn(),
        delayedCall = vi.fn(() => ({ remove }))
    const emitter = Object.assign(new EventEmitter(), {
        setDepth: vi.fn(),
        explode: vi.fn(),
    })
    const particles = vi.fn((..._args: unknown[]) => emitter)
    const scene = {
        textures: fxTextures,
        add: { particles },
        time: { delayedCall },
    } as unknown as Game
    burstBlood(scene, 2, 3)
    createBurstEmitter(scene, "bone", 0, 0)
    for (const [, , key, config] of particles.mock.calls) {
        const data = fxTextures.get(String(key))!.customData
        expect(config).toMatchObject({
            frame: data.animations.play,
            scale: { start: 1 / data.meta.resolution, end: 0 },
        })
        expect(config).not.toHaveProperty("tint")
        const particle = { velocityX: 0, velocityY: 30, rotation: 0, angle: 0 }
        const random = vi.spyOn(Math, "random")
        try {
            ;(config as { emitCallback: (p: typeof particle) => void }).emitCallback(particle)
            expect(random).not.toHaveBeenCalled()
            expect(particle).toEqual({ velocityX: 0, velocityY: 30, rotation: Math.PI / 2, angle: 90 })
        } finally {
            random.mockRestore()
        }
        expect(data.animations.play.length).toBeGreaterThan(1)
    }
    emitter.emit("destroy")
    expect(remove).toHaveBeenCalledOnce()
})

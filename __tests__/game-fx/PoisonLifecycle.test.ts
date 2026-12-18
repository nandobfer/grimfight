import { expect, it, vi } from "vitest"
import { FakeEmitter, FakeScene, FakeSprite } from "../support/fakePhaser"
import { installAnimationClock, type AnimationClock } from "../support/phaserAnimationClock"
import { FakeAnimationManager } from "../support/fakeAnimationManager"
import { fxTextures } from "../support/fxTextures"
import { GraphicsQualityController } from "../../src/game/systems/Graphics/GraphicsQualityController"
import { Game } from "../../src/game/scenes/Game"
vi.mock("phaser", async () => (await import("../support/fakePhaser")).fakePhaserModule)
vi.mock("../../src/game/tools/EventBus", async () => ({ EventBus: new (await import("../support/fakePhaser")).FakeEmitter() }))
const { PoisonAttack } = await import("../../src/game/fx/PoisonAttack")
const { PoisonHit } = await import("../../src/game/fx/PoisonHit")
const { EventBus } = await import("../../src/game/tools/EventBus")

function setup() {
    const scene = new FakeScene()
    const graphicsQuality = new GraphicsQualityController({
        capabilities: { webgl: true }, bus: new FakeEmitter(),
        lights: { add: () => scene.lights.addLight(), remove: light => scene.lights.removeLight(light as never) },
    })
    Object.assign(scene, { graphicsQuality, textures: fxTextures, anims: new FakeAnimationManager() })
    return { scene, game: scene as unknown as Game, graphicsQuality }
}

it.each([PoisonAttack, PoisonHit].map(Effect => ({ name: Effect.name, Effect })))("$name finishes naturally in half the real time at double speed", ({ Effect }) => {
    const step = 1 // ms of real time, never pre-scaled
    function duration(speed: number) {
        const { scene, game, graphicsQuality } = setup()
        const initial = scene.snapshot()
        const listeners = EventBus.listenerCount("gamestate")
        // Intercept the constructor's play call, using the animation actually registered by the FX.
        let clock!: AnimationClock
        const play = vi.spyOn(FakeSprite.prototype, "play").mockImplementationOnce(function (this: FakeSprite, key) {
            const anim = game.anims.get(String(key))
            clock = installAnimationClock(this, [{ key: anim.key, frames: anim.frames.length, frameRate: anim.frameRate, repeat: anim.repeat }])
            // The scene must scale the very manager Phaser reads on each animation tick.
            Object.assign(game, { anims: clock.state.animationManager, children: { list: [this] } })
            clock.state.play(anim.key)
            return this
        })
        let fx: PoisonAttack | PoisonHit | undefined
        try {
            fx = new Effect(game, 32, 48)
            Game.prototype.setGameSpeed.call(game, speed)
            const clip = fxTextures.get(fx.sprite)!.customData.clips.play
            const expected = 1000 * clip.count / clip.fps / speed
            const completed = vi.spyOn(fx, "onAnimationComplete")
            while (fx.active && clock.now < expected + 2 * step) clock.step(step)
            expect(completed).toHaveBeenCalledOnce()
            expect(Math.abs(clock.now - expected)).toBeLessThanOrEqual(step)
            expect(fx.active).toBe(false)
            expect(fx.lifecycle.isReleased).toBe(true)
            expect(scene.snapshot()).toEqual(initial)
            expect(EventBus.listenerCount("gamestate")).toBe(listeners)
            return clock.now
        } finally {
            if (fx?.active) fx.destroy()
            play.mockRestore()
            graphicsQuality.dispose()
        }
    }
    expect(Math.abs(duration(1) / 2 - duration(2))).toBeLessThanOrEqual(step)
})

it.each(["animationcomplete", "animationstop", "destroy", "idle"])("releases overlapping contacts and application on %s", reason => {
    const { scene, game, graphicsQuality } = setup()
    const initial = scene.snapshot()
    const listeners = EventBus.listenerCount("gamestate")
    const effects = [new PoisonAttack(game, 32, 48), new PoisonHit(game, 32, 48), new PoisonHit(game, 32, 48)]
    expect(scene.snapshot().lights).toBe(1)
    expect(scene.snapshot().colliders).toBe(0)
    if (reason === "idle") EventBus.emit("gamestate", "idle")
    else for (const fx of effects) reason === "destroy" ? fx.destroy(true) : fx.emit(reason)
    expect(effects.every(fx => !fx.active && fx.lifecycle.isReleased)).toBe(true)
    expect(EventBus.listenerCount("gamestate")).toBe(listeners)
    expect(scene.snapshot()).toEqual(initial)
    graphicsQuality.dispose()
})

it("keeps sprites visible when light slots run out or are revoked", () => {
    const { game, scene, graphicsQuality } = setup()
    const initial = scene.snapshot()
    graphicsQuality.setPreset("normal")
    const count = graphicsQuality.profile.lights.maxDynamicLights
    const effects = Array.from({ length: count + 1 }, () => new PoisonAttack(game, 40, 40))
    expect(scene.snapshot().lights).toBe(count)
    graphicsQuality.setPreset("low")
    expect(effects.every(fx => fx.active && fx.visible && !fx.light && !fx.lightTween)).toBe(true)
    EventBus.emit("gamestate", "idle")
    expect(scene.snapshot()).toEqual(initial)
    graphicsQuality.dispose()
})

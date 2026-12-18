import { expect, it, vi, afterEach } from "vitest"
import { FakeScene, FakeSprite } from "../support/fakePhaser"
import { installAnimationClock } from "../support/phaserAnimationClock"
import { Game } from "../../src/game/scenes/Game"
import { MagicShieldFx } from "../../src/game/fx/MagicShieldFx"
import { EventBus } from "../../src/game/tools/EventBus"

vi.mock("phaser", async () => (await import("../support/fakePhaser")).fakePhaserModule)
vi.mock("../../src/game/tools/EventBus", async () => ({ EventBus: new (await import("../support/fakePhaser")).FakeEmitter() }))

afterEach(() => {
    EventBus.emit("gamestate", "idle")
    vi.restoreAllMocks()
})

it.each([1, 2])("runs the authored animation once at %dx scene speed", speed => {
    const scene = new FakeScene()
    const game = scene as unknown as Game
    const fx = new MagicShieldFx(game, 40, 80, .4)
    const sprite = fx as unknown as FakeSprite
    const anim = game.anims.get(sprite.playing!)
    const clock = installAnimationClock(sprite, [{key: anim.key, frames: anim.frames.length, frameRate: anim.frameRate, repeat: anim.repeat}])
    Object.assign(game, { anims: clock.state.animationManager, children: { list: [fx] } })
    clock.state.play(anim.key)
    Game.prototype.setGameSpeed.call(game, speed)
    const clip = scene.textures.get(fx.sprite)!.customData.clips.play
    const duration = 1000 * clip.count / clip.fps / speed
    while (fx.active && clock.now < duration + 2) clock.step(1)
    expect(Math.abs(clock.now - duration)).toBeLessThanOrEqual(1)
    expect(fx.lifecycle.isReleased).toBe(true)
})

it("combines a caller's scale with the density of the source frames", () => {
    const scene = new FakeScene()
    const atlas = scene.textures.get("magic_shield")!
    atlas.customData.meta.resolution = 2
    vi.spyOn(scene.textures, "get").mockReturnValue(atlas)
    const fx = new MagicShieldFx(scene as unknown as Game, 20, 50, .4)
    expect([fx.scaleX, fx.scaleY]).toEqual([.2, .2])
})

it.each(["animationstop", "animationcomplete", "destroy", "idle"])("releases independent activations on %s", reason => {
    const scene = new FakeScene()
    const initial = scene.snapshot()
    const listeners = EventBus.listenerCount("gamestate")
    const random = vi.spyOn(Math, 'random')
    const gameplay = vi.spyOn(Phaser.Math.RND, "between")
    const effects = [.3,.4,.68].map(scale => {
        const fx = new MagicShieldFx(scene as unknown as Game, 60, 72, scale)
        expect(fx).toMatchObject({ x: 60, y: 72, depth: 1, scaleX: scale, scaleY: scale })
        return fx
    })
    expect(random).not.toHaveBeenCalled()
    expect(gameplay).not.toHaveBeenCalled()
    expect(scene.anims.createCalls).toBe(1)
    expect(scene.snapshot()).toEqual(initial)
    effects[0].emit('animationstop')
    expect(effects.slice(1).every(fx => fx.active)).toBe(true)
    if (reason === 'idle') EventBus.emit('gamestate', 'idle')
    else for (const fx of effects.slice(1)) reason === 'destroy' ? fx.destroy(true) : fx.emit(reason)
    expect(effects.every(fx => !fx.active && fx.lifecycle.isReleased)).toBe(true)
    expect(EventBus.listenerCount('gamestate')).toBe(listeners)
    expect(scene.snapshot()).toEqual(initial)
})

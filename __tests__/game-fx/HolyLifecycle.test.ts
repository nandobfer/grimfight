import { afterEach, expect, it, vi } from "vitest"
import { FakeEmitter, FakeScene, FakeSprite } from "../support/fakePhaser"
import { installAnimationClock } from "../support/phaserAnimationClock"
import { GraphicsQualityController } from "../../src/game/systems/Graphics/GraphicsQualityController"
import { Game } from "../../src/game/scenes/Game"
import { HolyHeal } from "../../src/game/fx/HolyHeal"
import { Holybolt } from "../../src/game/objects/Projectile/Holybolt"
import type { Creature } from "../../src/game/creature/Creature"
import { EventBus } from "../../src/game/tools/EventBus"
vi.mock("phaser", async () => (await import("../support/fakePhaser")).fakePhaserModule)
vi.mock("../../src/game/tools/EventBus", async () => ({ EventBus: new (await import("../support/fakePhaser")).FakeEmitter() }))
afterEach(() => {
    EventBus.emit("gamestate", "idle")
    vi.restoreAllMocks()
})

it.each([1, 2])("restarts with no pending flight or blessing resources at %dx", (speed) => {
    const owner = { getEnemyTeam: () => ({ minions: {} }) } as unknown as Creature
    const listeners = EventBus.listenerCount("gamestate")
    const random = vi.spyOn(Phaser.Math.RND, "between")
    const first = new FakeScene()
    for (const scene of [first, new FakeScene()]) {
        Object.assign(scene, { anims: first.anims })
        scene.setGameSpeed(speed)
        const baseline = scene.snapshot()
        const game = scene as unknown as Game
        const bolt = new Holybolt(game, 0, 0, owner).fireAtAngle(0, 0, 0)
        const heal = new HolyHeal(game, 0, 0)
        scene.frame(16)
        expect(bolt.active && heal.active).toBe(true)
        expect(scene.snapshot().colliders).toBeGreaterThan(0)
        if (scene === first) {
            bolt.destroy(true)
            heal.destroy(true)
        } else EventBus.emit("gamestate", "idle")
        expect(scene.snapshot()).toEqual(baseline)
        expect(EventBus.listenerCount("gamestate")).toBe(listeners)
    }
    expect(first.anims.createCalls).toBe(2)
    expect(random).not.toHaveBeenCalled()
})

it.each([1, 2])("completes once with scene speed %dx", (speed) => {
    const scene = new FakeScene(),
        game = scene as unknown as Game
    const initial = scene.snapshot()
    const fx = new HolyHeal(game, 40, 80)
    const sprite = fx as unknown as FakeSprite
    const anim = game.anims.get(sprite.playing!)
    expect([anim.frames.length, anim.frameRate, anim.repeat]).toEqual([11, 15, 0])
    const clock = installAnimationClock(sprite, [
        { key: anim.key, frames: anim.frames.length, frameRate: anim.frameRate, repeat: anim.repeat },
    ])
    Object.assign(game, { anims: clock.state.animationManager, children: { list: [fx] } })
    clock.state.play(anim.key)
    Game.prototype.setGameSpeed.call(game, speed)
    const duration = (1000 * anim.frames.length) / anim.frameRate / speed
    while (fx.active && clock.now < duration + 2) clock.step(1)
    expect(Math.abs(clock.now - duration)).toBeLessThanOrEqual(1)
    expect(fx.lifecycle.isReleased).toBe(true)
    expect(scene.snapshot()).toEqual(initial)
})

it.each(["animationstop", "destroy", "idle", "revoke"])("releases overlapping blessings on %s", (reason) => {
    const scene = new FakeScene()
    const quality = new GraphicsQualityController({
        capabilities: { webgl: true },
        bus: new FakeEmitter(),
        lights: { add: () => scene.lights.addLight(), remove: (l) => scene.lights.removeLight(l as never) },
    })
    Object.assign(scene, { graphicsQuality: quality })
    quality.setPreset("high")
    quality.lightBudget.setLimit(1)
    const baseline = scene.snapshot(),
        listeners = EventBus.listenerCount("gamestate")
    const rng = vi.spyOn(Math, "random")
    const gameplay = vi.spyOn(Phaser.Math.RND, "between")
    const effects = [undefined, 0.7, 0.5].map((scale) => new HolyHeal(scene as unknown as Game, 10, 20, scale))
    expect(rng).not.toHaveBeenCalled()
    expect(gameplay).not.toHaveBeenCalled()
    const resolution = scene.textures.get("holy_beam")!.customData.meta.resolution
    expect(effects.map((f) => f.scaleX * resolution)).toEqual([0.5, 0.7, 0.5])
    expect(scene.snapshot().lights).toBe(1)
    if (reason === "revoke") {
        quality.setPreset("low")
        expect(effects.every((f) => f.active && !f.light && !f.lightTween)).toBe(true)
    }
    if (reason === "idle" || reason === "revoke") EventBus.emit("gamestate", "idle")
    else for (const fx of effects) reason === "destroy" ? fx.destroy(true) : fx.emit(reason)
    expect(effects.every((f) => !f.active && f.lifecycle.isReleased)).toBe(true)
    for (const fx of effects) fx.destroy(true)
    expect(scene.snapshot()).toEqual(baseline)
    expect(EventBus.listenerCount("gamestate")).toBe(listeners)
    quality.dispose()
})

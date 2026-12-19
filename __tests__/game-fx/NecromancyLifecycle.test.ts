import { afterEach, expect, it, vi } from "vitest"
import { clips } from "../../docs/evidence/gri-118/before-canvas-controlled.json"
import { FakeScene, FakeSprite } from "../support/fakePhaser"
import { installAnimationClock } from "../support/phaserAnimationClock"
import { Game } from "../../src/game/scenes/Game"
import type { Creature } from "../../src/game/creature/Creature"
import { DarkSlashFx } from "../../src/game/fx/DarkSlashFx"
import { MagicCircleFx } from "../../src/game/fx/MagicCircleFx"
import { GraphicsQualityController } from "../../src/game/systems/Graphics/GraphicsQualityController"
import { EventBus } from "../../src/game/tools/EventBus"

vi.mock("phaser", async () => (await import("../support/fakePhaser")).fakePhaserModule)
vi.mock("../../src/game/tools/EventBus", async () => ({ EventBus: new (await import("../support/fakePhaser")).FakeEmitter() }))
afterEach(() => {
    EventBus.emit("gamestate", "idle")
    vi.restoreAllMocks()
})

function setup() {
    const scene = new FakeScene(),
        game = scene as unknown as Game
    const target = new FakeSprite(scene, 40, 80) as unknown as Creature
    return { scene, game, target, slash: () => new DarkSlashFx(target), circle: () => new MagicCircleFx(game, 40, 80) }
}

it.each([
    ["slash", clips.dark_slash.ms],
    ["circle", clips.magic_circle2.ms],
] as const)("plays %s for the legacy duration at scene speed, including a mid-clip change", (kind, duration) => {
    for (const speed of [1, 2, "switch"]) {
        const fixture = setup(),
            { game } = fixture
        const fx = fixture[kind](),
            sprite = fx as unknown as FakeSprite
        const anim = game.anims.get(sprite.playing!)
        const clock = installAnimationClock(sprite, [
            { key: anim.key, frames: anim.frames.length, frameRate: anim.frameRate, repeat: anim.repeat },
        ])
        Object.assign(game, { anims: clock.state.animationManager, children: { list: [fx] } })
        clock.state.play(anim.key)
        Game.prototype.setGameSpeed.call(game, speed === 2 ? 2 : 1)
        const expected = speed === "switch" ? 100 + (duration - 100) / 2 : duration / Number(speed)
        while (fx.active && clock.now < expected + 3) {
            if (speed === "switch" && clock.now === 100) Game.prototype.setGameSpeed.call(game, 2)
            clock.step(1)
        }
        expect(Math.abs(clock.now - expected)).toBeLessThanOrEqual(1)
        expect(fx.lifecycle.isReleased).toBe(true)
    }
})

it.each(["animationcomplete", "animationstop", "destroy", "idle"])("cleans independent instances on %s", (end) => {
    const { scene, target, slash, circle } = setup()
    const snapshot = scene.snapshot(),
        listeners = EventBus.listenerCount("gamestate")
    const random = vi.spyOn(Math, "random"),
        gameplay = vi.spyOn(Phaser.Math.RND, "between")
    const origin = vi.spyOn(FakeSprite.prototype, "setOrigin")
    const cut = slash(),
        seal = circle(),
        another = slash()
    expect(random).not.toHaveBeenCalled()
    expect(gameplay).not.toHaveBeenCalled()
    expect(origin.mock.calls).toEqual([
        [0.5, 0.75],
        [0.5, 0.5],
        [0.5, 0.75],
    ])
    expect(scene.anims.createCalls).toBe(2)
    another.emit("animationstop")
    target.emit("move", { x: 12, y: 34 })
    expect(cut).toMatchObject({ active: true, x: 12, y: 34, scaleX: 0.4, depth: 1 })
    expect(seal).toMatchObject({ active: true, x: 40, y: 80, scaleX: 0.5, depth: 1 })
    expect(cut.light).toBeUndefined()
    expect(seal.light).toBeDefined()
    if (end === "idle") EventBus.emit("gamestate", "idle")
    else for (const fx of [cut, seal]) end === "destroy" ? fx.destroy(true) : fx.emit(end)
    expect([cut, seal, another].every((fx) => !fx.active && fx.lifecycle.isReleased)).toBe(true)
    expect(target.listenerCount("move")).toBe(0)
    expect(EventBus.listenerCount("gamestate")).toBe(listeners)
    expect(scene.snapshot()).toEqual(snapshot)
})

it("continues the seal with a revoked or exhausted light budget", () => {
    const { scene, game, circle } = setup()
    const quality = new GraphicsQualityController({
        capabilities: { webgl: true },
        bus: EventBus,
        lights: {
            add: () => scene.lights.addLight(),
            remove: (light) => scene.lights.removeLight(light),
        },
    })
    Object.assign(game, { graphicsQuality: quality })
    quality.setPreset("high")
    const first = circle()
    expect(first.lightTween).toBeDefined()
    quality.lightBudget.setLimit(0)
    for (const fx of [first, circle()]) {
        expect(fx.active).toBe(true)
        expect(fx.light).toBeUndefined()
        expect(fx.lightTween).toBeUndefined()
        fx.destroy(true)
    }
    expect(scene.snapshot()).toMatchObject({ lights: 0, tweens: 0 })
    quality.dispose()
})

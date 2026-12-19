import { EventEmitter } from "node:events"
import { createRequire } from "node:module"
import { expect, it, vi } from "vitest"
import { Game } from "../../src/game/scenes/Game"
import type { Creature } from "../../src/game/creature/Creature"
import { SlimeSplitSplashFx } from "../../src/game/fx/SlimeSplitSplashFx"
import { fxTextures } from "../support/fxTextures"
import { CombatClock } from "../../src/game/systems/CombatClock"
import { BattleTimer } from "../../src/game/systems/BattleTimer"

const runtime = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    const stub = createPhaserRuntimeStub()
    Object.assign(globalThis, { Phaser: stub })
    return stub
})
vi.mock(
    "phaser",
    () =>
        new Proxy(
            { __esModule: true },
            {
                get: (target, key) => (key === "default" ? runtime : key in target ? Reflect.get(target, key) : runtime[key]),
                has: () => true,
            },
        ),
)

const load = createRequire(import.meta.url)
const PhaserEvents: typeof Phaser.Events.EventEmitter = load("phaser/src/events/EventEmitter")
const Manager: typeof Phaser.Animations.AnimationManager = load("phaser/src/animations/AnimationManager")
const State: typeof Phaser.Animations.AnimationState = load("phaser/src/animations/AnimationState")
const step = 1000 / 60
const tolerance = step * 1.01

function setup() {
    const events = new EventEmitter()
    const textures = { ...fxTextures, getFrame: (key: string, name: string) => ({ texture: { key }, name }) }
    const game = { events: new PhaserEvents(), textures }
    const anims = new Manager(game as unknown as Phaser.Game)
    game.events.emit("boot")
    const scene = Object.create(Game.prototype) as Game
    Object.assign(scene, {
        events,
        textures,
        anims,
        sys: { anims },
        time: {},
        tweens: {},
        children: { list: [] },
        combatClock: new CombatClock(),
        battleTimer: new BattleTimer(),
        grid: { worldToCell: () => ({ row: 2 }) },
        perRoundFx: { add: vi.fn() },
        add: {
            sprite(x: number, y: number, key: string) {
                const sprite = new AnimatedSprite(scene, x, y, key)
                sprite.once("destroy", () => sprite.anims.destroy())
                return sprite
            },
        },
    })
    const owner = new Phaser.GameObjects.Sprite(scene, 50, 80, "slime") as Creature
    return { scene, owner, events }
}

// Only the display object is stubbed. Phaser owns clip selection, timing and events.
class AnimatedSprite extends Phaser.GameObjects.Sprite {
    override isCropped = false
    override anims = new State(this)
    override play(key: string) {
        this.anims.play(key)
        return this
    }
}

it.each(["stop", "destroy", "idle", "shutdown", "death"])("releases exactly once on %s", (reason) => {
    const { owner, events } = setup()
    const fx = SlimeSplitSplashFx.play(owner, 90)
    if (!fx) throw new Error("Expected a splash with the committed atlas")
    const done = vi.fn()
    fx.on("destroy", done)
    if (reason === "stop") fx.anims.stop()
    if (reason === "destroy") fx.destroy()
    if (reason === "idle") events.emit("gamestate", "idle")
    if (reason === "shutdown") events.emit("shutdown")
    if (reason === "death") owner.emit("died")
    expect(fx.active).toBe(false)
    expect(events.eventNames()).toEqual([])
    expect(owner.listenerCount("died")).toBe(0)
    events.emit("shutdown")
    expect(done).toHaveBeenCalledOnce()
})

it.each([
    [1, 1],
    [2, 2],
    [1, 2],
])("uses scene speed %i → %i through completion", (initial, next) => {
    const { scene, owner, events } = setup()
    const clip = fxTextures.get("fx-slime-split-splash")!.customData.clips.play
    const duration = (1000 * clip.count) / clip.fps
    scene.setManualGameSpeed(initial)
    const fx = SlimeSplitSplashFx.play(owner, 90)
    if (!fx) throw new Error("Expected a splash with the committed atlas")
    let elapsed = 0
    const change = 15 * step
    const expected = change + (duration - initial * change) / next
    for (let i = 0; fx.active && elapsed < duration * 2; i++) {
        if (i === 15) scene.setManualGameSpeed(next)
        elapsed += step
        fx.anims.update(elapsed, step)
    }
    expect(fx.active).toBe(false)
    expect(Math.abs(elapsed - expected)).toBeLessThan(tolerance)
    expect(events.eventNames()).toEqual([])
})

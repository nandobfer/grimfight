import { EventEmitter } from "node:events"
import { expect, it, vi } from "vitest"
import { AntonioInfestationFx } from "../../src/game/fx/AntonioInfestationFx"
import { AntonioAntlingFx } from "../../src/game/fx/AntonioAntlingFx"
import type { Game } from "../../src/game/scenes/Game"
import type { Creature } from "../../src/game/creature/Creature"
import { FakeAnimationManager } from "../support/fakeAnimationManager"
import { createPhaserRuntimeStub } from "../support/phaserRuntimeStub"
import { fxTextures } from "../support/fxTextures"
import { GraphicsQualityController } from "../../src/game/systems/Graphics/GraphicsQualityController"

function setup() {
    const runtime = createPhaserRuntimeStub() as unknown as typeof Phaser
    const sprites: Phaser.GameObjects.Sprite[] = []
    const events = new EventEmitter()
    const scene = {
        events,
        textures: fxTextures,
        anims: new FakeAnimationManager(),
        perRoundFx: { add: vi.fn() },
        add: {
            sprite(x: number, y: number) {
                const sprite = new runtime.GameObjects.Sprite(scene, x, y, "")
                sprite.play = vi.fn().mockReturnValue(sprite)
                sprites.push(sprite)
                return sprite
            },
        },
    } as unknown as Game
    const host = { x: 100, y: 120, scaleX: 1, depth: 120 } as Creature
    return { host, scene, sprites, events }
}

it("attaches once after physics and freezes each split at the consumed position", () => {
    const { host, scene, sprites, events } = setup()
    const fx = new AntonioInfestationFx(scene)
    fx.show(host, 1)
    const [first] = sprites,
        dx = first.x - host.x,
        dy = first.y - host.y
    fx.show(host, 20)
    expect(sprites).toHaveLength(8)
    expect(first.x).toBe(host.x + dx)
    host.x += 50
    host.y -= 10
    host.scaleX = 2
    host.depth += 30
    events.emit("postupdate")
    expect([first.x, first.y]).toEqual([host.x + dx * 2, host.y + dy * 2])
    expect(first.depth).toBeGreaterThan(host.depth)
    expect(sprites.every((s) => Math.abs(s.x - host.x) > 10)).toBe(true)
    const positions = sprites.map((s) => [s.x, s.y])
    fx.remove(host, true)
    host.x += 100
    events.emit("postupdate")
    expect(sprites.slice(8).map((s) => [s.x, s.y])).toEqual(positions)
    sprites[8].emit("animationcomplete")
    sprites[9].emit("animationstop")
    expect(sprites.slice(0, 10).some((s) => s.active)).toBe(false)
    events.emit("gamestate", "idle")
    fx.destroy()
    expect(sprites.every((s) => !s.active)).toBe(true)
    expect(events.eventNames()).toEqual([])
})

it("trims active bursts per host on downgrade and never replays them on upgrade", () => {
    const { host, scene, sprites, events } = setup()
    const quality = new GraphicsQualityController({
        bus: events, capabilities: { webgl: false }, lights: { add: vi.fn(), remove: vi.fn() },
    })
    Object.assign(scene, { graphicsQuality: quality })
    quality.setPreset("high")
    const fx = new AntonioInfestationFx(scene)
    const burst = () => {
        fx.show(host, 20)
        const start = sprites.length
        fx.remove(host, true)
        return sprites.slice(start)
    }
    const first = burst(), second = burst()
    expect(first).toHaveLength(8)
    quality.setPreset("low")
    const remaining = first.filter((s) => s.active)
    expect(remaining.length).toBeGreaterThan(0)
    expect(remaining.length).toBeLessThan(first.length)
    expect(second.filter((s) => s.active)).toHaveLength(remaining.length)
    expect(burst()).toHaveLength(remaining.length)
    const count = sprites.length
    quality.setPreset("high")
    expect(sprites).toHaveLength(count)
    expect(burst()).toHaveLength(first.length)
    fx.destroy()
    expect(quality.consumerCount).toBe(0)
    expect(sprites.every((s) => !s.active)).toBe(true)
    quality.dispose()
})

it("shares the gait clip with different phases and follows the logical angle without scene hooks", () => {
    const { scene, sprites, events } = setup()
    const ants = [0, 1].map((i) => new AntonioAntlingFx(scene, 0, 0, 0, 1, i))
    expect(vi.mocked(sprites[0].play).mock.calls).not.toEqual(vi.mocked(sprites[1].play).mock.calls)
    ants[1].update(3, 7, Math.PI)
    expect([sprites[1].x, sprites[1].y, sprites[1].rotation]).toEqual([3, 7, Math.PI])
    ants.forEach((a) => a.destroy())
    expect(events.eventNames()).toEqual([])
})

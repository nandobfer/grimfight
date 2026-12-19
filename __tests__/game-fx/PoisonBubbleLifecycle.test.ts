import { expect, it, vi } from "vitest"
import { FakeScene, FakeSprite } from "../support/fakePhaser"
import type { Game } from "../../src/game/scenes/Game"
import type { Creature } from "../../src/game/creature/Creature"
import { GraphicsQualityController } from "../../src/game/systems/Graphics/GraphicsQualityController"
import { scaleParticleQuantity } from "../../src/game/systems/Graphics/GraphicsQuality"
import { FakeEmitter } from "../support/fakePhaser"
vi.mock("phaser", async () => (await import("../support/fakePhaser")).fakePhaserModule)
vi.mock("../../src/game/tools/EventBus", async () => ({ EventBus: new (await import("../support/fakePhaser")).FakeEmitter() }))
const { EventBus } = await import("../../src/game/tools/EventBus")
const { PoisonBubble } = await import("../../src/game/objects/Projectile/PoisonBubble")
const { PoisonBubbleBurstFx } = await import("../../src/game/fx/PoisonBubbleBurstFx")

function setup() {
    const scene = new FakeScene()
    const sprites: FakeSprite[] = []
    const graphicsQuality = new GraphicsQualityController({
        capabilities: { webgl: true },
        bus: new FakeEmitter(),
        lights: { add: () => scene.lights.addLight(), remove: (l) => scene.lights.removeLight(l as never) },
    })
    Object.assign(scene, { graphicsQuality, textures: { ...scene.textures, exists: () => true } })
    Object.assign(scene.add, {
        sprite: (x: number, y: number, key: string) => {
            const sprite = new FakeSprite(scene, x, y, key)
            sprites.push(sprite)
            return sprite
        },
    })
    return { scene, game: scene as unknown as Game, sprites, graphicsQuality }
}

it.each(["animationcomplete", "animationstop", "shutdown", "idle", "destroy", "render", "clear"])("releases burst on %s", (reason) => {
    const { scene, game, sprites, graphicsQuality } = setup()
    const listeners = EventBus.listenerCount("gamestate")
    new PoisonBubbleBurstFx(game, 32, 40)
    const [burst] = sprites
    expect(scene.snapshot().colliders).toBe(0)
    if (reason === "render" || reason === "clear") {
        Object.assign(scene, { roundFlow: { isEnding: true } })
        EventBus.emit("gamestate", "idle")
        expect(burst.active).toBe(true)
        if (reason === "render") scene.events.emit("render")
        else scene.perRoundFx.clear(true, true)
    } else if (reason === "idle") EventBus.emit("gamestate", "idle")
    else if (reason === "shutdown") scene.events.emit("shutdown")
    else if (reason === "destroy") burst.destroy()
    else burst.emit(reason)
    expect(burst.active).toBe(false)
    expect(scene.events.listenerCount("render") + scene.events.listenerCount("shutdown")).toBe(0)
    expect(EventBus.listenerCount("gamestate")).toBe(listeners)
    graphicsQuality.dispose()
})

it.each(["wall", "destroy", "timeout", "idle"])("recycles trail and releases flight on %s", (reason) => {
    const { scene, game, sprites, graphicsQuality } = setup()
    graphicsQuality.setPreset("high")
    const shot = new PoisonBubble(game, 0, 0, { getEnemyTeam: () => ({}) } as Creature, "Poison Nova").fireAtAngle(0, 0, 0)
    const activeDrops = () => sprites.filter((sprite) => sprite.texture === "fx-poison-bubble-trail" && sprite.active).length
    let limit = 0
    for (let i = 1; i <= 50; i++) {
        Object.assign(shot.body, { center: { x: 13 + i * 15, y: 13 } })
        scene.events.emit("postupdate")
        if (i === 30) {
            const high = activeDrops()
            graphicsQuality.setPreset("low")
            limit = scaleParticleQuantity(high, graphicsQuality.profile)
            expect(high).toBeGreaterThan(limit)
            scene.events.emit("postupdate") // The preset also applies while stationary.
            expect(activeDrops()).toBeLessThanOrEqual(limit)
        }
        if (i > 30) expect(activeDrops()).toBeLessThanOrEqual(limit)
    }
    expect(sprites.length).toBeGreaterThan(1)
    expect(sprites.length).toBeLessThanOrEqual(5)
    expect(scene.snapshot().lights).toBe(0)
    const flight = sprites.slice()
    if (reason === "wall") shot.onHitWall()
    if (reason === "destroy") shot.destroy()
    if (reason === "timeout") scene.time.advance(60000)
    if (reason === "idle") EventBus.emit("gamestate", "idle")
    shot.onHitWall()
    expect(sprites.length - flight.length).toBe(reason === "wall" ? 1 : 0)
    expect(flight.every((sprite) => !sprite.active)).toBe(true)
    expect(scene.events.listenerCount("postupdate")).toBe(0)
    expect(scene.snapshot().colliders).toBe(0)
    EventBus.emit("gamestate", "idle")
    graphicsQuality.dispose()
})

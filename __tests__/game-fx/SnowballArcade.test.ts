import { createRequire } from "node:module"
import { expect, it, vi } from "vitest"
import atlas from "../../public/assets/particles/rig/snowball.json"
import type { Creature } from "../../src/game/creature/Creature"
import type { Game } from "../../src/game/scenes/Game"
import { Snowball } from "../../src/game/objects/Projectile/Snowball"

vi.mock("phaser", async () => {
    const load = (await import("node:module")).createRequire(import.meta.url)
    vi.stubGlobal("importScripts", () => {})
    try {
        const Sprite = load("phaser/src/physics/arcade/ArcadeSprite.js")
        return { default: { Physics: { Arcade: { Sprite } } }, Events: load("phaser/src/events") }
    } finally {
        vi.unstubAllGlobals()
    }
})

const require = createRequire(import.meta.url)
const World = require("phaser/src/physics/arcade/World.js") as typeof Phaser.Physics.Arcade.World
const Zone = require("phaser/src/gameobjects/zone/Zone.js") as typeof Phaser.GameObjects.Zone
const Sprite = require("phaser/src/gameobjects/sprite/Sprite.js") as typeof Phaser.GameObjects.Sprite
const Texture = require("phaser/src/textures/Texture.js") as typeof Phaser.Textures.Texture
const AnimationManager = require("phaser/src/animations/AnimationManager.js") as typeof Phaser.Animations.AnimationManager
const Emitter = require("phaser/src/events/EventEmitter.js") as typeof Phaser.Events.EventEmitter

// The invisible generated texture and the trimmed atlas must be distinct in this scene.
function setup() {
    const manager = {} as Phaser.Textures.TextureManager
    const core = new Texture(manager, "snowball-projectile-hitbox", [])
    core.source.push({ width: 16, height: 16 } as Phaser.Textures.TextureSource)
    core.add("__BASE", 0, 0, 0, 16, 16)
    const texture = new Texture(manager, "fx-snowball", [])
    texture.source.push({ width: atlas.meta.size.w, height: atlas.meta.size.h } as Phaser.Textures.TextureSource)
    require("phaser/src/textures/parsers/JSONHash.js")(texture, 0, atlas)
    const get = (key: string) => (key === core.key ? core : texture)
    const textures = { get, exists: () => true, getFrame: (key: string, frame: string) => get(key).get(frame) }
    const events = new Emitter()
    const anims = new AnimationManager({ events, textures } as unknown as Phaser.Game)
    events.emit("boot")
    let ball!: Phaser.GameObjects.Sprite
    const scene = {
        state: "fighting",
        events,
        textures,
        anims,
        sys: { textures, anims, scale: { width: 768, height: 768 }, queueDepthSort() {}, updateList: { remove() {} } },
        add: { existing() {}, sprite: (x: number, y: number, key: string, frame: string) => (ball = new Sprite(scene, x, y, key, frame)) },
    } as unknown as Game
    const world = new World(scene, {})
    Object.assign(scene, {
        physics: {
            add: { existing: (s: Snowball) => world.enable(s), collider() {}, overlap() {} },
            velocityFromRotation: (a: number, s: number, v: Phaser.Math.Vector2) => v.setToPolar(a, s),
        },
    })
    const owner = { getEnemyTeam: () => ({}) } as unknown as Creature
    const shot = new Snowball(scene, 320, 320, owner)
    const probe = new Zone(scene, 0, 0, 1, 1)
    world.enable(probe)
    return { world, events, shot, probe, ball }
}

it.each([0, 1, 2, 3, 4, 5, 6, 7])("preserves the legacy circle and heading throughout octant %i", (octant) => {
    const { world, events, shot, probe, ball } = setup()
    const angle = (octant * Math.PI) / 4,
        delta = 1000 / 60
    shot.fireAtAngle(angle, 320, 320)
    const seen = new Set<string>()
    try {
        for (let i = 1; i <= Math.ceil(atlas.clips.play.duration / delta) + 1; i++) {
            ball.preUpdate(i * delta, delta)
            world.update(i * delta, delta)
            world.postUpdate()
            events.emit("postupdate")
            seen.add(ball.frame.name)
            expect(shot.body.radius).toBe(6)
            expect(shot.body.center.x).toBeCloseTo(shot.x - 2, 7)
            expect(shot.body.center.y).toBeCloseTo(shot.y - 2, 7)
            expect(shot.body.velocity.length()).toBeCloseTo(shot.speed)
            expect([ball.x, ball.y, ball.originX, ball.originY]).toEqual([shot.x, shot.y, 0.75, 0.5])
            expect(Math.cos(ball.rotation - angle)).toBeCloseTo(1)
            for (const d of [6.49, 6.51, -6.49, -6.51]) {
                probe.body!.reset(shot.x - 2 + d, shot.y - 2)
                expect(world.overlap(shot, probe)).toBe(Math.abs(d) < 6.5)
            }
        }
        expect(seen).toEqual(new Set(atlas.animations.play))
        shot.body.velocity.set(0, -1)
        events.emit("postupdate")
        expect(ball.rotation).toBeCloseTo(-Math.PI / 2)
    } finally {
        shot.destroy()
        probe.destroy()
        world.destroy()
    }
    expect(ball.active).toBe(false)
    expect(events.listenerCount("postupdate")).toBe(0)
})

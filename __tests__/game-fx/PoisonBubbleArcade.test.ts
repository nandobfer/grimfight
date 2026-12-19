import { createRequire } from "node:module"
import { readFileSync } from "node:fs"
import { expect, it, vi } from "vitest"
import atlas from "../../public/assets/particles/rig/poison-bubble.json"
import trail from "../../public/assets/particles/rig/poison-bubble-trail.json"
import burst from "../../public/assets/particles/rig/poison-bubble-burst.json"
import type { Creature } from "../../src/game/creature/Creature"
import type { Game } from "../../src/game/scenes/Game"
import { PoisonBubble } from "../../src/game/objects/Projectile/PoisonBubble"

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
it("keeps visual variation independent of combat randomness and damage", () => {
    for (const file of ["fx/PoisonBubbleFx", "fx/PoisonBubbleBurstFx", "objects/Projectile/PoisonBubble"]) {
        const source = readFileSync(`src/game/${file}.ts`, "utf8")
        expect(source).not.toMatch(/Math\.(RND|random|FloatBetween|Between)|takeDamage\(/)
        if (file.startsWith("fx/")) expect(source).not.toMatch(/\.tick\(|\bDot\b|calculateDamage|\.overlap\(/)
    }
})

it("follows a velocity deflection without moving emitted drops", () => {
    const { world, events, shot, sprites, probe } = setup()
    shot.fireAtAngle(0, 320, 320)
    const step = () => {
        world.update(0, 1000 / 60)
        world.postUpdate()
        events.emit("postupdate")
    }
    try {
        for (let i = 0; i < 6; i++) step()
        const bead = sprites[1]
        expect([bead.x, bead.y]).toEqual([348, 333])
        shot.setVelocity(0, shot.speed)
        for (let i = 0; i < 6; i++) step()
        expect([bead.x, bead.y]).toEqual([348, 333])
        expect([sprites[2].x, sprites[2].y]).toEqual([348, 348])
        expect(sprites[0].rotation).toBeCloseTo(Math.PI / 2)
    } finally {
        shot.destroy()
        probe.destroy()
        world.destroy()
    }
})
const World = require("phaser/src/physics/arcade/World.js") as typeof Phaser.Physics.Arcade.World
const Zone = require("phaser/src/gameobjects/zone/Zone.js") as typeof Phaser.GameObjects.Zone
const Sprite = require("phaser/src/gameobjects/sprite/Sprite.js") as typeof Phaser.GameObjects.Sprite
const Texture = require("phaser/src/textures/Texture.js") as typeof Phaser.Textures.Texture
const AnimationManager = require("phaser/src/animations/AnimationManager.js") as typeof Phaser.Animations.AnimationManager
const Emitter = require("phaser/src/events/EventEmitter.js") as typeof Phaser.Events.EventEmitter

// The invisible generated texture and the trimmed atlas must be distinct in this scene.
function setup(withWall = false) {
    const manager = {} as Phaser.Textures.TextureManager
    const core = new Texture(manager, "poison-bubble-hitbox", [])
    core.source.push({ width: 16, height: 16 } as Phaser.Textures.TextureSource)
    core.add("__BASE", 0, 0, 0, 16, 16)
    const pages = new Map([[core.key, core]])
    for (const page of [atlas, trail, burst]) {
        const texture = new Texture(manager, `fx-${page.meta.id}`, [])
        texture.source.push({ width: page.meta.size.w, height: page.meta.size.h } as Phaser.Textures.TextureSource)
        require("phaser/src/textures/parsers/JSONHash.js")(texture, 0, page)
        pages.set(texture.key, texture)
    }
    const get = (key: string) => pages.get(key)!
    const textures = { get, exists: () => true, getFrame: (key: string, frame: string) => get(key).get(frame) }
    const events = new Emitter()
    const anims = new AnimationManager({ events, textures } as unknown as Phaser.Game)
    events.emit("boot")
    const sprites: Phaser.GameObjects.Sprite[] = []
    const scene = {
        state: "fighting",
        events,
        textures,
        anims,
        sys: { textures, anims, scale: { width: 768, height: 768 }, queueDepthSort() {}, updateList: { remove() {} } },
        add: {
            existing() {},
            sprite: (x: number, y: number, key: string, frame: string) => {
                const sprite = new Sprite(scene, x, y, key, frame)
                sprites.push(sprite)
                return sprite
            },
        },
    } as unknown as Game
    const world = new World(scene, {})
    const wall = withWall ? new Zone(scene, 410, 333, 20, 100) : undefined
    if (wall) world.enable(wall, 1) // Arcade STATIC_BODY
    const contacts: [number, number][] = []
    const bursts: Phaser.GameObjects.Sprite[] = []
    Object.assign(scene, {
        walls: wall,
        perRoundFx: { add: (sprite: Phaser.GameObjects.Sprite) => bursts.push(sprite) },
        physics: {
            add: {
                existing: (s: PoisonBubble) => world.enable(s),
                collider: (s: PoisonBubble, obstacle: Phaser.GameObjects.Zone, callback: () => void) =>
                    obstacle && world.addCollider(s, obstacle, () => {
                        contacts.push([s.body.center.x, s.body.center.y])
                        callback()
                    }),
                overlap() {},
            },
            velocityFromRotation: (a: number, s: number, v: Phaser.Math.Vector2) => v.setToPolar(a, s),
        },
    })
    const owner = { getEnemyTeam: () => ({}) } as unknown as Creature
    const shot = new PoisonBubble(scene, 320, 320, owner, "Poison Nova")
    const probe = new Zone(scene, 0, 0, 1, 1)
    world.enable(probe)
    return { world, events, shot, probe, sprites, wall, contacts, bursts }
}

it("bursts exactly once at the physical center on a static wall collision", () => {
    const { world, events, shot, probe, sprites, wall, contacts, bursts } = setup(true)
    shot.fireAtAngle(0, 320, 320)
    try {
        const dt = 1000 / 60
        for (let i = 1; i <= 40; i++) {
            world.update(i * dt, dt)
            world.postUpdate()
            events.emit("postupdate")
        }
        expect(contacts).toHaveLength(1)
        expect(bursts).toHaveLength(1)
        expect(bursts[0].texture.key).toBe("fx-poison-bubble-burst")
        expect([bursts[0].x, bursts[0].y]).toEqual(contacts[0])
        expect(shot.active).toBe(false)
        expect(sprites.filter((sprite) => sprite.active)).toEqual(bursts)
        expect(events.listenerCount("postupdate")).toBe(0)
    } finally {
        if (shot.active) shot.destroy()
        for (const sprite of bursts) sprite.destroy()
        wall?.destroy()
        probe.destroy()
        world.destroy()
    }
})

it.each(Array.from({ length: 24 }, (_, i) => i))("preserves the measured circle and heading at angle %i", (index) => {
    const { world, events, shot, probe, sprites } = setup()
    const angle = (index * Math.PI) / 12,
        delta = 1000 / 60
    shot.fireAtAngle(angle, 320, 320)
    const ball = sprites[0]
    const seen = new Set<string>()
    try {
        for (let i = 1; i <= Math.ceil(atlas.clips.play.duration / delta) + 1; i++) {
            sprites.forEach((sprite) => sprite.preUpdate(i * delta, delta))
            world.update(i * delta, delta)
            world.postUpdate()
            events.emit("postupdate")
            seen.add(ball.frame.name)
            expect(shot.body.radius).toBe(21)
            expect(shot.body.center.x).toBeCloseTo(shot.x + 13, 7)
            expect(shot.body.center.y).toBeCloseTo(shot.y + 13, 7)
            expect(shot.body.velocity.length()).toBeCloseTo(shot.speed)
            expect([ball.x, ball.y, ball.originX, ball.originY]).toEqual([shot.body.center.x, shot.body.center.y, 0.5, 0.5])
            expect(Math.cos(ball.rotation - angle)).toBeCloseTo(1)
            for (const d of [21.49, 21.51, -21.49, -21.51]) {
                probe.body!.reset(ball.x + d, ball.y)
                expect(world.overlap(shot, probe)).toBe(Math.abs(d) < 21.5)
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
    expect(sprites.length).toBeGreaterThan(1)
    expect(sprites.every((s) => !s.active)).toBe(true)
    expect(events.listenerCount("postupdate")).toBe(0)
})

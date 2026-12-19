import { createRequire } from "node:module"
import { expect, it, vi } from "vitest"
import atlas from "../../public/assets/particles/rig/dark-cleave.json"
import { Game } from "../../src/game/scenes/Game"
import Phaser from "phaser"
import { CombatClock } from "../../src/game/systems/CombatClock"
import { Robilton } from "../../src/game/creature/classes/Robilton"
import type { Creature } from "../../src/game/creature/Creature"
import { DarkCleave } from "../../src/game/objects/Projectile/DarkCleave"
import { configureDarkCleave } from "../../src/game/fx/DarkCleaveCombatGeometry"

vi.mock("phaser", async () => {
    const { fakePhaserModule } = await import("../support/fakePhaser")
    const load = (await import("node:module")).createRequire(import.meta.url)
    vi.stubGlobal("importScripts", () => {})
    try {
        const real = Object.create(fakePhaserModule.default)
        real.Physics = { Arcade: { Sprite: load("phaser/src/physics/arcade/ArcadeSprite.js"), Group: class {} } }
        return { ...fakePhaserModule, default: real, Events: load("phaser/src/events") }
    } finally {
        vi.unstubAllGlobals()
    }
})

const load = createRequire(import.meta.url)
const World = load("phaser/src/physics/arcade/World.js") as typeof Phaser.Physics.Arcade.World
const Emitter = load("phaser/src/events/EventEmitter.js") as typeof Phaser.Events.EventEmitter
const Texture = load("phaser/src/textures/Texture.js") as typeof Phaser.Textures.Texture
const Manager = load("phaser/src/animations/AnimationManager.js") as typeof Phaser.Animations.AnimationManager

function fixture(angle: number) {
    const texture = new Texture({} as Phaser.Textures.TextureManager, "clover-dark-cleave", [])
    texture.source.push({ width: atlas.meta.size.w, height: atlas.meta.size.h } as Phaser.Textures.TextureSource)
    load("phaser/src/textures/parsers/JSONHash.js")(texture, 0, atlas)
    const textures = { get: () => texture, exists: () => true, getFrame: (_: string, frame: string) => texture.get(frame) }
    const events = new Emitter(),
        anims = new Manager({ events, textures } as unknown as Phaser.Game)
    events.emit("boot")
    const scene = {
        state: "fighting",
        events,
        anims,
        textures,
        time: { delayedCall() {} },
        tweens: {},
        combatClock: new CombatClock(),
        children: { list: [] },
        add: { existing() {} },
        perRoundFx: { add() {} },
        walls: { getChildren: () => [] },
        sys: { textures, anims, scale: { width: 768, height: 768 }, queueDepthSort() {}, updateList: { remove() {} } },
    } as unknown as Game
    const world = new World(scene, {})
    Object.assign(scene, { physics: { world, add: { existing: (p: DarkCleave) => world.enable(p), collider() {}, overlap() {} } } })
    const owner = Object.assign(new Emitter(), { active: true, getEnemyTeam: () => ({ getChildren: () => [] }) }) as unknown as Creature
    const shot = new DarkCleave(scene, owner, { x: 400, y: 400 }, angle, 1)
    scene.children.list.push(shot)
    return { scene, world, shot }
}

it("intersects an external shield at the same step and point as the procedural circle", () => {
    const { shot, world, scene } = fixture(0)
    const reference = new Phaser.Physics.Arcade.Sprite(scene, 400, 400, "clover-dark-cleave", "dark-cleave-0")
    world.enable(reference)
    reference.setScale(1).setDisplayOrigin(35, 40).setCircle(2, 0, 0)
    reference.setVelocity(shot.speed, 0)
    const shield = new Phaser.Physics.Arcade.Sprite(scene, 510, 362, "clover-dark-cleave", "dark-cleave-0")
    world.enable(shield)
    shield.setSize(10, 60, true)
    try {
        let hit = false
        for (let step = 1; step <= 60 && !hit; step++) {
            world.update(step * 1000 / 60, 1000 / 60)
            world.postUpdate()
            hit = world.overlap(reference, shield)
            expect(world.overlap(shot, shield)).toBe(hit)
            expect(shot.x).toBeCloseTo(reference.x)
            expect(shot.body.center.x).toBeCloseTo(reference.body!.center.x)
        }
        expect(hit).toBe(true)
    } finally {
        reference.destroy()
        shield.destroy()
        shot.destroy()
        world.destroy()
    }
})

it.each([0, Math.PI / 2, Math.PI, -Math.PI / 2, Math.PI / 4, (-3 * Math.PI) / 4])(
    "keeps the measured interception circle on every frame at %f",
    (angle) => {
        const rng = vi.spyOn(Phaser.Math.RND, "between")
        const { shot, scene, world } = fixture(angle)
        const frames = new Set<string | number>()
        const dt = 1000 / 60
        try {
            expect(shot.flipX).toBe(false)
            const other = new DarkCleave(scene, shot.owner, { x: 100, y: 100 }, angle, 1)
            expect(other.anims.currentAnim).toBe(shot.anims.currentAnim)
            other.destroy()
            expect(shot.body.velocity.x).toBeCloseTo(Math.cos(angle) * shot.speed)
            expect(shot.body.velocity.y).toBeCloseTo(Math.sin(angle) * shot.speed)
            for (let i = 1; i <= Math.ceil(atlas.clips.play.duration / dt) + 2; i++) {
                shot.preUpdate(i * dt, dt)
                world.update(i * dt, dt)
                world.postUpdate()
                frames.add(shot.frame.name)
                expect(shot.active && shot.visible).toBe(true)
                expect(shot.displayWidth).toBe(64)
                expect(shot.displayHeight).toBe(80)
                expect(shot.originX).toBe(35 / 64)
                expect(shot.originY).toBe(0.5)
                expect(Math.cos(shot.rotation - angle)).toBeCloseTo(1)
                expect(shot.body.isCircle).toBe(true)
                expect(shot.body.width).toBe(4)
                expect(shot.body.center.x - shot.x).toBeCloseTo(-33)
                expect(shot.body.center.y - shot.y).toBeCloseTo(-38)
            }
            expect(frames).toEqual(new Set(atlas.animations.play))
            shot.anims.stop()
            const old = shot.body.velocity.y
            Robilton.prototype["pullProjectilesToBlackHole"].call({ scene } as Robilton, shot.x, shot.y + 100, shot.speed, 100)
            shot.preUpdate(1000, dt)
            expect(shot.body.velocity.y).toBeGreaterThan(old)
            expect(Math.cos(shot.rotation - angle)).toBeCloseTo(1)
            expect(shot.active).toBe(true)
            expect(rng).not.toHaveBeenCalled()
        } finally {
            rng.mockRestore()
            shot.destroy()
            shot.destroy()
            world.destroy()
        }
    },
)

it.each([1, 2, "switch"])("uses the scene clock at %s speed without ending the flight", (speed) => {
    const { shot, scene, world } = fixture(0)
    try {
        const repeat = vi.fn()
        shot.once("animationrepeat", repeat)
        Game.prototype.setGameSpeed.call(scene, speed === 2 ? 2 : 1)
        const duration = (1000 * atlas.clips.play.count) / atlas.clips.play.fps
        let elapsed = 0
        while (!repeat.mock.calls.length && elapsed < duration + 5) {
            if (speed === "switch" && elapsed === 100) Game.prototype.setGameSpeed.call(scene, 2)
            shot.preUpdate(++elapsed, 1)
        }
        expect(repeat).toHaveBeenCalledOnce()
        expect(Math.abs(elapsed - (speed === "switch" ? 100 + (duration - 100) / 2 : duration / Number(speed)))).toBeLessThanOrEqual(1)
        expect(shot.active).toBe(true)
    } finally {
        shot.destroy()
        world.destroy()
    }
})

it.each([0.25, 1, 2])("converts interception bounds independently of density %f", (scale) => {
    const setCircle = vi.fn()
    configureDarkCleave({ scaleX: scale, displayOriginX: 160, displayOriginY: 120, setCircle } as unknown as Phaser.Physics.Arcade.Sprite)
    const [r, x, y] = setCircle.mock.calls[0]
    expect([r * scale, (x - 160) * scale, (y - 120) * scale]).toEqual([2, -35, -40])
})

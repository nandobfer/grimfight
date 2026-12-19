import { createRequire } from "node:module"
import { expect, it, vi } from "vitest"
import atlas from "../../public/assets/particles/rig/soul-knife.json"
import type { Creature } from "../../src/game/creature/Creature"
import { Game } from "../../src/game/scenes/Game"
import { CombatClock } from "../../src/game/systems/CombatClock"
import { SoulKnife } from "../../src/game/objects/Projectile/SoulKnife"
import { Robilton } from "../../src/game/creature/classes/Robilton"

// Boot Phaser's real sprite, animation and physics systems without browser device probes.
vi.mock("phaser", async () => {
    const { fakePhaserModule } = await import("../support/fakePhaser")
    const load = (await import("node:module")).createRequire(import.meta.url)
    vi.stubGlobal("importScripts", () => {})
    try {
        const Sprite = load("phaser/src/physics/arcade/ArcadeSprite.js")
        const real = Object.create(fakePhaserModule.default)
        real.Physics = { Arcade: { Sprite, Group: class {} } }
        return { ...fakePhaserModule, default: real, Events: load("phaser/src/events") }
    } finally {
        vi.unstubAllGlobals()
    }
})

const load = createRequire(import.meta.url)
const World = load("phaser/src/physics/arcade/World.js") as typeof Phaser.Physics.Arcade.World
const Emitter = load("phaser/src/events/EventEmitter.js") as typeof Phaser.Events.EventEmitter
const Zone = load("phaser/src/gameobjects/zone/Zone.js") as typeof Phaser.GameObjects.Zone
const Texture = load("phaser/src/textures/Texture.js") as typeof Phaser.Textures.Texture
const parse = load("phaser/src/textures/parsers/JSONHash.js")
const Manager = load("phaser/src/animations/AnimationManager.js") as typeof Phaser.Animations.AnimationManager

function fixture(webgl: boolean) {
    const texture = new Texture({} as Phaser.Textures.TextureManager, "fx-soul-knife", [])
    texture.source.push({ width: atlas.meta.size.w, height: atlas.meta.size.h } as Phaser.Textures.TextureSource)
    parse(texture, 0, atlas)
    const textures = { get: () => texture, exists: () => true, getFrame: (_key: string, frame: string) => texture.get(frame) }
    const events = new Emitter()
    const anims = new Manager({ events, textures } as unknown as Phaser.Game)
    events.emit("boot")
    const pipelines = { default: { name: "MultiPipeline" }, get: (key: string | object) => (typeof key === "string" ? { name: key } : key) }
    const scene = {
        state: "fighting",
        textures,
        anims,
        time: { delayedCall() {} },
        tweens: {},
        children: { list: [] },
        combatClock: new CombatClock(),
        sys: {
            renderer: webgl ? { pipelines } : undefined,
            textures,
            anims,
            scale: { width: 768, height: 768 },
            queueDepthSort() {},
            updateList: { remove() {} },
        },
        add: { existing() {} },
    } as unknown as Game
    const world = new World(scene, {})
    Object.assign(scene, {
        physics: {
            add: { existing: (p: SoulKnife) => world.enable(p), collider() {}, overlap() {} },
            velocityFromRotation: (angle: number, speed: number, v: Phaser.Math.Vector2) => v.setToPolar(angle, speed),
        },
    })
    const owner = { getEnemyTeam: () => ({}) } as unknown as Creature
    const knife = new SoulKnife(scene, 100, 200, owner).fireAtAngle(0, 100, 200)
    return { world, scene, knife }
}

it.each([true, false])("keeps the legacy grazing line across the complete loop (WebGL: %s)", (webgl) => {
    const { world, scene, knife } = fixture(webgl)
    const target = new Zone(scene, 0, 0, 1, 1)
    world.enable(target)
    const frames = new Set<string>()
    const delta = 1000 / 60
    try {
        expect(knife.flipX).toBe(false)
        for (let i = 1; i <= Math.ceil(atlas.clips.play.duration / delta) + 1; i++) {
            knife.preUpdate(i * delta, delta)
            world.update(i * delta, delta)
            world.postUpdate()
            frames.add(knife.frame.name)
            if (webgl) expect(knife.getPipelineName()).toBe("Light2D")
            expect(knife.body.isCircle).toBe(true)
            expect(knife.body.width).toBeCloseTo(0.2, 8)
            expect(knife.body.halfWidth).toBe(0)
            expect(knife.body.y).toBeCloseTo(192, 8)
            expect(knife.body.x).toBeCloseTo(100 + (i * knife.speed) / 60, 8)
            for (const d of [-0.51, -0.49, 0.49, 0.51])
                for (const [dx, dy] of [
                    [0, d],
                    [d, 0],
                ]) {
                    target.body!.reset(knife.x + dx, 192 + dy)
                    expect(world.overlap(knife, target)).toBe(Math.abs(d) < 0.5)
                }
        }
        expect(frames).toEqual(new Set(atlas.animations.play))
        for (let i = -8; i < 8; i++) {
            const angle = (i * Math.PI) / 8
            knife.body.velocity.setToPolar(angle, knife.speed)
            knife.preUpdate(0, delta)
            expect(Math.cos(knife.rotation - angle)).toBeCloseTo(1, 8)
        }
    } finally {
        knife.destroy()
        target.destroy()
        world.destroy()
    }
})

it("follows Robilton's pull without drawing gameplay randomness or steering the shot", () => {
    const rng = vi.spyOn(Phaser.Math.RND, "between")
    const { scene, world, knife } = fixture(false)
    try {
        scene.children.list.push(knife)
        Robilton.prototype["pullProjectilesToBlackHole"].call({ scene } as Robilton, knife.x, knife.y + 100, knife.speed, 100)
        const { x, y } = knife.body.velocity
        expect(y).toBeGreaterThan(0)
        knife.preUpdate(10, 10)
        expect(knife.body.velocity).toMatchObject({ x, y })
        knife.body.velocity.set(0, 0)
        knife.preUpdate(20, 10)
        expect(knife.rotation).toBeCloseTo(Math.atan2(y, x), 8)
        expect(rng).not.toHaveBeenCalled()
    } finally {
        rng.mockRestore()
        knife.destroy()
        world.destroy()
    }
})

const STEP_MS = 1
it.each([1, 2, "switch"])("uses the scene animation clock at %s speed", (speed) => {
    const { scene, world, knife } = fixture(false)
    try {
        const { count, fps } = atlas.clips.play
        const duration = (1000 * count) / fps
        const expected = speed === "switch" ? 100 + (duration - 100) / 2 : duration / Number(speed)
        Game.prototype.setGameSpeed.call(scene, speed === 2 ? 2 : 1)
        let elapsed = 0
        const repeat = vi.fn()
        knife.once("animationrepeat", repeat)
        while (!repeat.mock.calls.length && elapsed < expected + 3 * STEP_MS) {
            if (speed === "switch" && elapsed === 100) Game.prototype.setGameSpeed.call(scene, 2)
            elapsed += STEP_MS
            knife.preUpdate(elapsed, STEP_MS)
        }
        expect(repeat).toHaveBeenCalledOnce()
        expect(Math.abs(elapsed - expected)).toBeLessThanOrEqual(STEP_MS)
        expect(knife.active).toBe(true)
    } finally {
        knife.destroy()
        world.destroy()
    }
})

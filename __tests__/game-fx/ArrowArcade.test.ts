import { createRequire } from "node:module"
import { expect, it, vi } from "vitest"
import atlas from "../../public/assets/particles/rig/arrow.json"
import silver from "../../public/assets/particles/rig/silver-bolt.json"
import { arrowVisual, vaniaVisuals } from "../../src/game/fx/visual/EffectVisualRegistry"
import type { Creature } from "../../src/game/creature/Creature"
import type { Game } from "../../src/game/scenes/Game"
import { Arrow } from "../../src/game/objects/Projectile/Arrow"

// Load the real Arcade sprite in Phaser's worker mode, bypassing browser device probes.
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
const EventEmitter = require("phaser/src/events/EventEmitter.js") as typeof Phaser.Events.EventEmitter
const Zone = require("phaser/src/gameobjects/zone/Zone.js") as typeof Phaser.GameObjects.Zone
const Texture = require("phaser/src/textures/Texture.js") as typeof Phaser.Textures.Texture
const parseAtlas = require("phaser/src/textures/parsers/JSONHash.js") as (
    texture: Phaser.Textures.Texture,
    index: number,
    data: typeof atlas | typeof silver,
) => void
const AnimationManager = require("phaser/src/animations/AnimationManager.js") as typeof Phaser.Animations.AnimationManager

function arcadeScene(webgl = true, atlasData: typeof atlas | typeof silver = atlas) {
    const atlas = atlasData
    const texture = new Texture({} as Phaser.Textures.TextureManager, `fx-${atlas.meta.id}`, [])
    texture.source.push({ width: atlas.meta.size.w, height: atlas.meta.size.h } as Phaser.Textures.TextureSource)
    parseAtlas(texture, 0, atlas)
    const textures = { get: () => texture, exists: () => true, getFrame: (_key: string, frame: string) => texture.get(frame) }
    const events = new EventEmitter()
    const anims = new AnimationManager({ events, textures } as unknown as Phaser.Game)
    events.emit("boot")
    const pipelines = { default: { name: "MultiPipeline" }, get: (key: string | object) => (typeof key === "string" ? { name: key } : key) }
    const scene = {
        state: "fighting",
        textures,
        anims,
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
            add: { existing: (sprite: Arrow) => world.enable(sprite), collider() {}, overlap() {} },
            velocityFromRotation: (angle: number, speed: number, v: Phaser.Math.Vector2) => v.setToPolar(angle, speed),
        },
    })
    return { scene, world }
}

it("can fly without WebGL pipelines", () => {
    const { scene, world } = arcadeScene(false)
    const owner = { getEnemyTeam: () => ({}) } as unknown as Creature
    const arrow = new Arrow(scene, 100, 200, owner).fireAtAngle(0, 100, 200)
    expect(arrow.visible && arrow.anims.isPlaying).toBe(true)
    arrow.destroy()
    world.destroy()
})

it.each([
    ["basic", -8, atlas, arrowVisual],
    ["piercing", -24, atlas, arrowVisual],
    ["basic", -8, silver, vaniaVisuals.bolt],
] as const)("preserves grazing hits and misses across %s flight frames", (variant, offset, atlas, visual) => {
    const { scene, world } = arcadeScene(true, atlas)
    const owner = { getEnemyTeam: () => ({}) } as unknown as Creature
    const arrow = new Arrow(scene, 100, 200, owner, variant, visual).fireAtAngle(0, 100, 200)
    const target = new Zone(scene, 0, 0, 1, 1)
    world.enable(target)
    const delta = 1000 / 60
    const frames = new Set<string>()
    try {
        expect(arrow.getPipelineName()).toBe("Light2D")
        for (let i = 1; i <= Math.ceil(atlas.clips.play.duration / delta) + 1; i++) {
            arrow.preUpdate(i * delta, delta)
            world.update(i * delta, delta)
            world.postUpdate()
            frames.add(arrow.frame.name)
            expect(arrow.getPipelineName()).toBe("Light2D")
            // Arcade rounds both half-widths down to zero. Probe the measured legacy
            // line, never the current body center (which would hide any drift).
            for (const distance of [-0.51, -0.49, 0.49, 0.51]) {
                for (const [dx, dy] of [
                    [0, distance],
                    [distance, 0],
                ]) {
                    target.body!.reset(arrow.x + dx, 200 + offset + dy)
                    expect(world.overlap(arrow, target), `${arrow.frame.name} at ${dx},${dy}`).toBe(Math.abs(distance) < 0.5)
                }
            }
        }
        expect(frames).toEqual(new Set(atlas.animations.play))
    } finally {
        arrow.destroy()
        target.destroy()
        world.destroy()
    }
})

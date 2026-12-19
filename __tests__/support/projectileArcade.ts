import { createRequire } from "node:module"
import { vi } from "vitest"
import type { Game } from "../../src/game/scenes/Game"

// Load the real Arcade sprite in Phaser's worker mode, bypassing browser device probes.
vi.mock("phaser", async () => {
    const load = (await import("node:module")).createRequire(import.meta.url)
    vi.stubGlobal("importScripts", () => {})
    try {
        const Sprite = load("phaser/src/physics/arcade/ArcadeSprite.js")
        return {
            default: { Physics: { Arcade: { Sprite } }, BlendModes: load("phaser/src/renderer/BlendModes.js"), Math: load("phaser/src/math") },
            Events: load("phaser/src/events"),
        }
    } finally {
        vi.unstubAllGlobals()
    }
})

// Initialize the worker-mode device cache before World loads the same modules.
await import("phaser")
const require = createRequire(import.meta.url)
const World = require("phaser/src/physics/arcade/World.js") as typeof Phaser.Physics.Arcade.World
const EventEmitter = require("phaser/src/events/EventEmitter.js") as typeof Phaser.Events.EventEmitter
export const Zone = require("phaser/src/gameobjects/zone/Zone.js") as typeof Phaser.GameObjects.Zone
const Texture = require("phaser/src/textures/Texture.js") as typeof Phaser.Textures.Texture
const parseAtlas = require("phaser/src/textures/parsers/JSONHash.js") as (
    texture: Phaser.Textures.Texture,
    index: number,
    data: object,
) => void
const AnimationManager = require("phaser/src/animations/AnimationManager.js") as typeof Phaser.Animations.AnimationManager

export function projectileScene(key: string, atlas: { meta: { size: { w: number; h: number } } }, webgl = true) {
    const texture = new Texture({} as Phaser.Textures.TextureManager, key, [])
    texture.source.push({ width: atlas.meta.size.w, height: atlas.meta.size.h } as Phaser.Textures.TextureSource)
    parseAtlas(texture, 0, atlas)
    const textures = { get: () => texture, exists: () => true, getFrame: (_key: string, frame: string) => texture.get(frame) }
    const events = new EventEmitter()
    const anims = new AnimationManager({ events, textures } as unknown as Phaser.Game)
    events.emit("boot")
    const pipelines = {
        default: { name: "MultiPipeline" },
        get: (key: string | object) => (typeof key === "string" ? { name: key } : key),
    }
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
            add: { existing: (sprite: Phaser.GameObjects.GameObject) => world.enable(sprite), collider() {}, overlap() {} },
            velocityFromRotation: (angle: number, speed: number, v: Phaser.Math.Vector2) => v.setToPolar(angle, speed),
        },
    })
    return { scene, world }
}

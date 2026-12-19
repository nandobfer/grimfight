import { createRequire } from "node:module"
import { expect, it, vi } from "vitest"
import { FakeScene } from "../support/fakePhaser"
import common from "../../public/assets/particles/rig/crossbow-flash.json"
import special from "../../public/assets/particles/rig/silver-bolt-flash.json"
import type { Game } from "../../src/game/scenes/Game"
import { CrossbowMuzzleFlash } from "../../src/game/fx/CrossbowMuzzleFlash"
import { EventBus } from "../../src/game/tools/EventBus"

// Same DOM-free Phaser entry points as ArrowArcade: the sprite starts its own clip.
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

const load = createRequire(import.meta.url)
const Texture = load("phaser/src/textures/Texture.js") as typeof Phaser.Textures.Texture
const AnimationManager = load("phaser/src/animations/AnimationManager.js") as typeof Phaser.Animations.AnimationManager
const EventEmitter = load("phaser/src/events/EventEmitter.js") as typeof Phaser.Events.EventEmitter
const atlases = [common, special]

function setup(speed: number) {
    const loaded = new Map<string, Phaser.Textures.Texture>()
    for (const data of atlases) {
        const key = `fx-${data.meta.id}`
        const texture = new Texture({} as Phaser.Textures.TextureManager, key, [])
        texture.source.push({ width: data.meta.size.w, height: data.meta.size.h } as Phaser.Textures.TextureSource)
        load("phaser/src/textures/parsers/JSONHash.js")(texture, 0, data)
        loaded.set(key, texture)
    }
    const textures = {
        get: (key: string) => loaded.get(key),
        exists: (key: string) => loaded.has(key),
        getFrame: (key: string, frame: string) => loaded.get(key)!.get(frame),
    }
    const events = new EventEmitter()
    const anims = new AnimationManager({ events, textures } as unknown as Phaser.Game)
    events.emit("boot")
    anims.globalTimeScale = speed
    const scene = new FakeScene()
    Object.assign(scene, { textures, anims, sys: { textures, anims, queueDepthSort() {}, updateList: { remove() {} } } })
    Object.assign(scene.physics.add, { existing: (sprite: CrossbowMuzzleFlash) => Object.assign(sprite, { body: { enable: true, destroy() {} } }) })
    const before = scene.snapshot(),
        listeners = EventBus.listenerCount("gamestate")
    const pair = [false, true].map((silver) => new CrossbowMuzzleFlash(scene as unknown as Game, 121, 183, Math.PI / 4, 40, silver))
    expect(scene.perRoundFx.children.size).toBe(2)
    expect(pair.map((f) => f.sprite)).toEqual(["fx-crossbow-flash", "fx-silver-bolt-flash"])
    for (const flash of pair) {
        expect([flash.x, flash.y, flash.depth]).toEqual([121, 183, 40])
        expect(flash.rotation).toBeCloseTo(Math.PI / 4, 12)
        expect(flash.body?.enable).toBe(false)
    }
    function expectReleased() {
        for (const flash of pair) {
            expect(flash.active).toBe(false)
            expect(flash.scene).toBeUndefined()
        }
        expect(scene.snapshot()).toEqual(before)
        expect(EventBus.listenerCount("gamestate")).toBe(listeners)
    }
    return { scene, pair, expectReleased }
}

it.each([1, 2])("plays both atlas clips once and releases them naturally at %dx", (speed) => {
    const { scene, pair, expectReleased } = setup(speed)
    const duration = 140 / speed // GRI-122: one complete flash in combat time
    const step = 5
    for (let elapsed = 0; elapsed < duration; elapsed += step) {
        pair.forEach((flash, i) => {
            const atlas = atlases[i]
            expect(flash.active && flash.anims.isPlaying).toBe(true)
            expect(flash.frame.name).toBe(atlas.animations.play[Math.floor(elapsed * speed * atlas.clips.play.fps / 1000)])
            flash.preUpdate(elapsed + step, step)
        })
    }
    expectReleased()
    scene.frame(500)
    expectReleased()
})

it.each(["animationstop", "idle", "destroy"])("releases both flashes immediately on %s", (end) => {
    const { scene, pair, expectReleased } = setup(1)
    const step = 1000 / common.clips.play.fps
    for (const flash of pair) {
        flash.preUpdate(step, step)
        expect(flash.anims.isPlaying).toBe(true)
        expect(flash.anims.currentFrame?.index).toBe(2)
    }
    if (end === "idle") EventBus.emit("gamestate", "idle")
    else for (const flash of pair) end === "destroy" ? flash.destroy() : flash.anims.stop()
    expectReleased()
    scene.frame(500)
    expectReleased()
})

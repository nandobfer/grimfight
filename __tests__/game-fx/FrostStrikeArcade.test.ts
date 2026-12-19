import { createRequire } from "node:module"
import { expect, it, vi } from "vitest"
import atlas from "../../public/assets/particles/rig/froststrike-wide.json"
import type { Creature } from "../../src/game/creature/Creature"
import type { Game } from "../../src/game/scenes/Game"
import { FrostStrike } from "../../src/game/fx/FrostStrike"

// Use Phaser's worker mode as in ArrowArcade. Only the scene and renderer are stubbed.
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
const World = load("phaser/src/physics/arcade/World.js") as typeof Phaser.Physics.Arcade.World
const Zone = load("phaser/src/gameobjects/zone/Zone.js") as typeof Phaser.GameObjects.Zone
const Texture = load("phaser/src/textures/Texture.js") as typeof Phaser.Textures.Texture
const AnimationManager = load("phaser/src/animations/AnimationManager.js") as typeof Phaser.Animations.AnimationManager
const EventEmitter = load("phaser/src/events/EventEmitter.js") as typeof Phaser.Events.EventEmitter

function setup() {
    const texture = new Texture({} as Phaser.Textures.TextureManager, "fx-froststrike-wide", [])
    texture.source.push({ width: atlas.meta.size.w, height: atlas.meta.size.h } as Phaser.Textures.TextureSource)
    load("phaser/src/textures/parsers/JSONHash.js")(texture, 0, atlas)
    const textures = { get: () => texture, exists: () => true, getFrame: (_key: string, frame: string) => texture.get(frame) }
    const events = new EventEmitter()
    const anims = new AnimationManager({ events, textures } as unknown as Phaser.Game)
    events.emit("boot")
    const scene = {
        textures,
        anims,
        grid: { worldToCell: () => undefined },
        sys: { textures, anims, scale: { width: 768, height: 768 }, queueDepthSort() {}, updateList: { remove() {} } },
        add: { existing() {} },
    } as unknown as Game
    const world = new World(scene, { fps: 50 })
    Object.assign(scene, {
        physics: { add: { existing: (sprite: FrostStrike) => world.enable(sprite), overlap: world.addOverlap.bind(world) } },
    })
    return { scene, world }
}

it.each([0, Math.PI / 4, Math.PI / 2, -0.51777])("resolves summon crossings through step 50 at %d radians", (angle) => {
    const { scene, world } = setup()
    const summon = () => {
        const unit = Object.assign(new Zone(scene, 551, 310, 64, 64), {
            health: 100,
            takeDamage(value: number) {
                this.health -= value
            },
        })
        world.enable(unit)
        return unit
    }
    const crossing = summon(),
        outside = summon(),
        last = summon(),
        late = summon()
    const minions = [crossing, outside, last, late]
    const team = Object.assign([], { minions })
    const target = Object.assign(new EventEmitter(), { x: 384, y: 340, scene, team })
    const caster = { calculateDamage: (value: number) => ({ value, crit: false }) }
    vi.stubGlobal("Phaser", { Math: { FloatBetween: () => angle } })
    try {
        const cut = new FrostStrike(caster as unknown as Creature, target as unknown as Creature, 17, 1.4)
        for (let step = 1; step <= 52; step++) {
            // Right edge 518.4: left at 519 misses, left at 518 overlaps.
            if (step === 5 || step === 15) crossing.body!.reset(550, 310)
            if (step === 10) crossing.body!.reset(551, 310)
            if (step === 50) last.body!.reset(550, 310)
            if (step === 51) late.body!.reset(550, 310)
            if (cut.active) cut.preUpdate(step * 20, 20)
            if (step === 50) {
                expect(cut.anims.isPlaying).toBe(false)
                expect(cut.frame.name).toBe(atlas.animations.play.at(-1))
                expect(cut.visible).toBe(true)
            }
            world.update(step * 20, 20)
            world.postUpdate()
            expect(minions.map((unit) => unit.health)).toEqual([step < 5 ? 100 : 83, 100, step < 50 ? 100 : 83, 100])
        }
        expect(cut.active).toBe(false)
    } finally {
        vi.unstubAllGlobals()
        for (const unit of minions) unit.destroy()
        world.destroy()
    }
})

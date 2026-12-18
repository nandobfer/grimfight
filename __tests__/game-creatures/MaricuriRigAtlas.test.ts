import { standardImpacts, shortIdleClips, impactFraction } from "../support/rigClips"
import { RIG_TIMING } from "../../scripts/creature-rig/reference"
import { creatureRig, characterPortraitPath, CREATURE_RIG_CATALOG } from "../../src/game/creature/visual/CreatureRigCatalog"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import sharp from "sharp"

const phaser = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    const runtime = createPhaserRuntimeStub()
    Object.assign(runtime.Math as object, { Easing: { Quadratic: { Out: (t: number) => t * (2 - t) } } })
    ;(globalThis as Record<string, unknown>).Phaser = runtime
    return { runtime }
})

vi.mock("phaser", () => {
    const runtime = phaser.runtime
    return new Proxy(
        { __esModule: true },
        {
            get: (target, key) => (key === "default" ? runtime : key in target ? Reflect.get(target, key) : runtime[key]),
            has: () => true,
        }
    )
})

import { Game } from "../../src/game/scenes/Game"
import { EventBus } from "../../src/game/tools/EventBus"
import { RNG } from "../../src/game/tools/RNG"
import { permissive } from "../support/phaserRuntimeStub"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { Maricuri } from "../../src/game/creature/classes/Maricuri"
import { MARICURI_RELEASE_POINTS } from "../../src/game/creature/classes/MaricuriAlchemy"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { creatureAnimationKey } from "../../src/game/creature/visual/CreatureAnimationLibrary"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { getJsonAtlasImpactFrames, type JsonAtlasData } from "../../src/game/creature/visual/JsonAtlasAnimation"
import { JsonAtlasCreatureVisualDefinition } from "../../src/game/creature/visual/JsonAtlasCreatureVisualDefinition"
import { MARICURI_SKIN } from "../../assets-src/creatures/maricuri/maricuri.skin"
import { createCombatArena } from "../support/combatArena"
import { ArenaGeometry } from "../../src/game/systems/Arena/ArenaGeometry"
import { arenas, classic } from "../../src/game/systems/Arena/ArenaPresets"
import { createCreatureScene } from "../support/creatureWorld"

void Game

const directions = ["up", "left", "down", "right"] as const
const attacks = ["attacking1", "attacking2"] as const
const loops = ["idle", "walking", "casting"] as const
const registered = CreatureVisualRegistry.get("maricuri")!
const fixture = creatureRig("maricuri")

function publicFile(path: string): string {
    return join(process.cwd(), "public/assets", path)
}

function maricuriAtlas(): JsonAtlasData {
    return JSON.parse(readFileSync(publicFile(fixture.atlasPath), "utf8")) as JsonAtlasData
}

function buildMaricuri(scene: Game, id = `maricuri-${Math.random()}`): Maricuri {
    return CharacterRegistry.create("maricuri", scene, id) as Maricuri
}

function referenceClip(key: (typeof shortIdleClips)[number]["key"]) {
    return shortIdleClips.find((animation) => animation.key === key)!
}

afterEach(() => {
    CreatureVisualRegistry.register("maricuri", registered)
    vi.restoreAllMocks()
})

it("registers the sprite and portrait selected by the installed catalog", () => {
    expect(registered.textureKey).toBe("maricuri")
    expect(characterPortraitPath("maricuri")).toBe("portraits/maricuri-rig.webp")
})

// The scene's preload and the real visual/portrait resolvers share this isolated Vitest module.

describe("Maricuri on the rig atlas (GRI-82)", () => {

    function setup(definition = classic) {
        const arena = createCombatArena()
        const geometry = new ArenaGeometry(definition)
        Object.assign(arena.scene, { arenaDebug: { geometry }, arenaBounds: geometry.bounds })
        const unit = arena.addPlayer(buildMaricuri(arena.scene), 0, 0) as Maricuri
        unit.target = arena.addEnemy(MonsterRegistry.create("skeleton", arena.scene), 40, 0)
        // Observe the boundary to Graphics, leaving target selection, play and hit dispatch live.
        const launch = vi.spyOn(unit as unknown as { throwFlask: () => void }, "throwFlask").mockImplementation(() => {})
        return { arena, unit, launch }
    }

    it.each(arenas)("$name: both flasks stop at the first cell, not the wall beyond it", definition => {
        const { arena, unit, launch } = setup(definition)
        const { left, top, cellW, cellH } = arena.scene.arena.grid
        const target = unit.target!
        target.setPosition(left + cellW / 2, top + cellH / 2)
        vi.spyOn(target, "randomPointAround").mockReturnValue({ x: left - 5, y: top - 5 })
        unit.landAttack()
        unit.castAbility()
        expect(launch).toHaveBeenCalledTimes(2)
        for (const [point] of launch.mock.calls as unknown[][]) expect(point).toEqual({ x: left, y: top })
    })

    it("plays the seven-tick cast once and launches synchronously", () => {
        const { arena, unit, launch } = setup()
        const play = vi.spyOn(unit, "play")
        for (const direction of directions) {
            vi.spyOn(unit, "updateFacingDirection").mockImplementation(() => { unit.facing = direction })
            const key = creatureAnimationKey("maricuri", "casting", direction)
            const animation = arena.scene.anims.get(key)
            const rate = animation.frameRate
            unit.castAbility()
            expect(play).toHaveBeenLastCalledWith({ key, frameRate: 14, repeat: 0 }, true)
            expect(animation.frames).toHaveLength(referenceClip("casting").frameCount)
            expect(animation.frameRate).toBe(rate)
            expect(launch).toHaveBeenCalledTimes(1)
            expect(play.mock.invocationCallOrder[play.mock.calls.length - 1]).toBeLessThan(launch.mock.invocationCallOrder[0])
            launch.mockClear()
        }
    })

    it("keeps the lateral impact origin when mana from attacking2 synchronously starts casting", () => {
        const { unit, launch } = setup()
        // The Phaser stub records play but does not update the sprite frame.
        const frame = { name: "attacking2_left_3" }
        Object.assign(unit, {
            frame, displayOriginX: 0, displayOriginY: 0,
            getWorldTransformMatrix: () => ({ transformPoint: (x: number, y: number) => ({ x, y }) }),
        })
        vi.spyOn(unit, "play").mockImplementation(() => {
            frame.name = "casting_left_0"
            return unit
        })
        unit.mana = unit.maxMana - unit.manaPerAttack
        unit.landAttack()
        expect(unit.mana).toBe(0)
        expect(launch).toHaveBeenCalledTimes(2)
        expect(launch).toHaveBeenNthCalledWith(1, expect.anything(), expect.anything(), expect.objectContaining({ abilityName: "Alchemical Detonation" }), MARICURI_RELEASE_POINTS.casting_left_0)
        expect(launch).toHaveBeenNthCalledWith(2, expect.anything(), expect.anything(), expect.objectContaining({ abilityName: "Acid Flask" }), MARICURI_RELEASE_POINTS.attacking2_left_3)
    })

    it("ending the round releases a flask still in flight", () => {
        const { arena: { scene }, unit, launch } = setup()
        launch.mockRestore()
        const destroy = vi.fn()
        const graphic = permissive({ scene, active: true, destroy, setDepth() { return this }, setBlendMode() { return this } })
        const remove = vi.fn()
        Object.assign(scene, { add: { graphics: () => graphic }, perRoundFx: { add: vi.fn(), remove }, events: new Phaser.Events.EventEmitter() })
        const before = EventBus.listenerCount("gamestate")
        unit.castAbility()
        expect(EventBus.listenerCount("gamestate")).toBe(before + 1)
        expect(scene.events.listenerCount("update")).toBe(1)
        EventBus.emit("gamestate", "idle")
        expect(destroy).toHaveBeenCalledOnce()
        expect(remove).toHaveBeenCalledWith(graphic, false, false)
        expect(scene.events.listenerCount("update")).toBe(0)
        expect(EventBus.listenerCount("gamestate")).toBe(before)
    })

    it("keeps the weighted draw, release ticks and subsequent loot rolls for the same seed", () => {
        const loot = ["component", "item", "gold"]
        const reference = new RNG(82)
        const expected = Array.from({ length: 12 }, () => {
            const action = attacks[Math.floor(reference.next() ** 2 * attacks.length)]
            return { action, hits: [standardImpacts[action]], loot: reference.pick(loot) }
        })
        expect(new Set(expected.map(row => row.action)).size).toBe(2)
            const { arena, unit, launch } = setup()
            const random = new RNG(82)
            const rng = Phaser.Math.RND
            const draw = vi.spyOn(rng, "weightedPick").mockImplementation(values => values[Math.floor(random.next() ** 2 * values.length)])
            const pick = vi.spyOn(rng, "pick").mockImplementation(values => random.pick(values))
            const actual = expected.map(() => {
                let frame = 0
                const hits: number[] = []
                launch.mockImplementation(() => { hits.push(frame) })
                unit.mana = 0 // isolate Acid Flask from a mana-triggered Alchemical Detonation
                unit.startAttack()
                const key = arena.lastPlay(unit)!
                const action = key.split("-")[1]
                const count = arena.scene.anims.get(key).frames.length
                for (frame = 1; frame <= count; frame++) unit.emit("animationupdate", { key }, { index: frame })
                unit.emit("animationcomplete", { key })
                return { action, hits, loot: RNG.pick(loot) }
            })
            expect(draw.mock.calls).toEqual(expected.map(() => [[1, 2]]))
            expect(actual).toEqual(expected)
            draw.mockRestore()
            pick.mockRestore()
    })

    it("names her creature and the SVG it replaced, with 64x64 source frames for every action and direction", () => {
        const atlas = maricuriAtlas()
        const meta = atlas.meta as { creature?: string }
        expect(meta.creature).toBe("maricuri")
        for (const action of [...loops, ...attacks]) {
            for (const direction of directions) {
                const frames = atlas.animations?.[`${action}_${direction}`]
                expect(frames?.length, `${action}_${direction}`).toBeGreaterThan(0)
                for (const name of frames!) expect(atlas.frames[name]?.sourceSize, name).toEqual({ w: 64, h: 64 })
            }
        }
    })

    it("keeps the SVG timing: each attack has its frame count and impact frame, each loop its length within one tick", () => {
        const atlas = maricuriAtlas()
        const impacts = getJsonAtlasImpactFrames(atlas)
        for (const action of attacks) {
            for (const direction of directions) {
                const frames = atlas.animations![`${action}_${direction}`]
                expect(frames, `${action}_${direction}`).toHaveLength(referenceClip(action).frameCount)
            }
            expect(impacts.get(action), action).toBe(standardImpacts[action])
            expect(impactFraction(impacts.get(action)!, referenceClip(action).frameCount)).toBeCloseTo(RIG_TIMING.standard.impactFractions[action])
        }
        for (const action of loops) {
            for (const direction of directions) {
                const key = `${action}_${direction}`
                const frames = atlas.animations![key]
                const rate = atlas.clips![key]?.frameRate ?? 0
                expect(frames).toHaveLength(referenceClip(action).frameCount)
                expect(frames.length / rate, key).toBeCloseTo(RIG_TIMING.standard.cycles[action])
            }
        }
        for (const direction of directions) expect(atlas.animations![`casting_${direction}`], direction).toHaveLength(referenceClip("casting").frameCount)
    })

    it("plays every action from the atlas, with the impact frames the atlas declares", () => {
        const { scene, anims } = createCreatureScene()
        const maricuri = buildMaricuri(scene)
        const atlas = maricuriAtlas()
        const impacts = getJsonAtlasImpactFrames(atlas)
        for (const action of [...loops, ...attacks]) {
            for (const direction of directions) {
                const frames = anims.get(creatureAnimationKey("maricuri", action, direction)).frames
                expect(frames.map((frame) => frame.textureFrame), `${action}_${direction}`).toEqual(atlas.animations![`${action}_${direction}`])
            }
        }
        for (const action of attacks) expect(maricuri.getAttackAnimationImpactFrame(action)).toBe(impacts.get(action))
    })

    it("repeated units add no animation or texture", () => {
        const { scene, anims } = createCreatureScene()
        buildMaricuri(scene, "maricuri-1")
        const created = anims.createCalls
        for (let copy = 0; copy < 4; copy++) buildMaricuri(scene, `maricuri-copy-${copy}`)
        expect(anims.createCalls).toBe(created)
        expect(CreatureVisualRegistry.get("maricuri")?.textureKey).toBe("maricuri")
    })

    it("exports her portrait from the first idle pose in the front view, 64x64 transparent WebP", async () => {
        const firstIdle = MARICURI_SKIN.clips.find((clip) => clip.action === "idle")!.frames[0].pose
        expect(MARICURI_SKIN.portrait?.pose ?? firstIdle).toBe(firstIdle)
        expect(characterPortraitPath("maricuri")).toBe("portraits/maricuri-rig.webp")
        expect(existsSync(publicFile("portraits/maricuri-rig.webp"))).toBe(true)
        const file = publicFile("portraits/maricuri-rig.webp")
        const meta = await sharp(file).metadata()
        expect(meta.format).toBe("webp")
        expect({ width: meta.width, height: meta.height }).toEqual({ width: 64, height: 64 })
        expect(meta.hasAlpha).toBe(true)
        const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
        for (const x of [0, info.width - 1]) for (const y of [0, info.height - 1]) expect(data[(y * info.width + x) * info.channels + 3]).toBe(0)
    })
})

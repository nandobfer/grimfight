import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import sharp from "sharp"

// GRI-78: Saulo on his rig atlas and back on his legacy SVG sheet, built for real on the Phaser runtime stub.
const phaser = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    const runtime = createPhaserRuntimeStub()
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
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { Saulo } from "../../src/game/creature/classes/Saulo"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { creatureAnimationKey } from "../../src/game/creature/visual/CreatureAnimationLibrary"
import { characterPortraitPath, RIG_ATLAS_MIGRATIONS, rigAtlasMigration, rigAtlasPaths, type RigAtlasMigration } from "../../src/game/creature/visual/CreatureVisualMigration"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { getJsonAtlasImpactFrames, type JsonAtlasData } from "../../src/game/creature/visual/JsonAtlasAnimation"
import { JsonAtlasCreatureVisualDefinition } from "../../src/game/creature/visual/JsonAtlasCreatureVisualDefinition"
import { migratedCreatureVisual } from "../../src/game/creature/visual/migratedCreatureVisual"
import { SvgSpritesheetCreatureVisualDefinition } from "../../src/game/creature/visual/SpritesheetCreatureVisualDefinition"
import {
    SVG_SPRITESHEET_ANIMATIONS,
    SVG_SPRITESHEET_IMPACT_FRAMES,
    SVG_SPRITESHEET_TOTAL_FRAMES_PER_ROW,
    impactFraction,
    svgSpritesheetCycleSeconds,
    svgSpritesheetImpactFraction,
} from "../../src/game/creature/visual/SvgSpritesheetLayout"
import { SAULO_POSES, SAULO_SKIN } from "../../assets-src/creatures/saulo/saulo.skin"
import { createCombatArena } from "../support/combatArena"
import { createCreatureScene } from "../support/creatureWorld"

void Game

const directions = ["up", "left", "down", "right"] as const
const attacks = ["attacking1", "attacking2"] as const
const loops = ["idle", "walking", "casting"] as const
const views = ["front", "back", "side"] as const
const registered = CreatureVisualRegistry.get("saulo")!
const fixture = { name: "saulo", kind: "character", legacy: "svg" } as const
const KIT = ["tank", "torso", "head", "hose"]

function publicFile(path: string): string {
    return join(process.cwd(), "public/assets", path)
}

function sauloAtlas(): JsonAtlasData {
    return JSON.parse(readFileSync(publicFile(rigAtlasPaths(fixture).atlasPath), "utf8")) as JsonAtlasData
}

function buildSaulo(scene: Game, id = `saulo-${Math.random()}`): Saulo {
    return CharacterRegistry.create("saulo", scene, id) as Saulo
}

function svgRow(key: (typeof SVG_SPRITESHEET_ANIMATIONS)[number]["key"]) {
    return SVG_SPRITESHEET_ANIMATIONS.find((animation) => animation.key === key)!
}

/** Ticks of a clip, holds expanded, as the game plays them. */
function clipTicks(action: string): string[] {
    const clip = SAULO_SKIN.clips.find((entry) => entry.action === action)!
    return clip.frames.flatMap((frame) => Array.from({ length: frame.hold ?? 1 }, () => frame.pose))
}

afterEach(() => {
    CreatureVisualRegistry.register("saulo", registered)
    vi.restoreAllMocks()
})

it("registers the sprite and portrait selected by the installed catalog", () => {
    const migration = rigAtlasMigration("saulo")
    if (migration) expect(migration).toEqual(fixture)
    expect(registered).toBeInstanceOf(migration ? JsonAtlasCreatureVisualDefinition : SvgSpritesheetCreatureVisualDefinition)
    expect(registered.textureKey).toBe("saulo")
    expect(characterPortraitPath("saulo", new Set())).toBe(migration ? "portraits/saulo-rig.webp" : "portraits/saulo.webp")
})

// The scene's preload and the real visual/portrait resolvers share this isolated Vitest module.
function installAtlasFixture() {
    const catalog = RIG_ATLAS_MIGRATIONS as RigAtlasMigration[]
    const original = catalog.slice()
    catalog.splice(0, catalog.length, ...original.filter(({ name }) => name !== fixture.name), fixture)
    CreatureVisualRegistry.register("saulo", migratedCreatureVisual("saulo", new Set()))
    return () => {
        catalog.splice(0, catalog.length, ...original)
    }
}

describe("Saulo on the rig atlas (GRI-78)", () => {
    beforeEach(installAtlasFixture)

    it("writes the atlas next to his legacy SVG sheet, which stays for the reversal", () => {
        const paths = rigAtlasPaths(fixture)
        expect(paths).toEqual({
            texturePath: "spritesheets/characters/saulo.png",
            atlasPath: "spritesheets/characters/saulo.json",
            legacyPath: "spritesheets/characters/saulo.svg",
        })
        for (const path of Object.values(paths)) expect(existsSync(publicFile(path)), path).toBe(true)
    })

    it("names his creature and the SVG it replaced, with 64x64 source frames for every action and direction", () => {
        const atlas = sauloAtlas()
        const meta = atlas.meta as { creature?: string; legacy?: { path?: string; layout?: string } }
        expect(meta.creature).toBe("saulo")
        expect(meta.legacy).toMatchObject({ path: "spritesheets/characters/saulo.svg", layout: "svg" })
        for (const action of [...loops, ...attacks]) {
            for (const direction of directions) {
                const frames = atlas.animations?.[`${action}_${direction}`]
                expect(frames?.length, `${action}_${direction}`).toBeGreaterThan(0)
                for (const name of frames!) expect(atlas.frames[name]?.sourceSize, name).toEqual({ w: 64, h: 64 })
            }
        }
    })

    it("keeps the SVG timing: each attack has its frame count and impact frame, each loop its length within one tick", () => {
        const atlas = sauloAtlas()
        const impacts = getJsonAtlasImpactFrames(atlas)
        for (const action of attacks) {
            for (const direction of directions) {
                const frames = atlas.animations![`${action}_${direction}`]
                expect(frames, `${action}_${direction}`).toHaveLength(svgRow(action).usedFramesPerRow)
            }
            expect(impacts.get(action), action).toBe(SVG_SPRITESHEET_IMPACT_FRAMES[action])
            expect(impactFraction(impacts.get(action)!, svgRow(action).usedFramesPerRow)).toBeCloseTo(svgSpritesheetImpactFraction(action))
        }
        for (const action of loops) {
            for (const direction of directions) {
                const key = `${action}_${direction}`
                const frames = atlas.animations![key]
                const rate = atlas.clips![key]?.frameRate ?? 0
                expect(Math.abs(frames.length / rate - svgSpritesheetCycleSeconds(action)), key).toBeLessThanOrEqual(1 / rate + 1e-9)
            }
        }
        for (const direction of directions) expect(atlas.animations![`casting_${direction}`], direction).toHaveLength(svgRow("casting").usedFramesPerRow)
    })

    it("plays every action from the atlas, with the impact frames the atlas declares", () => {
        const { scene, anims } = createCreatureScene()
        const saulo = buildSaulo(scene)
        const atlas = sauloAtlas()
        const impacts = getJsonAtlasImpactFrames(atlas)
        for (const action of [...loops, ...attacks]) {
            for (const direction of directions) {
                const frames = anims.get(creatureAnimationKey("saulo", action, direction)).frames
                expect(frames.map((frame) => frame.textureFrame), `${action}_${direction}`).toEqual(atlas.animations![`${action}_${direction}`])
            }
        }
        for (const action of attacks) expect(saulo.getAttackAnimationImpactFrame(action)).toBe(impacts.get(action))
    })

    it("resolves a walking animation for every direction in the atlas and in the legacy SVG", () => {
        const atlas = sauloAtlas()
        const { scene: atlasScene, anims: atlasAnims } = createCreatureScene()
        buildSaulo(atlasScene)
        for (const direction of directions) {
            expect(atlasAnims.exists(creatureAnimationKey("saulo", "walking", direction)), direction).toBe(true)
            expect(atlasAnims.get(creatureAnimationKey("saulo", "walking", direction)).frames.length).toBe(atlas.animations![`walking_${direction}`].length)
        }
        CreatureVisualRegistry.register("saulo", migratedCreatureVisual("saulo", new Set(["saulo"])))
        const { scene: legacyScene, anims: legacyAnims } = createCreatureScene()
        buildSaulo(legacyScene)
        for (const direction of directions) {
            const key = creatureAnimationKey("saulo", "walking", direction)
            expect(legacyAnims.exists(key), direction).toBe(true)
            expect(legacyAnims.get(key).frames.length).toBe(svgRow("walking").usedFramesPerRow)
        }
    })

    it("repeated units add no animation or texture", () => {
        const { scene, anims } = createCreatureScene()
        buildSaulo(scene, "saulo-1")
        const created = anims.createCalls
        for (let copy = 0; copy < 4; copy++) buildSaulo(scene, `saulo-copy-${copy}`)
        expect(anims.createCalls).toBe(created)
        expect(CreatureVisualRegistry.get("saulo")?.textureKey).toBe("saulo")
    })

    it("builds and looks up the vapor phases without drawing from the gameplay RNG", () => {
        const rnd = (phaser.runtime as unknown as { Math: { RND: Record<string, unknown> } }).Math.RND
        const draws = Object.keys(rnd)
            .filter((key) => typeof rnd[key] === "function")
            .map((key) => vi.spyOn(rnd as Record<string, (...args: unknown[]) => unknown>, key))
        const { scene, anims } = createCreatureScene()
        buildSaulo(scene, "saulo-rng")
        for (const draw of draws) draw.mockClear()
        buildSaulo(scene, "saulo-rng-copy")
        for (const action of [...loops, ...attacks]) for (const direction of directions) anims.get(creatureAnimationKey("saulo", action, direction))
        for (const draw of draws) expect(draw).not.toHaveBeenCalled()
    })

    it("stays without basic attacks and keeps walking when Toxic Overdrive is cast", () => {
        const arena = createCombatArena()
        const saulo = arena.addPlayer(buildSaulo(arena.scene, "saulo-runner"), 100, 100)
        const enemy = arena.addEnemy(MonsterRegistry.create("zombie", arena.scene), 360, 100)
        saulo.target = enemy
        saulo.facing = "right"
        arena.step()
        const walking = arena.lastPlay(saulo)
        expect(walking).toContain("-walking-")
        const speedBefore = saulo.speed
        saulo.castAbility()
        expect(arena.lastPlay(saulo)).toBe(walking)
        expect(saulo.speed).toBeGreaterThan(speedBefore)
        expect(enemy.target).toBe(saulo)
        for (let tick = 0; tick < 30; tick++) arena.step()
        expect(["attacking1", "attacking2"].some((action) => arena.lastPlay(saulo)?.includes(`-${action}-`))).toBe(false)
        expect(saulo.startAttack()).toBeUndefined()
        expect(saulo.landAttack()).toBeUndefined()
    })

    it("draws the same kit (reservoir, torso, mask and hose) in every view", () => {
        for (const view of views) {
            const prefix = view
            const drawn = new Set(SAULO_SKIN.drawOrder[view])
            for (const part of KIT) {
                expect(drawn.has(`${prefix}-${part}`), `${view} ${part}`).toBe(true)
                const def = SAULO_SKIN.parts.find((entry) => entry.view === view && entry.id === `${prefix}-${part}`)
                expect(def, `${view} ${part}`).toBeDefined()
                expect(def!.layer, `${view} ${part}`).toBe("body")
                expect(def!.effect, `${view} ${part}`).toBeUndefined()
            }
            const ids = SAULO_SKIN.parts.filter((part) => part.view === view).map((part) => part.id)
            expect(new Set(SAULO_SKIN.drawOrder[view]).size).toBe(SAULO_SKIN.drawOrder[view].length)
            for (const id of SAULO_SKIN.drawOrder[view]) expect(ids, `${view} ${id}`).toContain(id)
        }
        expect(SAULO_SKIN.parts.every((part) => part.layer === "fx" ? Boolean(part.effect) : true)).toBe(true)
        for (const clip of SAULO_SKIN.clips) for (const frame of clip.frames) expect(SAULO_POSES[frame.pose], `${clip.action} ${frame.pose}`).toBeDefined()
    })

    it("keeps the vapor in the fx layer, deterministic per frame and with one phase per pose", () => {
        const vaporParts = SAULO_SKIN.parts.filter((part) => ["mistA", "mistB", "mistC"].includes(part.effect ?? ""))
        expect(vaporParts.length).toBeGreaterThan(0)
        for (const part of vaporParts) expect(part.layer).toBe("fx")
        for (const [name, pose] of Object.entries(SAULO_POSES)) {
            const active = Object.entries(pose.effects ?? {}).filter(([key, value]) => ["mistA", "mistB", "mistC"].includes(key) && (value ?? 0) > 0)
            expect(active, name).toHaveLength(1)
        }
        for (const action of ["walking", "casting"] as const) {
            const ticks = clipTicks(action)
            expect(ticks.length, action).toBeGreaterThan(0)
            expect(new Set(ticks).size, action).toBeGreaterThan(1)
        }
        const walkingPhases = clipTicks("walking").map((pose) => Object.keys(SAULO_POSES[pose].effects ?? {}).find((key) => ["mistA", "mistB", "mistC"].includes(key)))
        expect(new Set(walkingPhases).size).toBeGreaterThan(1)
    })

    it("releases the impact after at least two anticipation ticks on each attack", () => {
        for (const action of attacks) {
            const ticks = clipTicks(action)
            const impactTick = SVG_SPRITESHEET_IMPACT_FRAMES[action] - 1
            expect(ticks, action).toHaveLength(svgRow(action).usedFramesPerRow)
            const anticipation = action === "attacking1" ? ["windup", "charge"] : ["gather", "prep"]
            expect(ticks[impactTick], action).toContain(action === "attacking1" ? "strike" : "release")
            expect(impactTick, action).toBeGreaterThanOrEqual(2)
            for (const tick of ticks.slice(1, impactTick)) expect(anticipation.some((name) => tick.includes(name)), `${action} ${tick}`).toBe(true)
            for (const pose of ticks) {
                const active = Object.entries(SAULO_POSES[pose].effects ?? {}).filter(([key, value]) => ["mistA", "mistB", "mistC"].includes(key) && (value ?? 0) > 0)
                expect(active, pose).toHaveLength(1)
            }
        }
    })

    it("exports his portrait from the first idle pose in the front view, 64x64 transparent WebP", async () => {
        const firstIdle = SAULO_SKIN.clips.find((clip) => clip.action === "idle")!.frames[0].pose
        expect(SAULO_SKIN.portrait?.pose ?? firstIdle).toBe(firstIdle)
        expect(characterPortraitPath("saulo", new Set())).toBe("portraits/saulo-rig.webp")
        expect(characterPortraitPath("saulo", new Set(["saulo"]))).toBe("portraits/saulo.webp")
        expect(existsSync(publicFile("portraits/saulo-rig.webp"))).toBe(true)
        expect(existsSync(publicFile("portraits/saulo.webp"))).toBe(true)
        const file = publicFile("portraits/saulo-rig.webp")
        const meta = await sharp(file).metadata()
        expect(meta.format).toBe("webp")
        expect({ width: meta.width, height: meta.height }).toEqual({ width: 64, height: 64 })
        expect(meta.hasAlpha).toBe(true)
        const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
        let transparent = 0
        for (let index = 3; index < data.length; index += info.channels) if (data[index] === 0) transparent++
        expect(transparent).toBeGreaterThan(0)
    })
})

describe("Saulo back on his legacy SVG sheet (debug menu)", () => {
    beforeEach(installAtlasFixture)

    it("plays the SVG rows with their impact frames, under the same keys", () => {
        const legacy = migratedCreatureVisual("saulo", new Set(["saulo"]))
        expect(legacy).toBeInstanceOf(SvgSpritesheetCreatureVisualDefinition)
        expect(legacy.textureKey).toBe("saulo")
        CreatureVisualRegistry.register("saulo", legacy)
        const { scene, anims } = createCreatureScene()
        const saulo = buildSaulo(scene)
        for (const action of attacks) expect(saulo.getAttackAnimationImpactFrame(action)).toBe(SVG_SPRITESHEET_IMPACT_FRAMES[action])
        for (const action of [...loops, ...attacks]) {
            const row = svgRow(action)
            for (const [column, direction] of directions.entries()) {
                const frames = anims.get(creatureAnimationKey("saulo", action, direction)).frames
                const start = row.startingFrame + column * SVG_SPRITESHEET_TOTAL_FRAMES_PER_ROW
                expect(frames.map((frame) => frame.textureFrame), `${action}_${direction}`).toEqual(Array.from({ length: row.usedFramesPerRow }, (_, index) => start + index))
            }
        }
    })

    it("a saved Saulo comes back identical with either visual: saves never store the visual", () => {
        const { scene } = createCreatureScene()
        const withAtlas = buildSaulo(scene)
        withAtlas.levelUpTo(2)
        const dto = withAtlas.getDto()

        CreatureVisualRegistry.register("saulo", migratedCreatureVisual("saulo", new Set(["saulo"])))
        const { scene: reloaded } = createCreatureScene()
        const withLegacy = CharacterRegistry.create("saulo", reloaded, dto.id) as Saulo
        withLegacy.loadFromDto(dto)
        expect(withLegacy.getDto()).toEqual(dto)
    })
})

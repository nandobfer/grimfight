import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import sharp from "sharp"
import { OPAQUE_ALPHA } from "../../scripts/creature-rig/airborne"
import { opaqueCorners, portraitPoseName } from "../../scripts/creature-rig/portrait"

// GRI-81: Antonio on his rig atlas and back on his legacy SVG sheet, built for real on the Phaser runtime stub.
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
import { Antonio } from "../../src/game/creature/classes/Antonio"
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
    impactFraction,
    svgSpritesheetCycleSeconds,
    svgSpritesheetImpactFraction,
} from "../../src/game/creature/visual/SvgSpritesheetLayout"
import { ANTONIO_POSES, ANTONIO_SKIN } from "../../assets-src/creatures/antonio/antonio.skin"
import { createCombatArena } from "../support/combatArena"
import { createCreatureScene } from "../support/creatureWorld"

void Game

const directions = ["up", "left", "down", "right"] as const
const attacks = ["attacking1", "attacking2"] as const
const loops = ["idle", "walking", "casting"] as const
const views = ["front", "back", "side"] as const
const registered = CreatureVisualRegistry.get("antonio")!
const fixture = { name: "antonio", kind: "character", legacy: "svg" } as const
function publicFile(path: string): string {
    return join(process.cwd(), "public/assets", path)
}

function antonioAtlas(): JsonAtlasData {
    return JSON.parse(readFileSync(publicFile(rigAtlasPaths(fixture).atlasPath), "utf8")) as JsonAtlasData
}

function buildAntonio(scene: Game, id = `antonio-${Math.random()}`): Antonio {
    return CharacterRegistry.create("antonio", scene, id) as Antonio
}

function svgRow(key: (typeof SVG_SPRITESHEET_ANIMATIONS)[number]["key"]) {
    return SVG_SPRITESHEET_ANIMATIONS.find((animation) => animation.key === key)!
}

/** Ticks of a clip, holds expanded, as the game plays them. */
function clipTicks(action: string): string[] {
    const clip = ANTONIO_SKIN.clips.find((entry) => entry.action === action)!
    return clip.frames.flatMap((frame) => Array.from({ length: frame.hold ?? 1 }, () => frame.pose))
}

afterEach(() => {
    CreatureVisualRegistry.register("antonio", registered)
    vi.restoreAllMocks()
})

it("registers the sprite and portrait selected by the installed catalog", () => {
    const migration = rigAtlasMigration("antonio")
    if (migration) expect(migration).toEqual(fixture)
    expect(registered).toBeInstanceOf(migration ? JsonAtlasCreatureVisualDefinition : SvgSpritesheetCreatureVisualDefinition)
    expect(registered.textureKey).toBe("antonio")
    expect(characterPortraitPath("antonio", new Set())).toBe(migration ? "portraits/antonio-rig.webp" : "portraits/antonio.webp")
})

// The scene's preload and the real visual/portrait resolvers share this isolated Vitest module.
function installAtlasFixture() {
    const catalog = RIG_ATLAS_MIGRATIONS as RigAtlasMigration[]
    const original = catalog.slice()
    catalog.splice(0, catalog.length, ...original.filter(({ name }) => name !== fixture.name), fixture)
    CreatureVisualRegistry.register("antonio", migratedCreatureVisual("antonio", new Set()))
    return () => {
        catalog.splice(0, catalog.length, ...original)
    }
}

describe("Antonio on the rig atlas (GRI-81)", () => {
    beforeEach(installAtlasFixture)

    it("writes the atlas next to his legacy SVG sheet, which stays for the reversal", () => {
        const paths = rigAtlasPaths(fixture)
        expect(paths).toEqual({
            texturePath: "spritesheets/characters/antonio.png",
            atlasPath: "spritesheets/characters/antonio.json",
            legacyPath: "spritesheets/characters/antonio.svg",
        })
        for (const path of Object.values(paths)) expect(existsSync(publicFile(path)), path).toBe(true)
    })

    it("names his creature and the SVG it replaced, with 64x64 source frames for every action and direction", () => {
        const atlas = antonioAtlas()
        const meta = atlas.meta as { creature?: string; legacy?: { path?: string; layout?: string } }
        expect(meta.creature).toBe("antonio")
        expect(meta.legacy).toMatchObject({ path: "spritesheets/characters/antonio.svg", layout: "svg" })
        for (const action of [...loops, ...attacks]) {
            for (const direction of directions) {
                const frames = atlas.animations?.[`${action}_${direction}`]
                expect(frames?.length, `${action}_${direction}`).toBeGreaterThan(0)
                for (const name of frames!) expect(atlas.frames[name]?.sourceSize, name).toEqual({ w: 64, h: 64 })
            }
        }
    })

    it("keeps the SVG timing: each attack has its frame count and impact frame, each loop its length within one tick", () => {
        const atlas = antonioAtlas()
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
                const key = `${action}_${direction}` as const
                const frames = atlas.animations![key]!
                const rate = atlas.clips![key]?.frameRate ?? 0
                expect(frames, key).toHaveLength(svgRow(action).usedFramesPerRow)
                expect(frames.length / rate, key).toBeCloseTo(svgSpritesheetCycleSeconds(action))
            }
        }
        for (const direction of directions) expect(atlas.animations![`casting_${direction}`], direction).toHaveLength(svgRow("casting").usedFramesPerRow)
    })

    it("plays every action from the atlas, with the impact frames the atlas declares", () => {
        const { scene, anims } = createCreatureScene()
        const antonio = buildAntonio(scene)
        const atlas = antonioAtlas()
        const impacts = getJsonAtlasImpactFrames(atlas)
        for (const action of [...loops, ...attacks]) {
            for (const direction of directions) {
                const frames = anims.get(creatureAnimationKey("antonio", action, direction)).frames
                expect(frames.map((frame) => frame.textureFrame), `${action}_${direction}`).toEqual(atlas.animations![`${action}_${direction}`])
            }
        }
        for (const action of attacks) expect(antonio.getAttackAnimationImpactFrame(action)).toBe(impacts.get(action))
    })

    it("repeated units add no animation or texture", () => {
        const { scene, anims } = createCreatureScene()
        buildAntonio(scene, "antonio-1")
        const created = anims.createCalls
        for (let copy = 0; copy < 4; copy++) buildAntonio(scene, `antonio-copy-${copy}`)
        expect(anims.createCalls).toBe(created)
        expect(CreatureVisualRegistry.get("antonio")?.textureKey).toBe("antonio")
    })

    it("keeps the entire silhouette above ground with clearance for every claw and bite", async () => {
        const atlas = antonioAtlas()
        const { data, info } = await sharp(publicFile(rigAtlasPaths(fixture).texturePath)).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
        expect(atlas.meta?.origin).toEqual({ x: 0.5, y: 0.75 })
        expect(atlas.meta?.feet).toEqual({ x: 32, y: 56 })
        for (const [name, { frame, spriteSourceSize }] of Object.entries(atlas.frames)) {
            const bounds = [64, 64, 0, 0]
            for (let y = 0; y < frame.h; y++) for (let x = 0; x < frame.w; x++) {
                if (data[((frame.y + y) * info.width + frame.x + x) * 4 + 3] < OPAQUE_ALPHA) continue
                const left = spriteSourceSize!.x + x
                const top = spriteSourceSize!.y + y
                bounds[0] = Math.min(bounds[0], left)
                bounds[1] = Math.min(bounds[1], top)
                bounds[2] = Math.max(bounds[2], left)
                bounds[3] = Math.max(bounds[3], top)
            }
            const [left, top, right, bottom] = bounds
            expect(left < right && top < bottom && left > 0 && top > 0 && right < 63 && bottom <= atlas.meta!.feet!.y, `${name}: ${bounds}`).toBe(true)
        }
    })

    it("keeps the claws and carapace through all poses and peaks the right effect at each impact", () => {
        for (const view of views) {
            const slots = ANTONIO_SKIN.drawOrder[view].map(id => ANTONIO_SKIN.parts.find(part => part.id === id)!)
            const kit = ["head", "torso", "pelvis", "handL", "handR", "footL", "footR"]
            if (view !== "back") kit.push("jawL", "jawR")
            for (const clip of ANTONIO_SKIN.clips) for (const key of clipTicks(clip.action)) {
                const pose = ANTONIO_POSES[key]
                const visible = slots.filter(part => !part.effect || pose.effects?.[part.effect])
                expect(visible.filter(part => part.layer === "body").map(part => part.bone)).toEqual(expect.arrayContaining(kit))
            }
            expect(slots.filter(part => part.layer === "fx").map(part => part.effect)).toEqual(expect.arrayContaining(["venom", "sparks", "slash"]))
        }
        for (const action of attacks) {
            const keys = clipTicks(action)
            const impact = SVG_SPRITESHEET_IMPACT_FRAMES[action] - 1
            const effect = action === "attacking1" ? "slash" : "sparks"
            expect(keys.slice(1, impact).length).toBeGreaterThanOrEqual(2)
            for (const key of keys.slice(1, impact)) {
                expect(ANTONIO_POSES[key]).not.toEqual(ANTONIO_POSES[keys[0]])
                expect(ANTONIO_POSES[key].effects?.[effect]).toBeUndefined()
            }
            expect(ANTONIO_POSES[keys[impact]].effects?.[effect]).toBe(1)
        }
    })

    it("uses the first idle pose and restores the legacy portrait with the debug switch", async () => {
        expect(portraitPoseName(ANTONIO_SKIN, ANTONIO_POSES)).toBe(clipTicks("idle")[0])
        const path = characterPortraitPath("antonio", new Set())
        expect(path).toBe("portraits/antonio-rig.webp")
        expect(characterPortraitPath("antonio", new Set(["antonio"]))).toBe("portraits/antonio.webp")
        const { data, info } = await sharp(publicFile(path)).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
        expect([info.width, info.height]).toEqual([64, 64])
        expect(opaqueCorners(data, info.width)).toEqual([])
        expect(data.includes(Buffer.from([6, 10, 8, 255]))).toBe(true)
    })

    it.each([false, true])("plays the directional bite and hatches eggs immediately (legacy: %s)", legacy => {
        CreatureVisualRegistry.register("antonio", migratedCreatureVisual("antonio", new Set(legacy ? ["antonio"] : [])))
        const arena = createCombatArena()
        const unit = arena.addPlayer(buildAntonio(arena.scene))
        const target = arena.addEnemy(MonsterRegistry.create("zombie", arena.scene))
        unit.target = target
        const play = vi.spyOn(unit, "play")
        const heal = vi.spyOn(unit, "heal")
        for (const facing of directions) {
            unit.facing = facing
            unit.castAbility()
            expect(play).toHaveBeenCalledWith({ key: `antonio-casting-${facing}`, frameRate: 14, repeat: 0 }, true)
            expect(heal).toHaveBeenCalled()
            expect(unit.casting).toBe(false)
            heal.mockClear()
        }
    })

    it("preserves weighted strike choices and interleaved loot rolls with both visuals", () => {
        const sequence = (legacy: boolean) => {
            CreatureVisualRegistry.register("antonio", migratedCreatureVisual("antonio", new Set(legacy ? ["antonio"] : [])))
            const unit = buildAntonio(createCreatureScene().scene)
            let seed = 81
            const next = () => seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
            const pick = vi.spyOn(Phaser.Math.RND, "weightedPick").mockImplementation(items => items[next() >>> 31])
            const result = Array.from({ length: 10 }, () => [unit.getAttackingAnimation(), next()])
            expect(pick.mock.calls).toEqual(result.map(() => [[1, 2]]))
            expect(result.map(([variant]) => variant)).toEqual(pick.mock.results.map(({ value }) => `attacking${value}`))
            pick.mockRestore()
            return result
        }
        expect(sequence(false)).toEqual(sequence(true))
    })
})

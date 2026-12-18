import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import sharp from "sharp"

// GRI-84: Sorita on her rig atlas and back on her legacy SVG sheet, built for real on the Phaser runtime stub.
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
import { Sorita } from "../../src/game/creature/classes/Sorita"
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
import { SORITA_POSES, SORITA_RIG, SORITA_SKIN } from "../../assets-src/creatures/sorita/sorita.skin"
import { composeFrameSvg, extractSvgContent, visibleParts } from "../../scripts/creature-rig/compose"
import { rasterize } from "../../scripts/creature-rig/render"
import { resolveSoritaDrop } from "../../src/game/creature/classes/SoritaDice"
import { createCombatArena } from "../support/combatArena"
import { createCreatureScene } from "../support/creatureWorld"

void Game

const directions = ["up", "left", "down", "right"] as const
const attacks = ["attacking1", "attacking2"] as const
const loops = ["idle", "walking", "casting"] as const
const views = ["front", "back", "side"] as const
const registered = CreatureVisualRegistry.get("sorita")!
const fixture = { name: "sorita", kind: "character", legacy: "svg" } as const


function publicFile(path: string): string {
    return join(process.cwd(), "public/assets", path)
}

function soritaAtlas(): JsonAtlasData {
    return JSON.parse(readFileSync(publicFile(rigAtlasPaths(fixture).atlasPath), "utf8")) as JsonAtlasData
}

function buildSorita(scene: Game, id = `sorita-${Math.random()}`): Sorita {
    return CharacterRegistry.create("sorita", scene, id) as Sorita
}

function svgRow(key: (typeof SVG_SPRITESHEET_ANIMATIONS)[number]["key"]) {
    return SVG_SPRITESHEET_ANIMATIONS.find((animation) => animation.key === key)!
}

/** Ticks of a clip, holds expanded, as the game plays them. */
function clipTicks(action: string): string[] {
    const clip = SORITA_SKIN.clips.find((entry) => entry.action === action)!
    return clip.frames.flatMap((frame) => Array.from({ length: frame.hold ?? 1 }, () => frame.pose))
}

afterEach(() => {
    CreatureVisualRegistry.register("sorita", registered)
    vi.restoreAllMocks()
})

it("registers the sprite and portrait selected by the installed catalog", () => {
    const migration = rigAtlasMigration("sorita")
    if (migration) expect(migration).toEqual(fixture)
    expect(registered).toBeInstanceOf(migration ? JsonAtlasCreatureVisualDefinition : SvgSpritesheetCreatureVisualDefinition)
    expect(registered.textureKey).toBe("sorita")
    expect(characterPortraitPath("sorita", new Set())).toBe(migration ? "portraits/sorita-rig.webp" : "portraits/sorita.webp")
})

// The scene's preload and the real visual/portrait resolvers share this isolated Vitest module.
function installAtlasFixture() {
    const catalog = RIG_ATLAS_MIGRATIONS as RigAtlasMigration[]
    const original = catalog.slice()
    catalog.splice(0, catalog.length, ...original.filter(({ name }) => name !== fixture.name), fixture)
    CreatureVisualRegistry.register("sorita", migratedCreatureVisual("sorita", new Set()))
    return () => {
        catalog.splice(0, catalog.length, ...original)
    }
}

describe("Sorita on the rig atlas (GRI-84)", () => {
    beforeEach(installAtlasFixture)

    it("writes the atlas next to her legacy SVG sheet, which stays for the reversal", () => {
        const paths = rigAtlasPaths(fixture)
        expect(paths).toEqual({
            texturePath: "spritesheets/characters/sorita.png",
            atlasPath: "spritesheets/characters/sorita.json",
            legacyPath: "spritesheets/characters/sorita.svg",
        })
        for (const path of Object.values(paths)) expect(existsSync(publicFile(path)), path).toBe(true)
    })

    it("names her creature and the SVG it replaced, with 64x64 source frames for every action and direction", () => {
        const atlas = soritaAtlas()
        const meta = atlas.meta as { creature?: string; legacy?: { path?: string; layout?: string } }
        expect(meta.creature).toBe("sorita")
        expect(meta.legacy).toMatchObject({ path: "spritesheets/characters/sorita.svg", layout: "svg" })
        for (const action of [...loops, ...attacks]) {
            for (const direction of directions) {
                const frames = atlas.animations?.[`${action}_${direction}`]
                expect(frames?.length, `${action}_${direction}`).toBeGreaterThan(0)
                for (const name of frames!) expect(atlas.frames[name]?.sourceSize, name).toEqual({ w: 64, h: 64 })
            }
        }
    })

    it("keeps the SVG timing: each attack has its frame count and impact frame, each loop its length within one tick", () => {
        const atlas = soritaAtlas()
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
        const sorita = buildSorita(scene)
        const atlas = soritaAtlas()
        const impacts = getJsonAtlasImpactFrames(atlas)
        for (const action of [...loops, ...attacks]) {
            for (const direction of directions) {
                const frames = anims.get(creatureAnimationKey("sorita", action, direction)).frames
                expect(frames.map((frame) => frame.textureFrame), `${action}_${direction}`).toEqual(atlas.animations![`${action}_${direction}`])
            }
        }
        for (const action of attacks) expect(sorita.getAttackAnimationImpactFrame(action)).toBe(impacts.get(action))
    })

    it("resolves a walking animation for every direction in the atlas and in the legacy SVG", () => {
        const atlas = soritaAtlas()
        const { scene: atlasScene, anims: atlasAnims } = createCreatureScene()
        buildSorita(atlasScene)
        for (const direction of directions) {
            expect(atlasAnims.exists(creatureAnimationKey("sorita", "walking", direction)), direction).toBe(true)
            expect(atlasAnims.get(creatureAnimationKey("sorita", "walking", direction)).frames.length).toBe(atlas.animations![`walking_${direction}`].length)
        }
        CreatureVisualRegistry.register("sorita", migratedCreatureVisual("sorita", new Set(["sorita"])))
        const { scene: legacyScene, anims: legacyAnims } = createCreatureScene()
        buildSorita(legacyScene)
        for (const direction of directions) {
            const key = creatureAnimationKey("sorita", "walking", direction)
            expect(legacyAnims.exists(key), direction).toBe(true)
            expect(legacyAnims.get(key).frames.length).toBe(svgRow("walking").usedFramesPerRow)
        }
    })

    it("repeated units add no animation or texture", () => {
        const { scene, anims } = createCreatureScene()
        buildSorita(scene, "sorita-1")
        const created = anims.createCalls
        for (let copy = 0; copy < 4; copy++) buildSorita(scene, `sorita-copy-${copy}`)
        expect(anims.createCalls).toBe(created)
        expect(CreatureVisualRegistry.get("sorita")?.textureKey).toBe("sorita")
    })


    it.each(attacks)("marks the SVG impact in the source clip of %s", action => {
        const clip = SORITA_SKIN.clips.find(entry => entry.action === action)!
        expect(clip.frames.flatMap((frame, i) => frame.impact ? [i + 1] : [])).toEqual([SVG_SPRITESHEET_IMPACT_FRAMES[action]])
    })

    it.each(loops)("preserves the SVG tick count in the source clip of %s", action => {
        expect(clipTicks(action)).toHaveLength(svgRow(action).usedFramesPerRow)
    })

    it("keeps the dagger in hand and shows the dice and impact effects on the intended ticks", () => {
        for (const view of views) for (const clip of SORITA_SKIN.clips) {
            const ticks = clipTicks(clip.action)
            expect(ticks).toHaveLength(svgRow(clip.action).usedFramesPerRow)
            for (const [index, name] of ticks.entries()) {
                const parts = visibleParts(SORITA_RIG, SORITA_SKIN, SORITA_POSES[name], view).map(({ part }) => part)
                const kit = new Map(parts.map(part => [part.id.slice(2), part.bone]))
                expect(kit.get("dagger"), `${view} ${name}`).toBe(view === "side" ? "handL" : "handR")
                for (const slot of ["head", "coat", "tails", "bootL", "bootR", "handL", "handR"]) expect(kit.has(slot)).toBe(true)
                if (clip.action === "walking" || clip.action === "idle") expect(kit.has("pair")).toBe(true)
                if (clip.action === "casting") {
                    expect(kit.has("rune")).toBe(true)
                    if (index === 3) expect([...kit.keys()]).toEqual(expect.arrayContaining(["six", "sparks"]))
                }
                const hit = (clip.action === "attacking1" || clip.action === "attacking2") && index + 1 === SVG_SPRITESHEET_IMPACT_FRAMES[clip.action]
                expect(kit.has("slash")).toBe(hit)
                expect(kit.has("burst")).toBe(hit)
            }
        }
    })

    it("keeps every posed figure, including its effects, above the feet and clear of the frame edges", async () => {
        const defs = SORITA_SKIN.sources.map(file => extractSvgContent(readFileSync(join("assets-src/creatures/sorita", file), "utf8"))).join("\n")
        const alphaThreshold = 16
        for (const view of views) for (const [name, pose] of Object.entries(SORITA_POSES)) {
            const svg = composeFrameSvg(SORITA_RIG, SORITA_SKIN, defs, pose, view, { layers: "figure", renderSize: 272, margin: 2 })
            const pixels = await rasterize(svg, 68)
            let bottom = -1
            for (let i = 3; i < pixels.length; i += 4) {
                if (pixels[i] <= alphaThreshold) continue
                const x = Math.floor(i / 4) % 68 - 2
                const y = Math.floor(i / 272) - 2
                if (x < 1 || y < 1 || x > 62) throw new Error(`${view} ${name} touches edge at ${x},${y}`)
                bottom = y
            }
            expect(bottom, `${view} ${name}`).toBeLessThanOrEqual(SORITA_RIG.joints[view].root.y)
            expect(bottom).toBeGreaterThan(0)
        }
    }, 30000)

    it.each([false, true])("lands each basic attack exactly once on its SVG impact tick (legacy=%s)", legacy => {
        CreatureVisualRegistry.register("sorita", migratedCreatureVisual("sorita", new Set(legacy ? ["sorita"] : [])))
        const arena = createCombatArena()
        const unit = arena.addPlayer(buildSorita(arena.scene), 0, 0)
        const enemy = arena.addEnemy(MonsterRegistry.create("skeleton", arena.scene), 40, 0)
        unit.target = enemy
        const pick = vi.spyOn(Phaser.Math.RND, "weightedPick")
        const land = vi.spyOn(unit, "landAttack")
        for (const [index, action] of attacks.entries()) {
            pick.mockReturnValueOnce(index + 1)
            land.mockClear()
            unit.attacking = false
            expect(arena.scene.state).toBe("fighting")
            expect(enemy.active).toBe(true)
            const before = enemy.health
            let after = before
            const impact = SVG_SPRITESHEET_IMPACT_FRAMES[action]
            unit.startAttack()
            const key = arena.lastPlay(unit)!
            expect(key).toBe(`sorita-${action}-${unit.facing}`)
            for (let frame = 1; frame <= svgRow(action).usedFramesPerRow; frame++) {
                unit.emit("animationupdate", { key }, { index: frame })
                expect(land).toHaveBeenCalledTimes(frame < impact ? 0 : 1)
                if (frame === impact) {
                    after = enemy.health
                    expect(after).toBeLessThan(before)
                }
                expect(enemy.health).toBe(after)
            }
            unit.emit("animationcomplete", { key })
            expect(land).toHaveBeenCalledTimes(1)
            expect(enemy.health).toBe(after)
        }
    })

    it.each([false, true])("plays Loaded Dice once at 14 fps and hits immediately (legacy=%s)", legacy => {
        CreatureVisualRegistry.register("sorita", migratedCreatureVisual("sorita", new Set(legacy ? ["sorita"] : [])))
        const arena = createCombatArena()
        const unit = arena.addPlayer(buildSorita(arena.scene), 100, 100)
        const enemy = arena.addEnemy(MonsterRegistry.create("zombie", arena.scene), 150, 100)
        unit.target = enemy
        const play = vi.spyOn(unit, "play")
        const damage = vi.spyOn(enemy, "takeDamage")
        expect(arena.scene.state).toBe("fighting")
        expect(enemy.active).toBe(true)
        const before = enemy.health
        unit.castAbility()
        expect(play).toHaveBeenCalledWith({ key: `sorita-casting-${unit.facing}`, frameRate: 14, repeat: 0 }, true)
        expect(damage).toHaveBeenCalledTimes(1)
        expect(enemy.health).toBeLessThan(before)
        expect(unit.casting).toBe(false)
    })

    it.each([false, true])("preserves the seeded variant and subsequent destiny and loot rolls (legacy=%s)", legacy => {
        CreatureVisualRegistry.register("sorita", migratedCreatureVisual("sorita", new Set(legacy ? ["sorita"] : [])))
        const unit = buildSorita(createCreatureScene().scene)
        function stream() {
            let seed = 84
            return () => (seed = seed * 16807 % 2147483647) / 2147483647
        }
        const next = stream(), reference = stream()
        const pick = vi.spyOn(Phaser.Math.RND, "weightedPick").mockImplementation(items => items[Math.floor(next() ** 2 * items.length)])
        vi.spyOn(Phaser.Math, "Between").mockImplementation((min, max) => min + Math.floor(next() * (max - min + 1)))
        for (let i = 0; i < 30; i++) {
            const variant = 1 + Math.floor(reference() ** 2 * 2)
            expect(unit.getAttackingAnimation()).toBe(`attacking${variant}`)
            expect(pick).toHaveBeenNthCalledWith(i + 1, [1, 2])
            expect(unit.rollDestiny(6)).toBe(1 + Math.floor(reference() * 6))
            const loot = 1 + Math.floor(reference() * 100)
            const roll = unit.rollDestiny(100)
            expect(roll).toBe(loot)
            expect(resolveSoritaDrop(roll)).toBe(resolveSoritaDrop(loot))
        }
        expect(pick).toHaveBeenCalledTimes(30)
    })

    it("exports her portrait from the first idle pose in the front view, 64x64 transparent WebP", async () => {
        const firstIdle = SORITA_SKIN.clips.find((clip) => clip.action === "idle")!.frames[0].pose
        expect(SORITA_SKIN.portrait?.pose ?? firstIdle).toBe(firstIdle)
        expect(characterPortraitPath("sorita", new Set())).toBe("portraits/sorita-rig.webp")
        expect(characterPortraitPath("sorita", new Set(["sorita"]))).toBe("portraits/sorita.webp")
        expect(existsSync(publicFile("portraits/sorita-rig.webp"))).toBe(true)
        expect(existsSync(publicFile("portraits/sorita.webp"))).toBe(true)
        const file = publicFile("portraits/sorita-rig.webp")
        const meta = await sharp(file).metadata()
        expect(meta.format).toBe("webp")
        expect({ width: meta.width, height: meta.height }).toEqual({ width: 64, height: 64 })
        expect(meta.hasAlpha).toBe(true)
        const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
        let transparent = 0
        for (let index = 3; index < data.length; index += info.channels) if (data[index] === 0) transparent++
        expect(transparent).toBeGreaterThan(0)
        for (const pixel of [0, 63, 63 * 64, 4095]) expect(data[pixel * 4 + 3]).toBe(0)
    })
})

describe("Sorita back on her legacy SVG sheet (debug menu)", () => {
    beforeEach(installAtlasFixture)

    it("plays the SVG rows with their impact frames, under the same keys", () => {
        const legacy = migratedCreatureVisual("sorita", new Set(["sorita"]))
        expect(legacy).toBeInstanceOf(SvgSpritesheetCreatureVisualDefinition)
        expect(legacy.textureKey).toBe("sorita")
        CreatureVisualRegistry.register("sorita", legacy)
        const { scene, anims } = createCreatureScene()
        const sorita = buildSorita(scene)
        for (const action of attacks) expect(sorita.getAttackAnimationImpactFrame(action)).toBe(SVG_SPRITESHEET_IMPACT_FRAMES[action])
        for (const action of [...loops, ...attacks]) {
            const row = svgRow(action)
            for (const [column, direction] of directions.entries()) {
                const frames = anims.get(creatureAnimationKey("sorita", action, direction)).frames
                const start = row.startingFrame + column * SVG_SPRITESHEET_TOTAL_FRAMES_PER_ROW
                expect(frames.map((frame) => frame.textureFrame), `${action}_${direction}`).toEqual(Array.from({ length: row.usedFramesPerRow }, (_, index) => start + index))
            }
        }
    })

    it("a saved Sorita comes back identical with either visual: saves never store the visual", () => {
        const { scene } = createCreatureScene()
        const withAtlas = buildSorita(scene)
        withAtlas.levelUpTo(2)
        const dto = withAtlas.getDto()

        CreatureVisualRegistry.register("sorita", migratedCreatureVisual("sorita", new Set(["sorita"])))
        const { scene: reloaded } = createCreatureScene()
        const withLegacy = CharacterRegistry.create("sorita", reloaded, dto.id) as Sorita
        withLegacy.loadFromDto(dto)
        expect(withLegacy.getDto()).toEqual(dto)
    })
})

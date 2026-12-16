import { describe, expect, it } from "vitest"
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import {
    RIG_ATLAS_MIGRATIONS,
    characterPortraitPath,
    legacyPortraitPath,
    legacyVisualPath,
    rigAtlasMigration,
    rigAtlasPaths,
    rigPortraitPath,
} from "../../src/game/creature/visual/CreatureVisualMigration"
import {
    LPC_SHOOT_CAST,
    LPC_SPELLCAST_ATTACK,
    LPC_SPRITESHEET_ANIMATIONS,
    LPC_SPRITESHEET_TOTAL_FRAMES_PER_ROW,
    lpcPlayedFrames,
    lpcPlayedRow,
    lpcSpritesheetFrameRate,
} from "../../src/game/creature/visual/LpcSpritesheetLayout"
import { getJsonAtlasImpactFrames, type JsonAtlasData } from "../../src/game/creature/visual/JsonAtlasAnimation"
import { impactFraction } from "../../src/game/creature/visual/SvgSpritesheetLayout"
import { CREATURE_RIGS } from "../../scripts/creature-rig/creatures"
import { clipCycleSeconds, clipImpactFraction, clipProblems, expandClip } from "../../scripts/creature-rig/clips"
import { LPC_SPELLCASTER_TIMING_REFERENCE, LPC_TIMING_REFERENCE, legacyPage, timingReference } from "../../scripts/creature-rig/reference"
import { BANGUELA_CLIPS, BANGUELA_HOVER, BANGUELA_POSES, BANGUELA_RIG } from "../../assets-src/creatures/banguela/banguela.skin"
import { HUMANOID_FEET } from "../../assets-src/creatures/rig/humanoid"
import { apply, solveSkeleton } from "../../scripts/creature-rig/skeleton"
import type { RigView } from "../../scripts/creature-rig/types"
import { legacyAnimationFrames, legacyImpactFrame } from "../../src/preview/previewCompare"
import { compareSources } from "../../src/preview/previewSources"
import { atlasLegacyVisual, groupCreatureFiles, groupRigAtlasFiles } from "../../vite/assetPreviewManifest.mjs"

// GRI-59: Banguela, the first LPC character on a rig atlas, whose class plays its own LPC rows.

const root = process.cwd()
const publicFile = (path: string) => join(root, "public/assets", path)
// The atlas, its clips and its files are checked through the exporter catalog, whether or not the
// game plays them: removing Banguela from `RIG_ATLAS_MIGRATIONS` (the reversal for good) keeps them valid.
const entry = CREATURE_RIGS.find((rig) => rig.name === "banguela")!
const banguela = { name: entry.name, kind: entry.kind, legacy: entry.legacy.layout } as const
const atlas = JSON.parse(readFileSync(publicFile(rigAtlasPaths(banguela).atlasPath), "utf8")) as JsonAtlasData & {
    animations: Record<string, string[]>
    meta: { legacy: { path: string; layout: string; animationSet?: string } }
}

describe("where a rig atlas lives", () => {
    it("an LPC character keeps its sheet: the atlas is <name>-rig beside it, as for monsters", () => {
        expect(banguela).toEqual({ name: "banguela", kind: "character", legacy: "lpc" })
        expect(rigAtlasPaths(banguela)).toEqual({ texturePath: "spritesheets/characters/banguela-rig.png", atlasPath: "spritesheets/characters/banguela-rig.json" })
        expect(legacyVisualPath(banguela)).toBe("spritesheets/characters/banguela.png")
        expect(rigAtlasPaths(banguela).texturePath).not.toBe(legacyVisualPath(banguela))
    })

    it("an SVG character keeps its atlas next to the SVG, and a monster always uses <name>-rig", () => {
        expect(rigAtlasPaths({ name: "dranho", kind: "character", legacy: "svg" })).toEqual({ texturePath: "spritesheets/characters/dranho.png", atlasPath: "spritesheets/characters/dranho.json" })
        expect(legacyVisualPath({ name: "dranho", kind: "character", legacy: "svg" })).toBe("spritesheets/characters/dranho.svg")
        expect(rigAtlasPaths({ name: "zombie", kind: "monster", legacy: "lpc" })).toEqual({ texturePath: "spritesheets/monsters/zombie-rig.png", atlasPath: "spritesheets/monsters/zombie-rig.json" })
        expect(legacyVisualPath({ name: "zombie", kind: "monster", legacy: "lpc" })).toBe("spritesheets/monsters/zombie.png")
    })

    it("the exporter writes every atlas where the game loads it, and the legacy sheet stays in public/", () => {
        for (const migration of RIG_ATLAS_MIGRATIONS) {
            const rig = CREATURE_RIGS.find((candidate) => candidate.name === migration.name)!
            expect({ texturePath: rig.texturePath, atlasPath: rig.atlasPath }, migration.name).toEqual(rigAtlasPaths(migration))
            expect(rig.legacy.path, migration.name).toBe(legacyVisualPath(migration))
            expect(existsSync(publicFile(rig.texturePath)), rig.texturePath).toBe(true)
            expect(existsSync(publicFile(rig.legacy.path)), rig.legacy.path).toBe(true)
        }
    })

    it("the portrait follows the same choice: rig portrait with the atlas, the old one with the legacy visual or without the migration", () => {
        // Removal of the entry is covered with a trimmed list in BanguelaMigrationRemoval.test.ts.
        const migrated = Boolean(rigAtlasMigration("banguela"))
        expect(characterPortraitPath("banguela", new Set())).toBe(migrated ? rigPortraitPath("banguela") : legacyPortraitPath("banguela"))
        expect(characterPortraitPath("banguela", new Set(["banguela"]))).toBe(legacyPortraitPath("banguela"))
        expect(existsSync(publicFile(rigPortraitPath("banguela")))).toBe(true)
        expect(existsSync(publicFile(legacyPortraitPath("banguela")))).toBe(true)
    })
})

describe("the rows the Banguela class plays from its LPC sheet", () => {
    it("the class extracts the shared spellcaster rows, not literals of its own", () => {
        const source = readFileSync(join(root, "src/game/creature/classes/Banguela.ts"), "utf8")
        expect(source).toContain("LPC_SPELLCAST_ATTACK.startingFrame, LPC_SPELLCAST_ATTACK.usedFramesPerRow")
        expect(source).toContain("LPC_SHOOT_CAST.startingFrame, LPC_SHOOT_CAST.usedFramesPerRow")
        expect(source).toContain("this.attackAnimationImpactFrame = LPC_SPELLCAST_ATTACK.impactFrame")
        expect(source).not.toMatch(/extractAnimationsFromSpritesheet\("\w+", \d+/)
    })

    it("lpc-spellcaster plays the spellcast row for every attack and the shooting row as its channel", () => {
        for (const action of ["attacking1", "attacking2"]) expect(lpcPlayedRow(action, "lpc-spellcaster")).toEqual({ ...LPC_SPELLCAST_ATTACK })
        expect(lpcPlayedRow("casting", "lpc-spellcaster")).toEqual({ ...LPC_SHOOT_CAST })
        for (const action of ["idle", "walking"]) expect(lpcPlayedRow(action, "lpc-spellcaster")).toEqual(lpcPlayedRow(action))
        // The default LPC layout is unchanged: standard attacks, no casting row.
        expect(lpcPlayedRow("casting")).toBeUndefined()
        expect(lpcPlayedRow("attacking1")?.startingFrame).toBe(LPC_SPRITESHEET_ANIMATIONS.find((animation) => animation.key === "attacking1")!.startingFrame)
    })

    it("counts the frames the legacy Banguela really plays for the texture comparison", () => {
        const played = (["idle", "walking"] as const).reduce((sum, key) => sum + LPC_SPRITESHEET_ANIMATIONS.find((animation) => animation.key === key)!.usedFramesPerRow, 0)
        expect(lpcPlayedFrames("lpc-spellcaster")).toBe((played + LPC_SPELLCAST_ATTACK.usedFramesPerRow + LPC_SHOOT_CAST.usedFramesPerRow) * 4)
        expect(legacyPage("lpc", { width: LPC_SPRITESHEET_TOTAL_FRAMES_PER_ROW * 64, height: 64 }, "lpc-spellcaster").playedFrames).toBe(lpcPlayedFrames("lpc-spellcaster"))
    })
})

describe("Banguela clips keep the timing of the legacy class", () => {
    it("the timing reference is derived from the class rows: impact of the spellcast attack, loop of the shooting row", () => {
        const attack = LPC_SPELLCAST_ATTACK
        expect(LPC_SPELLCASTER_TIMING_REFERENCE.impactFractions.attacking1).toBeCloseTo((attack.impactFrame - 1) / attack.usedFramesPerRow, 12)
        expect(LPC_SPELLCASTER_TIMING_REFERENCE.impactFractions.attacking2).toBeCloseTo((attack.impactFrame - 1) / attack.usedFramesPerRow, 12)
        expect(LPC_SPELLCASTER_TIMING_REFERENCE.cycles.casting).toBeCloseTo(LPC_SHOOT_CAST.usedFramesPerRow / lpcSpritesheetFrameRate(LPC_SHOOT_CAST.usedFramesPerRow), 12)
        expect(LPC_SPELLCASTER_TIMING_REFERENCE.cycles.idle).toBe(LPC_TIMING_REFERENCE.cycles.idle)
        expect(LPC_SPELLCASTER_TIMING_REFERENCE.cycles.walking).toBe(LPC_TIMING_REFERENCE.cycles.walking)
        expect(timingReference("lpc", "lpc-spellcaster")).toBe(LPC_SPELLCASTER_TIMING_REFERENCE)
        expect(timingReference("lpc")).toBe(LPC_TIMING_REFERENCE)
        expect(entry.timing).toBe(LPC_SPELLCASTER_TIMING_REFERENCE)
        expect(entry.legacy).toEqual({ path: legacyVisualPath(banguela), layout: "lpc", animationSet: "lpc-spellcaster" })
    })

    it("the exporter accepts the clips against that reference and rejects them against the default LPC one", () => {
        expect(clipProblems(BANGUELA_CLIPS, BANGUELA_POSES, LPC_SPELLCASTER_TIMING_REFERENCE)).toEqual([])
        expect(clipProblems(BANGUELA_CLIPS, BANGUELA_POSES, LPC_TIMING_REFERENCE).some((problem) => problem.startsWith("attacking"))).toBe(true)
    })

    it("rejects an attack landing at another moment or a channel of another length", () => {
        const moved = BANGUELA_CLIPS.map((clip) =>
            clip.action === "attacking1" ? { ...clip, frames: clip.frames.map((frame, index) => ({ ...frame, impact: index === 1 })) } : clip
        )
        expect(clipProblems(moved, BANGUELA_POSES, LPC_SPELLCASTER_TIMING_REFERENCE).join("\n")).toMatch(/attacking1: impact lands/)

        const longer = BANGUELA_CLIPS.map((clip) => (clip.action === "casting" ? { ...clip, frameRate: clip.frameRate / 2 } : clip))
        expect(clipProblems(longer, BANGUELA_POSES, LPC_SPELLCASTER_TIMING_REFERENCE).join("\n")).toMatch(/casting: loop lasts/)
    })

    it("each attack anticipates for at least two ticks and follows through after the impact", () => {
        for (const action of ["attacking1", "attacking2"] as const) {
            const clip = expandClip(BANGUELA_CLIPS.find((candidate) => candidate.action === action)!)
            expect(clipImpactFraction(clip)).toBeCloseTo(LPC_SPELLCASTER_TIMING_REFERENCE.impactFractions[action], 9)
            expect(clip.impactFrame! - 1).toBeGreaterThanOrEqual(2)
            expect(clip.sequence.length - clip.impactFrame!).toBeGreaterThanOrEqual(1)
        }
        const casting = expandClip(BANGUELA_CLIPS.find((clip) => clip.action === "casting")!)
        expect(Math.abs(clipCycleSeconds(casting) - LPC_SPELLCASTER_TIMING_REFERENCE.cycles.casting)).toBeLessThanOrEqual(1 / casting.frameRate)
    })

    it("the committed atlas lands both attacks at the legacy moment and names the rows it replaced", () => {
        const impacts = getJsonAtlasImpactFrames(atlas)
        for (const action of ["attacking1", "attacking2"] as const) {
            expect(impactFraction(impacts.get(action)!, atlas.animations[`${action}_down`].length)).toBeCloseTo(LPC_SPELLCASTER_TIMING_REFERENCE.impactFractions[action], 9)
        }
        expect(atlas.meta.legacy).toEqual({ path: "spritesheets/characters/banguela.png", layout: "lpc", animationSet: "lpc-spellcaster" })
    })
})

describe("Banguela is a small dragon, always flying", () => {
    it("is exported as a flying creature, with the clearance of his skin, over the shared feet pivot", () => {
        expect(entry.locomotion).toBe(BANGUELA_HOVER)
        expect(BANGUELA_HOVER.kind).toBe("flying")
        expect(BANGUELA_HOVER.minClearance).toBeGreaterThan(0)
        expect(entry.rig).toBe(BANGUELA_RIG)
        expect(entry.feet).toEqual(HUMANOID_FEET)
        for (const view of ["front", "back", "side"] as const) expect(BANGUELA_RIG.joints[view][BANGUELA_RIG.rootBone]).toEqual(HUMANOID_FEET)
    })

    it("never plants his feet: no pose is built with plantFeet", () => {
        const skin = readFileSync(join(root, "assets-src/creatures/banguela/banguela.skin.ts"), "utf8")
        expect(skin).not.toContain("plantFeet")
    })

    it("keeps every bone of the body above the clearance line in every pose the clips play (through the real rig chain)", () => {
        const ceiling = HUMANOID_FEET.y - BANGUELA_HOVER.minClearance
        // Only the ground contact, the shadow and the channel embers live on the ground.
        const ground = new Set([BANGUELA_RIG.rootBone, "shadow", "fxAura"])
        const played = new Set(BANGUELA_CLIPS.flatMap((clip) => clip.frames.map((frame) => frame.pose)))
        for (const pose of played) {
            for (const view of ["front", "back", "side"] as RigView[]) {
                const world = solveSkeleton(BANGUELA_RIG, BANGUELA_POSES[pose], view)
                for (const [bone, matrix] of world) {
                    if (ground.has(bone)) continue
                    expect(apply(matrix, { x: 0, y: 0 }).y, `${pose} ${view} ${bone}`).toBeLessThan(ceiling)
                }
            }
        }
    })
})

describe("Banguela in /preview", () => {
    it("the current column shows the rows the class plays: the spellcast attack (impact on its last frame) and the shooting channel", () => {
        for (const [column, action] of [
            [0, "attacking1"],
            [2, "attacking2"],
        ] as const) {
            const frames = legacyAnimationFrames("lpc", action, column, "lpc-spellcaster")!
            expect(frames.start).toBe(LPC_SPELLCAST_ATTACK.startingFrame + column * LPC_SPRITESHEET_TOTAL_FRAMES_PER_ROW)
            expect(frames.frameCount).toBe(LPC_SPELLCAST_ATTACK.usedFramesPerRow)
            expect(frames.impactFrame).toBe(LPC_SPELLCAST_ATTACK.impactFrame)
            expect(legacyImpactFrame(action, "lpc", "lpc-spellcaster")).toBe(LPC_SPELLCAST_ATTACK.impactFrame)
        }
        const casting = legacyAnimationFrames("lpc", "casting", 1, "lpc-spellcaster")!
        expect(casting).toMatchObject({ start: LPC_SHOOT_CAST.startingFrame + LPC_SPRITESHEET_TOTAL_FRAMES_PER_ROW, frameCount: LPC_SHOOT_CAST.usedFramesPerRow })
        expect(casting.frameRate).toBe(lpcSpritesheetFrameRate(LPC_SHOOT_CAST.usedFramesPerRow))
        // Other LPC creatures keep the standard rows.
        expect(legacyAnimationFrames("lpc", "casting", 0)).toBeUndefined()
        expect(legacyAnimationFrames("lpc", "attacking1", 0)?.frameCount).toBe(LPC_SPRITESHEET_ANIMATIONS.find((animation) => animation.key === "attacking1")!.usedFramesPerRow)
    })

    it("the manifest lists the atlas under banguela (not banguela-rig), paired with banguela.png and its rows", () => {
        const files = ["banguela.png", "banguela-rig.png", "banguela-rig.json", "dranho.svg", "dranho.png", "dranho.json"]
        const atlases: Record<string, unknown> = { "banguela-rig.json": atlas, "dranho.json": { frames: {}, animations: {}, meta: { creature: "dranho", legacy: { path: "x.svg", layout: "svg" } } } }

        const svgGroups = groupCreatureFiles(files, (file: string) => Boolean(atlases[file]))
        expect(svgGroups.map((group: { name: string }) => group.name)).not.toContain("banguela-rig")

        const rigGroups = groupRigAtlasFiles(
            files.filter((file) => file.startsWith("banguela")),
            (file: string) => atlases[file]
        )
        expect(rigGroups).toEqual([
            {
                name: "banguela",
                atlas: { texture: "banguela-rig.png", json: "banguela-rig.json" },
                legacy: { path: "spritesheets/characters/banguela.png", layout: "lpc", animationSet: "lpc-spellcaster" },
            },
        ])
        expect(atlasLegacyVisual({ meta: { legacy: { path: "x.png", layout: "lpc", animationSet: "unknown" } } })).toEqual({ path: "x.png", layout: "lpc" })
    })

    it("the comparison passes the rows to the legacy column", () => {
        const [legacy] = compareSources({
            type: "creature",
            name: "banguela",
            label: "banguela",
            path: "/x.png",
            atlas: { texture: "/a.png", json: "/a.json" },
            legacy: { path: "/x.png", layout: "lpc", animationSet: "lpc-spellcaster" },
        })
        expect(legacy).toMatchObject({ kind: "legacy", layout: "lpc", animationSet: "lpc-spellcaster" })
        const scene = readFileSync(join(root, "src/preview/PreviewPhaserCanvas.tsx"), "utf8")
        expect(scene).toContain("legacyAnimationFrames(source.layout, animation.key, column, source.animationSet)")
    })
})

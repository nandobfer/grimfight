import { describe, expect, it } from "vitest"
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { CREATURE_RIGS } from "../../scripts/creature-rig/creatures"
import { legacyClassAttackTimingReference, legacyPage, TIMING_REFERENCES } from "../../scripts/creature-rig/reference"
import { RIG_ATLAS_MIGRATIONS, rigAtlasMigration, rigAtlasPaths } from "../../src/game/creature/visual/CreatureVisualMigration"
import { legacyClassAttack, legacyClassAttackImpactFraction, RENO_LEGACY_ATTACK } from "../../src/game/creature/visual/LegacyClassAttacks"
import { LPC_SPRITESHEET_ANIMATIONS, LPC_SPRITESHEET_TOTAL_FRAMES_PER_ROW } from "../../src/game/creature/visual/LpcSpritesheetLayout"
import { legacyAnimationFrames } from "../../src/preview/previewCompare"
import { assetPreviewManifest, atlasLegacyVisual, groupCreatureFiles, splitCharacterRigAtlases } from "../../vite/assetPreviewManifest.mjs"
import type { PreviewAsset } from "../../src/preview/previewAssets"
import { compareSources } from "../../src/preview/previewSources"

// GRI-61: the first character migrated from an LPC sheet. One path rule for the exporter and the game,
// and one contract for the single attack the class played on its legacy sheet.

const publicFile = (path: string) => join(process.cwd(), "public/assets", path)

describe("rig atlas paths: one rule for the exporter and the game", () => {
    it("every exported creature is written where the game loads it from, and its legacy visual stays apart", () => {
        for (const entry of CREATURE_RIGS) {
            const paths = rigAtlasPaths(rigAtlasMigration(entry.name)!)
            expect(entry.texturePath, entry.name).toBe(paths.texturePath)
            expect(entry.atlasPath, entry.name).toBe(paths.atlasPath)
            expect(entry.legacy.path, entry.name).toBe(paths.legacyPath)
            expect(paths.texturePath).not.toBe(paths.legacyPath)
            expect(existsSync(publicFile(paths.legacyPath)), paths.legacyPath).toBe(true)
        }
    })

    it("an LPC character writes `<name>-rig` next to its PNG sheet; SVG characters and monsters keep their paths", () => {
        expect(rigAtlasPaths({ name: "reno", kind: "character", legacy: "lpc" })).toEqual({
            texturePath: "spritesheets/characters/reno-rig.png",
            atlasPath: "spritesheets/characters/reno-rig.json",
            legacyPath: "spritesheets/characters/reno.png",
        })
        expect(rigAtlasPaths({ name: "dranho", kind: "character", legacy: "svg" })).toEqual({
            texturePath: "spritesheets/characters/dranho.png",
            atlasPath: "spritesheets/characters/dranho.json",
            legacyPath: "spritesheets/characters/dranho.svg",
        })
        expect(rigAtlasPaths({ name: "zombie", kind: "monster", legacy: "lpc" })).toEqual({
            texturePath: "spritesheets/monsters/zombie-rig.png",
            atlasPath: "spritesheets/monsters/zombie-rig.json",
            legacyPath: "spritesheets/monsters/zombie.png",
        })
    })

    it("lists Reno as a character that replaced an LPC sheet", () => {
        expect(RIG_ATLAS_MIGRATIONS).toContainEqual({ name: "reno", kind: "character", legacy: "lpc" })
    })
})

describe("legacy class attack contract (Reno's single punch)", () => {
    it("is the creature's own attack: a known LPC row, with the impact inside it", () => {
        expect(legacyClassAttack("reno")).toBe(RENO_LEGACY_ATTACK)
        expect(legacyClassAttack("dranho")).toBeUndefined()
        expect(RENO_LEGACY_ATTACK.startingFrame % LPC_SPRITESHEET_TOTAL_FRAMES_PER_ROW).toBe(0)
        expect(RENO_LEGACY_ATTACK.impactFrame).toBeGreaterThan(1)
        expect(RENO_LEGACY_ATTACK.impactFrame).toBeLessThanOrEqual(RENO_LEGACY_ATTACK.usedFramesPerRow)
    })

    it("sets both rig attacks on its impact moment and keeps the loops of the layout", () => {
        const base = TIMING_REFERENCES.lpc
        const timing = legacyClassAttackTimingReference(base, RENO_LEGACY_ATTACK)
        const fraction = legacyClassAttackImpactFraction(RENO_LEGACY_ATTACK)
        expect(timing.impactFractions).toEqual({ attacking1: fraction, attacking2: fraction })
        expect(timing.cycles).toEqual(base.cycles)
        const reno = CREATURE_RIGS.find((entry) => entry.name === "reno")!
        expect(reno.timing).toEqual(timing)
        expect(reno.legacy.attack).toEqual(RENO_LEGACY_ATTACK)
    })

    it("the legacy page counts the frames the class really plays: its attack in place of the layout's attack rows", () => {
        const measured = { width: LPC_SPRITESHEET_TOTAL_FRAMES_PER_ROW * 64, height: 64 * 54 }
        const loops = LPC_SPRITESHEET_ANIMATIONS.filter((animation) => animation.key === "idle" || animation.key === "walking").reduce((sum, animation) => sum + animation.usedFramesPerRow, 0)
        expect(legacyPage("lpc", measured, RENO_LEGACY_ATTACK).playedFrames).toBe((loops + RENO_LEGACY_ATTACK.usedFramesPerRow) * 4)
        const all = LPC_SPRITESHEET_ANIMATIONS.reduce((sum, animation) => sum + animation.usedFramesPerRow, 0)
        expect(legacyPage("lpc", measured).playedFrames).toBe(all * 4)
    })
})

describe("preview of a class with its own legacy attack", () => {
    it("shows the class attack (row, frames and impact) in both attack rows, and no casting", () => {
        for (const action of ["attacking1", "attacking2"]) {
            for (let column = 0; column < 4; column++) {
                const frames = legacyAnimationFrames("lpc", action, column, RENO_LEGACY_ATTACK)!
                const start = RENO_LEGACY_ATTACK.startingFrame + column * LPC_SPRITESHEET_TOTAL_FRAMES_PER_ROW
                expect(frames).toMatchObject({ start, end: start + RENO_LEGACY_ATTACK.usedFramesPerRow - 1, frameCount: RENO_LEGACY_ATTACK.usedFramesPerRow, impactFrame: RENO_LEGACY_ATTACK.impactFrame })
            }
        }
        expect(legacyAnimationFrames("lpc", "casting", 0, RENO_LEGACY_ATTACK)).toBeUndefined()
        // Loops still come from the layout.
        expect(legacyAnimationFrames("lpc", "walking", 2, RENO_LEGACY_ATTACK)).toEqual(legacyAnimationFrames("lpc", "walking", 2))
    })

    it("the manifest lists `reno-rig.{png,json}` as Reno (never as a creature named reno-rig), with its legacy attack", () => {
        const atlases: Record<string, unknown> = {
            "reno-rig.json": { frames: {}, animations: {}, meta: { creature: "reno", legacy: { path: "spritesheets/characters/reno.png", layout: "lpc", attack: RENO_LEGACY_ATTACK } } },
            "dranho.json": { frames: {}, animations: {}, meta: { creature: "dranho", legacy: { path: "spritesheets/characters/dranho.svg", layout: "svg" } } },
        }
        const files = ["reno-rig.json", "reno-rig.png", "reno.png", "dranho.json", "dranho.png", "dranho.svg", "nala.svg"]
        const { rigAtlases, rest } = splitCharacterRigAtlases(files, (file: string) => atlases[file])

        expect(rigAtlases.map((group) => group.name)).toEqual(["reno"])
        expect(rigAtlases[0].legacy).toEqual({ path: "spritesheets/characters/reno.png", layout: "lpc", attack: RENO_LEGACY_ATTACK })
        const svgGroups = groupCreatureFiles(rest, (file: string) => Boolean(atlases[file]))
        expect(svgGroups.map((group) => group.name)).toEqual(["dranho", "nala"])
    })

    it("carries Reno's legacy attack from the real manifest through compareSources to the legacy frames of both attack rows", () => {
        // The manifest the preview imports, built from the committed files under public/assets.
        const plugin = assetPreviewManifest()
        const id = plugin.resolveId("virtual:asset-preview-manifest")!
        const code = plugin.load(id)!
        const manifest = JSON.parse(code.replace(/^export default /, "")) as { creatures: Omit<PreviewAsset, "type">[] }
        expect(manifest.creatures.map((asset) => asset.name)).not.toContain("reno-rig")
        const reno = manifest.creatures.find((asset) => asset.name === "reno")
        expect(reno?.atlas?.json).toMatch(/^\/assets\/spritesheets\/characters\/reno-rig\.json\?v=/)

        const legacy = compareSources({ ...reno!, type: "creature" }).find((source) => source.kind === "legacy")
        expect(legacy?.kind === "legacy" && legacy.path).toMatch(/^\/assets\/spritesheets\/characters\/reno\.png\?v=/)
        if (legacy?.kind !== "legacy") throw new Error("Reno has no legacy source")
        expect(legacy.attack).toEqual(RENO_LEGACY_ATTACK)
        for (const action of ["attacking1", "attacking2"]) {
            for (let column = 0; column < 4; column++) {
                const frames = legacyAnimationFrames(legacy.layout, action, column, legacy.attack)!
                expect(frames.start, `${action} ${column}`).toBe(RENO_LEGACY_ATTACK.startingFrame + column * LPC_SPRITESHEET_TOTAL_FRAMES_PER_ROW)
                expect(frames.frameCount).toBe(RENO_LEGACY_ATTACK.usedFramesPerRow)
                expect(frames.impactFrame).toBe(RENO_LEGACY_ATTACK.impactFrame)
            }
        }

        // The comparison scene hands each legacy source's attack to the frame ranges it plays.
        const scene = readFileSync(join(process.cwd(), "src/preview/PreviewPhaserCanvas.tsx"), "utf8")
        expect(scene).toContain("legacyAnimationFrames(source.layout, animation.key, column, source.attack)")
    })

    it("drops a malformed legacy attack instead of guessing frames", () => {
        expect(atlasLegacyVisual({ meta: { legacy: { path: "x.png", layout: "lpc", attack: { action: "attacking", startingFrame: 52, usedFramesPerRow: 8, impactFrame: 9 } } } })).toEqual({ path: "x.png", layout: "lpc" })
        expect(atlasLegacyVisual({ meta: { legacy: { path: "x.png", layout: "lpc", attack: { action: "slash" } } } })).toEqual({ path: "x.png", layout: "lpc" })
    })
})

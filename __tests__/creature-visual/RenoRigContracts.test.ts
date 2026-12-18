import { describe, expect, it } from "vitest"
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { CREATURE_RIGS, exportedRigMigration } from "../../scripts/creature-rig/creatures"
import { legacyPage, lpcTimingReference, TIMING_REFERENCES } from "../../scripts/creature-rig/reference"
import { RIG_ATLAS_MIGRATIONS, rigAtlasMigration, rigAtlasPaths } from "../../src/game/creature/visual/CreatureVisualMigration"
import { RENO_LEGACY_ATTACK, RENO_LEGACY_ATTACK_ROWS } from "../../src/game/creature/visual/LegacyClassAttacks"
import { LPC_SPRITESHEET_ANIMATIONS, LPC_SPRITESHEET_TOTAL_FRAMES_PER_ROW, lpcAttackRowImpactFraction } from "../../src/game/creature/visual/LpcSpritesheetLayout"
import { legacyAnimationFrames } from "../../src/preview/previewCompare"
import { assetPreviewManifest } from "../../vite/assetPreviewManifest.mjs"
import type { PreviewAsset } from "../../src/preview/previewAssets"
import { compareSources } from "../../src/preview/previewSources"

// GRI-61: the first character migrated from an LPC sheet with a single legacy attack of its own. It
// goes through the shared contracts already on main: `rigAtlasPaths` for the files and the LPC
// attack rows (`LpcAttackRows`, as the Demonic's shooting row) for the exporter timing and the preview.

const publicFile = (path: string) => join(process.cwd(), "public/assets", path)

describe("rig atlas paths: one rule for the exporter and the game", () => {
    it("every exported creature is written where the game loads it from, and its legacy visual stays apart", () => {
        for (const entry of CREATURE_RIGS) {
            // From the entry itself: a form texture (Helyna's bear and jaguar) has no migration entry of its own.
            const paths = rigAtlasPaths(exportedRigMigration(entry))
            expect(entry.texturePath, entry.name).toBe(paths.texturePath)
            expect(entry.atlasPath, entry.name).toBe(paths.atlasPath)
            expect(entry.legacy.path, entry.name).toBe(paths.legacyPath)
            expect(paths.texturePath).not.toBe(paths.legacyPath)
            if (entry.legacy.layout === "procedural") expect(paths.legacyPath).toBeUndefined()
            else expect(existsSync(publicFile(paths.legacyPath!)), paths.legacyPath).toBe(true)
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

describe("Reno's single legacy attack on the shared LPC attack-row contract", () => {
    it("is one LPC row, with the impact inside it, standing for both attacks", () => {
        expect(RENO_LEGACY_ATTACK.startingFrame % LPC_SPRITESHEET_TOTAL_FRAMES_PER_ROW).toBe(0)
        expect(RENO_LEGACY_ATTACK.impactFrame).toBeGreaterThan(1)
        expect(RENO_LEGACY_ATTACK.impactFrame).toBeLessThanOrEqual(RENO_LEGACY_ATTACK.usedFramesPerRow)
        expect(RENO_LEGACY_ATTACK_ROWS).toEqual({ attacking1: RENO_LEGACY_ATTACK, attacking2: RENO_LEGACY_ATTACK })
    })

    it("sets both rig attacks on its impact moment and keeps the loops of the layout", () => {
        const timing = lpcTimingReference(RENO_LEGACY_ATTACK_ROWS)
        const fraction = lpcAttackRowImpactFraction(RENO_LEGACY_ATTACK)
        expect(timing.impactFractions).toEqual({ attacking1: fraction, attacking2: fraction })
        expect(timing.cycles).toEqual(TIMING_REFERENCES.lpc.cycles)
        const reno = CREATURE_RIGS.find((entry) => entry.name === "reno")!
        expect(reno.timing).toEqual(timing)
        expect(reno.legacy.attacks).toEqual(RENO_LEGACY_ATTACK_ROWS)
    })

    it("the committed atlas declares it in `meta.legacy.attacks`", () => {
        const atlas = JSON.parse(readFileSync(publicFile(rigAtlasPaths(rigAtlasMigration("reno")!).atlasPath), "utf8")) as { meta: { legacy: unknown } }
        expect(atlas.meta.legacy).toEqual({ path: "spritesheets/characters/reno.png", layout: "lpc", attacks: RENO_LEGACY_ATTACK_ROWS })
    })

    it("the legacy page counts the frames the class really plays: its single row once", () => {
        const measured = { width: LPC_SPRITESHEET_TOTAL_FRAMES_PER_ROW * 64, height: 64 * 54 }
        const loops = LPC_SPRITESHEET_ANIMATIONS.filter((animation) => animation.key === "idle" || animation.key === "walking").reduce((sum, animation) => sum + animation.usedFramesPerRow, 0)
        expect(legacyPage("lpc", measured, RENO_LEGACY_ATTACK_ROWS).playedFrames).toBe((loops + RENO_LEGACY_ATTACK.usedFramesPerRow) * 4)
    })
})

describe("preview of Reno", () => {
    it("carries the legacy attack from the real manifest through compareSources to the legacy frames of both attack rows", () => {
        // The manifest the preview imports, built from the committed files under public/assets.
        const plugin = assetPreviewManifest()
        const id = plugin.resolveId("virtual:asset-preview-manifest")!
        const code = plugin.load(id)!
        const manifest = JSON.parse(code.replace(/^export default /, "")) as { creatures: Omit<PreviewAsset, "type">[] }
        expect(manifest.creatures.map((asset) => asset.name)).not.toContain("reno-rig")
        const reno = manifest.creatures.find((asset) => asset.name === "reno")
        expect(reno?.atlas?.json).toMatch(/^\/assets\/spritesheets\/characters\/reno-rig\.json\?v=/)

        const legacy = compareSources({ ...reno!, type: "creature" }).find((source) => source.kind === "legacy")
        if (legacy?.kind !== "legacy") throw new Error("Reno has no legacy source")
        expect(legacy.path).toMatch(/^\/assets\/spritesheets\/characters\/reno\.png\?v=/)
        expect(legacy.attacks).toEqual(RENO_LEGACY_ATTACK_ROWS)
        for (const action of ["attacking1", "attacking2"]) {
            for (let column = 0; column < 4; column++) {
                const frames = legacyAnimationFrames(legacy.layout, action, column, undefined, legacy.attacks)!
                expect(frames.start, `${action} ${column}`).toBe(RENO_LEGACY_ATTACK.startingFrame + column * LPC_SPRITESHEET_TOTAL_FRAMES_PER_ROW)
                expect(frames.frameCount).toBe(RENO_LEGACY_ATTACK.usedFramesPerRow)
                expect(frames.impactFrame).toBe(RENO_LEGACY_ATTACK.impactFrame)
            }
        }
        expect(legacyAnimationFrames(legacy.layout, "casting", 0, undefined, legacy.attacks)).toBeUndefined()
    })
})

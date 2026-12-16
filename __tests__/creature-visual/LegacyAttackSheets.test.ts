import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import sharp from "sharp"
import { describe, expect, it } from "vitest"
import { LEGACY_ATTACK_SHEETS, legacyAttackImpactFraction, legacyAttackSheet } from "../../src/game/creature/visual/LegacyAttackSheets"
import { CREATURE_RIGS } from "../../scripts/creature-rig/creatures"
import { clipImpactFraction, expandClip } from "../../scripts/creature-rig/clips"

const publicAssets = join(process.cwd(), "public/assets")
const preloader = readFileSync(join(process.cwd(), "src/game/scenes/Preloader.ts"), "utf8")

// Legacy attack sheets larger than the 64x64 frame (GRI-57 pattern, GRI-66): the legacy LPC visual
// loads them, the rig atlas replaces them.
describe.each(LEGACY_ATTACK_SHEETS.map((sheet) => [sheet.creature, sheet] as const))("%s legacy attack sheet", (creature, sheet) => {
    it("stays in public/ for the reversal, with the grid the class reads", async () => {
        const file = join(publicAssets, sheet.path)
        expect(existsSync(file)).toBe(true)
        const { width, height } = await sharp(file).metadata()
        expect(width).toBe(sheet.frameSize * sheet.totalFramesPerRow)
        // Four direction rows (up, left, down, right).
        expect(height).toBe(sheet.frameSize * 4)
        expect(sheet.startingFrame + sheet.usedFramesPerRow).toBeLessThanOrEqual(sheet.totalFramesPerRow + 1)
        expect(sheet.impactFrame).toBeGreaterThanOrEqual(1)
        expect(sheet.impactFrame).toBeLessThanOrEqual(sheet.usedFramesPerRow)
        expect(legacyAttackSheet(creature)).toBe(sheet)
    })

    it("is loaded only by the legacy visual, never by the Preloader for every page", () => {
        expect(preloader).not.toContain(sheet.textureKey)
        expect(preloader).not.toContain(sheet.path.split("/").pop()!)
    })

    it("is replaced by two rig attacks that land at the sheet's impact moment and may paint past the frame", () => {
        const entry = CREATURE_RIGS.find((rig) => rig.name === creature)!
        expect(entry.legacyAttack).toBe(sheet)
        expect(entry.texturePath).toBe(`spritesheets/characters/${creature}-rig.png`)
        expect(entry.legacy).toMatchObject({ path: `spritesheets/characters/${creature}.png`, layout: "lpc" })
        for (const action of ["attacking1", "attacking2"] as const) {
            const clip = entry.skin.clips.find((candidate) => candidate.action === action)!
            expect(clipImpactFraction(expandClip(clip))).toBeCloseTo(legacyAttackImpactFraction(sheet), 9)
            expect(entry.drawMargins?.[action]).toBeGreaterThan(0)
        }
        for (const action of ["idle", "walking", "casting"] as const) expect(entry.drawMargins?.[action] ?? 0).toBe(0)
    })
})

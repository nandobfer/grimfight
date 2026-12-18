import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import sharp from "sharp"
import { describe, expect, it } from "vitest"
import {
    ARTHAS_ATTACK_SHEET,
    FREUD_ATTACK_SHEET,
    LALATINA_ATTACK_SHEET,
    LEGACY_ATTACK_ACTIONS,
    STATIKK_ATTACK_SHEET,
    LEGACY_ATTACK_SHEETS,
    legacyAttackFrames,
    legacyAttackImpactFraction,
    legacyAttackPlayedFrames,
    legacyAttackPlayedRows,
    legacyAttackRow,
    legacyAttackSheet,
    type LegacyAttackSheet,
} from "../../src/game/creature/visual/LegacyAttackSheets"
import { CREATURE_RIGS } from "../../scripts/creature-rig/creatures"
import { clipImpactFraction, expandClip } from "../../scripts/creature-rig/clips"
import { legacyAttackTimingReference, TIMING_REFERENCES } from "../../scripts/creature-rig/reference"

const publicAssets = join(process.cwd(), "public/assets")
const preloader = readFileSync(join(process.cwd(), "src/game/scenes/Preloader.ts"), "utf8")

// Legacy attack sheets larger than the 64x64 frame (GRI-57 pattern, GRI-66, GRI-68): the legacy LPC
// visual loads them, the rig atlas replaces them.
describe.each(LEGACY_ATTACK_SHEETS.map((sheet) => [sheet.creature, sheet] as const))("%s legacy attack sheet", (creature, sheet) => {
    it("stays in public/ for the reversal, with the grid the class reads", async () => {
        const file = join(publicAssets, sheet.path)
        expect(existsSync(file)).toBe(true)
        const { width, height } = await sharp(file).metadata()
        expect(width).toBe(sheet.frameSize * sheet.totalFramesPerRow)
        const sheetRows = height! / sheet.frameSize
        expect(Number.isInteger(sheetRows)).toBe(true)
        for (const row of legacyAttackPlayedRows(sheet)) {
            // The row fits its sheet row, and its four direction rows (up, left, down, right) exist.
            expect((row.startingFrame % sheet.totalFramesPerRow) + row.usedFramesPerRow).toBeLessThanOrEqual(sheet.totalFramesPerRow)
            expect(Math.floor(row.startingFrame / sheet.totalFramesPerRow) + 4).toBeLessThanOrEqual(sheetRows)
            expect(row.impactFrame).toBeGreaterThanOrEqual(1)
            expect(row.impactFrame).toBeLessThanOrEqual(row.usedFramesPerRow)
        }
        expect(legacyAttackSheet(creature)).toBe(sheet)
    })

    it("is loaded only by the legacy visual, never by the Preloader for every page", () => {
        expect(preloader).not.toContain(sheet.textureKey)
        expect(preloader).not.toContain(sheet.path.split("/").pop()!)
    })

    it("is replaced by two rig attacks that land at their row's impact moment and may paint past the frame", () => {
        const entry = CREATURE_RIGS.find((rig) => rig.name === creature)!
        expect(entry.legacyAttack).toBe(sheet)
        expect(entry.texturePath).toBe(`spritesheets/characters/${creature}-rig.png`)
        expect(entry.legacy).toMatchObject({ path: `spritesheets/characters/${creature}.png`, layout: "lpc" })
        for (const action of LEGACY_ATTACK_ACTIONS) {
            const clip = entry.skin.clips.find((candidate) => candidate.action === action)!
            expect(clipImpactFraction(expandClip(clip))).toBeCloseTo(legacyAttackImpactFraction(sheet, action), 9)
            expect(entry.timing.impactFractions[action]).toBeCloseTo(legacyAttackImpactFraction(sheet, action), 9)
            expect(entry.drawMargins?.[action]).toBeGreaterThan(0)
        }
        for (const action of ["idle", "walking"] as const) expect(entry.drawMargins?.[action] ?? 0).toBe(0)
        // Owner decision (GRI-90, D2): only Arthas raises Frostmourne past the frame in his casting loop.
        if (creature === "arthas") expect(entry.drawMargins?.casting).toBeGreaterThan(0)
        else expect(entry.drawMargins?.casting ?? 0).toBe(0)
    })
})

describe("legacy attack rows (GRI-68)", () => {
    const singleRow = [ARTHAS_ATTACK_SHEET, LALATINA_ATTACK_SHEET]

    it("keeps single-row sheets on their one row for both attacks and for calls without an action", () => {
        for (const sheet of singleRow) {
            expect(sheet.rows).toBeUndefined()
            const row = { startingFrame: sheet.startingFrame, usedFramesPerRow: sheet.usedFramesPerRow, impactFrame: sheet.impactFrame }
            expect(legacyAttackRow(sheet)).toEqual(row)
            for (const action of LEGACY_ATTACK_ACTIONS) {
                expect(legacyAttackRow(sheet, action)).toEqual(row)
                expect(legacyAttackImpactFraction(sheet, action)).toBe(legacyAttackImpactFraction(sheet))
                for (let column = 0; column < 4; column++) expect(legacyAttackFrames(sheet, column, action)).toEqual(legacyAttackFrames(sheet, column))
            }
            expect(legacyAttackImpactFraction(sheet)).toBe((sheet.impactFrame - 1) / sheet.usedFramesPerRow)
            expect(legacyAttackPlayedFrames(sheet)).toBe(sheet.usedFramesPerRow * 4)
            // Both rig attacks keep the same impact moment, as before the rows existed.
            const timing = legacyAttackTimingReference(TIMING_REFERENCES.lpc, sheet)
            expect(timing.impactFractions.attacking1).toBe(legacyAttackImpactFraction(sheet))
            expect(timing.impactFractions.attacking2).toBe(legacyAttackImpactFraction(sheet))
            expect(timing.cycles).toEqual(TIMING_REFERENCES.lpc.cycles)
        }
    })

    it.each([FREUD_ATTACK_SHEET, STATIKK_ATTACK_SHEET].map((sheet) => [sheet.creature, sheet] as const))("resolves each %s attack to the row, frames and impact his class plays", (_creature, sheet: LegacyAttackSheet) => {
        const rows = sheet.rows!
        for (const action of LEGACY_ATTACK_ACTIONS) {
            expect(legacyAttackRow(sheet, action)).toBe(rows[action])
            for (let column = 0; column < 4; column++) {
                const start = rows[action].startingFrame + column * sheet.totalFramesPerRow
                expect(legacyAttackFrames(sheet, column, action)).toEqual({
                    start,
                    end: start + rows[action].usedFramesPerRow - 1,
                    frameCount: rows[action].usedFramesPerRow,
                    impactFrame: rows[action].impactFrame,
                })
            }
        }
        // The two attacks are distinct rows, so each keeps its own impact moment.
        expect(rows.attacking1.startingFrame).not.toBe(rows.attacking2.startingFrame)
        const timing = legacyAttackTimingReference(TIMING_REFERENCES.lpc, sheet)
        for (const action of LEGACY_ATTACK_ACTIONS) {
            expect(timing.impactFractions[action]).toBe((rows[action].impactFrame - 1) / rows[action].usedFramesPerRow)
        }
        expect(timing.impactFractions.attacking1).not.toBe(timing.impactFractions.attacking2)
        // Inventory: every played row counts, in the four directions.
        expect(legacyAttackPlayedFrames(sheet)).toBe((rows.attacking1.usedFramesPerRow + rows.attacking2.usedFramesPerRow) * 4)
    })

    it("counts a row both attacks share once", () => {
        const row = { startingFrame: 1, usedFramesPerRow: 5, impactFrame: 3 }
        const shared: LegacyAttackSheet = { ...FREUD_ATTACK_SHEET, rows: { attacking1: row, attacking2: row } }
        expect(legacyAttackPlayedRows(shared)).toEqual([row])
        expect(legacyAttackPlayedFrames(shared)).toBe(row.usedFramesPerRow * 4)
    })

    it("gives the exporter and the preview the same rows: the atlas JSON declares them under meta.legacy.attack", () => {
        for (const sheet of [FREUD_ATTACK_SHEET, STATIKK_ATTACK_SHEET]) {
            const entry = CREATURE_RIGS.find((rig) => rig.name === sheet.creature)!
            expect(entry.legacy.attack).toMatchObject({ path: sheet.path, frameSize: sheet.frameSize, rows: sheet.rows })
            const json = JSON.parse(readFileSync(join(publicAssets, `spritesheets/characters/${sheet.creature}-rig.json`), "utf8"))
            expect(json.meta.legacy.attack.rows).toEqual(sheet.rows)
        }
        // Single-row atlases never gain the field.
        for (const name of ["arthas", "lalatina"]) {
            const single = JSON.parse(readFileSync(join(publicAssets, `spritesheets/characters/${name}-rig.json`), "utf8"))
            expect(single.meta.legacy.attack).not.toHaveProperty("rows")
        }
    })
})

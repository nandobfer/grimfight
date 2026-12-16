import { afterAll, describe, expect, it } from "vitest"
import { spawnSync } from "node:child_process"
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import sharp from "sharp"
import { CREATURE_RIGS } from "../../scripts/creature-rig/creatures"
import { decodePortrait, encodePortraitWebp, PORTRAIT_SIZE } from "../../scripts/creature-rig/portrait"
import { legacyPortraitPath } from "../../src/game/creature/visual/CreatureVisualMigration"

// The real exporter (`pnpm atlas:creatures`) run on one character, writing into a temporary
// public directory: it writes the portrait and its sheets, and --check rejects a missing or stale one.
const entry = CREATURE_RIGS.find((creature) => creature.name === "dranho")!
const portraitPath = entry.portraitPath!
const root = mkdtempSync(join(tmpdir(), "gri87-exporter-"))
const publicDir = join(root, "public")
const sheets = join(root, "sheets")

function exporter(...args: string[]) {
    const result = spawnSync(process.execPath, ["scripts/build-creature-atlases.ts", "--only", entry.name, ...args], {
        cwd: process.cwd(),
        env: { ...process.env, CREATURE_ATLAS_PUBLIC_DIR: publicDir },
        encoding: "utf8",
    })
    return { status: result.status, output: `${result.stdout}\n${result.stderr}` }
}

afterAll(() => rmSync(root, { recursive: true, force: true }))

describe("creature atlas exporter: portraits", () => {
    it("writes the rig portrait and its inspection sheets, and --check accepts what it wrote", { timeout: 120000 }, async () => {
        // The legacy portrait is read for the old x new sheet.
        mkdirSync(join(publicDir, "portraits"), { recursive: true })
        copyFileSync(join(process.cwd(), "public/assets", legacyPortraitPath(entry.name)), join(publicDir, legacyPortraitPath(entry.name)))

        const written = exporter("--sheet", sheets)
        expect(written.status, written.output).toBe(0)

        const file = join(publicDir, portraitPath)
        expect(existsSync(file)).toBe(true)
        const portrait = await decodePortrait(file)
        const committed = await decodePortrait(join(process.cwd(), "public/assets", portraitPath))
        expect([portrait.width, portrait.height]).toEqual([PORTRAIT_SIZE, PORTRAIT_SIZE])
        expect(Buffer.compare(Buffer.from(portrait.data), Buffer.from(committed.data))).toBe(0)

        const zoomed = await sharp(join(sheets, `${entry.name}-portrait-4x.png`)).metadata()
        expect([zoomed.width, zoomed.height]).toEqual([PORTRAIT_SIZE * 4, PORTRAIT_SIZE * 4])
        const sizes = await sharp(join(sheets, `${entry.name}-portrait-sizes.png`)).metadata()
        // Two rows (legacy and rig), each at least one full-size portrait tall.
        expect(sizes.height).toBeGreaterThan(PORTRAIT_SIZE * 2)

        const checked = exporter("--check")
        expect(checked.status, checked.output).toBe(0)
    })

    it("--check rejects a missing portrait and one with different pixels", { timeout: 120000 }, async () => {
        const file = join(publicDir, portraitPath)
        const original = await decodePortrait(file)

        rmSync(file)
        const missing = exporter("--check")
        expect(missing.status).not.toBe(0)
        expect(missing.output).toContain(`${entry.name}: portrait ${portraitPath} is missing`)

        const stale = new Uint8Array(original.data)
        const center = ((PORTRAIT_SIZE / 2) * PORTRAIT_SIZE + PORTRAIT_SIZE / 2) * 4
        stale[center] = 255 - stale[center]
        writeFileSync(file, await encodePortraitWebp(stale))
        const differs = exporter("--check")
        expect(differs.status).not.toBe(0)
        expect(differs.output).toContain(`${entry.name}: portrait pixels differ`)
    })
})

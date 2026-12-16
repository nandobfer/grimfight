import { afterEach, describe, expect, it } from "vitest"
import { spawnSync } from "node:child_process"
import { copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import sharp from "sharp"
import { CREATURE_RIGS } from "../../scripts/creature-rig/creatures"
import { decodePortrait, encodePortraitWebp, PORTRAIT_SIZE } from "../../scripts/creature-rig/portrait"
import { legacyPortraitPath } from "../../src/game/creature/visual/CreatureVisualMigration"

// The real exporter (`pnpm atlas:creatures`) writing into a temporary public directory
// (CREATURE_ATLAS_PUBLIC_DIR): it writes the portraits and their sheets, leaves the inventory
// alone, and --check rejects a missing or stale portrait. One test, because every step works on the
// files the previous one wrote. The exporter runs from an isolated root (a copy of scripts/, links
// to the read-only sources and node_modules, and a copy of the inventory), so even a regression that
// writes the inventory only touches the fixture copy, never the worktree.
const entry = CREATURE_RIGS.find((creature) => creature.name === "dranho")!
const portraitPath = entry.portraitPath!
const PUBLIC_ASSETS = join(process.cwd(), "public/assets")
const INVENTORY_PATH = "docs/evidence/gri-36/inventory.json"
let root: string | undefined

/** Isolated exporter root: the script is copied (its ROOT is the fixture), the sources it only reads are linked. */
function createFixtureRoot(fixture: string) {
    cpSync(join(process.cwd(), "scripts"), join(fixture, "scripts"), { recursive: true })
    for (const source of ["src", "assets-src", "node_modules"]) symlinkSync(join(process.cwd(), source), join(fixture, source), "dir")
    mkdirSync(dirname(join(fixture, INVENTORY_PATH)), { recursive: true })
    copyFileSync(join(process.cwd(), INVENTORY_PATH), join(fixture, INVENTORY_PATH))
}

function exporter(publicDir: string, ...args: string[]) {
    const result = spawnSync(process.execPath, ["scripts/build-creature-atlases.ts", ...args], {
        cwd: root,
        env: { ...process.env, CREATURE_ATLAS_PUBLIC_DIR: publicDir },
        encoding: "utf8",
    })
    return { status: result.status, output: `${result.stdout}\n${result.stderr}` }
}

function copyFromPublic(publicDir: string, path: string) {
    mkdirSync(dirname(join(publicDir, path)), { recursive: true })
    copyFileSync(join(PUBLIC_ASSETS, path), join(publicDir, path))
}

afterEach(() => {
    if (root) rmSync(root, { recursive: true, force: true })
    root = undefined
})

describe("creature atlas exporter: portraits", () => {
    it("writes the portraits and their sheets without touching the inventory, and --check rejects a missing or stale portrait", { timeout: 600000 }, async () => {
        root = mkdtempSync(join(tmpdir(), "gri87-exporter-"))
        createFixtureRoot(root)
        const publicDir = join(root, "public")
        const sheets = join(root, "sheets")
        const inventory = join(root, INVENTORY_PATH)
        // Only what the export reads: the legacy portrait (old x new sheet) and the zombie LPC sheet (inventory size).
        copyFromPublic(publicDir, legacyPortraitPath(entry.name))
        for (const creature of CREATURE_RIGS.filter((rig) => rig.legacy.layout === "lpc")) {
            copyFromPublic(publicDir, creature.legacy.path)
            if (creature.legacyAttack) copyFromPublic(publicDir, creature.legacyAttack.path)
        }
        const inventoryBefore = readFileSync(inventory, "utf8")

        // 1. Full export, redirected.
        const written = exporter(publicDir, "--sheet", sheets)
        expect(written.status, written.output).toBe(0)
        expect(readFileSync(inventory, "utf8")).toBe(inventoryBefore)
        expect(written.output).toContain("inventory skipped")

        for (const character of CREATURE_RIGS.filter((rig) => rig.kind === "character")) {
            const file = join(publicDir, character.portraitPath!)
            expect(existsSync(file), character.portraitPath).toBe(true)
            const portrait = await decodePortrait(file)
            const committed = await decodePortrait(join(PUBLIC_ASSETS, character.portraitPath!))
            expect([portrait.width, portrait.height]).toEqual([PORTRAIT_SIZE, PORTRAIT_SIZE])
            expect(Buffer.compare(Buffer.from(portrait.data), Buffer.from(committed.data))).toBe(0)
            expect(existsSync(join(sheets, `${character.name}-portrait-4x.png`))).toBe(true)
            expect(existsSync(join(sheets, `${character.name}-portrait-sizes.png`))).toBe(true)
        }
        const zoomed = await sharp(join(sheets, `${entry.name}-portrait-4x.png`)).metadata()
        expect([zoomed.width, zoomed.height]).toEqual([PORTRAIT_SIZE * 4, PORTRAIT_SIZE * 4])
        const sizes = await sharp(join(sheets, `${entry.name}-portrait-sizes.png`)).metadata()
        // Two rows (legacy and rig), each at least one full-size portrait tall.
        expect(sizes.height).toBeGreaterThan(PORTRAIT_SIZE * 2)

        // 2. --check accepts what was written.
        const checked = exporter(publicDir, "--only", entry.name, "--check")
        expect(checked.status, checked.output).toBe(0)

        // 3. --check rejects a missing portrait.
        const file = join(publicDir, portraitPath)
        const original = await decodePortrait(file)
        rmSync(file)
        const missing = exporter(publicDir, "--only", entry.name, "--check")
        expect(missing.status).not.toBe(0)
        expect(missing.output).toContain(`${entry.name}: portrait ${portraitPath} is missing`)

        // 4. --check rejects a portrait with one visible pixel changed.
        const stale = new Uint8Array(original.data)
        const center = ((PORTRAIT_SIZE / 2) * PORTRAIT_SIZE + PORTRAIT_SIZE / 2) * 4
        expect(stale[center + 3]).toBeGreaterThan(0)
        stale[center] = 255 - stale[center]
        writeFileSync(file, await encodePortraitWebp(stale))
        const differs = exporter(publicDir, "--only", entry.name, "--check")
        expect(differs.status).not.toBe(0)
        expect(differs.output).toContain(`${entry.name}: portrait pixels differ`)
    })
})

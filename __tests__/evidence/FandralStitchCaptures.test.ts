import { spawnSync } from "node:child_process"
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import sharp from "sharp"
import { afterEach, describe, expect, it } from "vitest"

// GRI-69: stitch-captures.mjs writes its results into the report (fandral-check.json ->
// preview.stitched). A capture whose Fandral cells are not drawn must fail the report too, not only
// the exit code, and a new stitching replaces the diagnoses of the previous one.
const SCRIPT = join(process.cwd(), "docs/evidence/gri-69/stitch-captures.mjs")
const SIZE = 80

const dirs: string[] = []
afterEach(() => {
    for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

/** A merged report with one preview capture of one part; `drawn` paints Fandral's 20 cells on it. */
async function reportDir(drawn: boolean, problems: string[] = []): Promise<string> {
    const dir = mkdtempSync(join(tmpdir(), "gri69-stitch-"))
    dirs.push(dir)
    const cells = Array.from({ length: 20 }, (_, index) => ({ key: `cell-${index}`, x: (index % 5) * 16, y: Math.floor(index / 5) * 16, width: 12, height: 12 }))
    const background = sharp({ create: { width: SIZE, height: SIZE, channels: 4, background: { r: 20, g: 22, b: 30, alpha: 1 } } })
    const part = drawn
        ? background.composite(cells.map((cell) => ({ input: { create: { width: 6, height: 6, channels: 4 as const, background: { r: 240, g: 120, b: 20, alpha: 1 } } }, left: cell.x + 3, top: cell.y + 3 })))
        : background
    await part.png().toFile(join(dir, "shot-part1.png"))
    const shot = { name: "shot", canvas: { width: SIZE, height: SIZE }, parts: [{ file: "shot-part1.png", x: 0, y: 0, width: SIZE, height: SIZE }], fandralCells: cells }
    writeFileSync(join(dir, "fandral-check.json"), JSON.stringify({ ok: problems.length === 0, problems, preview: { view: { shots: [shot] } } }))
    return dir
}

const stitch = (dir: string) => spawnSync(process.execPath, [SCRIPT, dir, dir], { encoding: "utf8" })
const report = (dir: string) => JSON.parse(readFileSync(join(dir, "fandral-check.json"), "utf8"))

describe("stitching the preview captures of Fandral (GRI-69)", () => {
    it("fails the report (ok false, the capture in its problems) when Fandral's cells are not drawn", async () => {
        const dir = await reportDir(false)
        expect(stitch(dir).status).toBe(1)
        const result = report(dir)
        expect(result.preview.stitched.shot.fandralCellsDrawn).toBe("0/20")
        expect(result.ok).toBe(false)
        expect(result.problems).toEqual([expect.stringMatching(/^stitch: shot: 0 of 20 Fandral cells drawn/)])
    })

    it("keeps an approved report approved, and a new stitching replaces the previous stitching diagnoses", async () => {
        const dir = await reportDir(true, ["stitch: shot: 19 of 20 Fandral cells drawn (expected 20 of 20)"])
        expect(stitch(dir).status, "stitching a drawn capture").toBe(0)
        const result = report(dir)
        expect(result.preview.stitched.shot.fandralCellsDrawn).toBe("20/20")
        expect(result.problems).toEqual([])
        expect(result.ok).toBe(true)
    })
})

import { spawnSync } from "node:child_process"
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"

// GRI-69: the partial reports of the browser evidence (`fandral-check.<sections>.json`) are joined by
// docs/evidence/gri-69/merge-reports.mjs. A run killed before writing its report must not turn into
// a complete-looking fandral-check.json.
const SCRIPT = join(process.cwd(), "docs/evidence/gri-69/merge-reports.mjs")
const ASSETS = { files: { texture: "spritesheets/characters/fandral.png" }, sha256: { texture: "same-bytes" }, atlasPage: "1x1" }

function partial(only: string[], sections: Record<string, unknown>) {
    return { url: "http://127.0.0.1:7156/", checkedAt: "2026-12-17T00:00:00.000Z", assets: ASSETS, environment: {}, only, problems: [], ok: true, ...sections }
}

const dirs: string[] = []
function outputDir(reports: Record<string, object>): string {
    const dir = mkdtempSync(join(tmpdir(), "gri69-merge-"))
    dirs.push(dir)
    for (const [file, report] of Object.entries(reports)) writeFileSync(join(dir, file), JSON.stringify(report))
    return dir
}

const merge = (dir: string) => spawnSync(process.execPath, [SCRIPT, dir], { encoding: "utf8" })

const previewAndBattle = {
    "fandral-check.preview.json": partial(["preview"], { preview: { fandral: {} } }),
    "fandral-check.load-battle.json": partial(["load", "battle"], { load: [], battle: {} }),
}

afterEach(() => {
    for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

describe("merging the partial evidence reports of Fandral (GRI-69)", () => {
    it("refuses evidence without the cost run: exit code 1, cost and reversal named, no fandral-check.json", () => {
        const dir = outputDir(previewAndBattle)
        const result = merge(dir)
        expect(result.status).toBe(1)
        expect(result.stderr).toMatch(/cost, reversal/)
        expect(existsSync(join(dir, "fandral-check.json"))).toBe(false)
    })

    it("writes the merged report when every section is there", () => {
        const dir = outputDir({ ...previewAndBattle, "fandral-check.cost.json": partial(["cost"], { cost: {}, reversal: {} }) })
        const result = merge(dir)
        expect(result.status, result.stderr).toBe(0)
        const merged = JSON.parse(readFileSync(join(dir, "fandral-check.json"), "utf8"))
        for (const section of ["preview", "load", "battle", "cost", "reversal"]) expect(merged[section], section).toBeDefined()
        expect(merged.ok).toBe(true)
        expect(Object.keys(merged.runs).sort()).toEqual(["cost", "load,battle", "preview"])
    })

    it("fails the merge (exit code 1) when a section failed, and keeps the report for the diagnosis", () => {
        const failedBattle = { ...partial(["load", "battle"], { load: [], battle: {} }), ok: false, problems: ["flame slash in range: impact timing inconclusive"] }
        const dir = outputDir({ ...previewAndBattle, "fandral-check.load-battle.json": failedBattle, "fandral-check.cost.json": partial(["cost"], { cost: {}, reversal: {} }) })
        const result = merge(dir)
        expect(result.status).toBe(1)
        expect(result.stderr).toMatch(/impact timing inconclusive/)
        const merged = JSON.parse(readFileSync(join(dir, "fandral-check.json"), "utf8"))
        expect(merged.ok).toBe(false)
        expect(merged.problems).toEqual(["flame slash in range: impact timing inconclusive"])
    })

    it("refuses reports that measured other files", () => {
        const other = partial(["cost"], { cost: {}, reversal: {}, assets: { ...ASSETS, sha256: { texture: "other-bytes" } } })
        const dir = outputDir({ ...previewAndBattle, "fandral-check.cost.json": other })
        expect(merge(dir).status).not.toBe(0)
        expect(existsSync(join(dir, "fandral-check.json"))).toBe(false)
    })
})

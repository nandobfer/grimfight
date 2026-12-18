// Apply a completed browser run to the GRI-36 table before regenerating the atlas inventory.
import { readFileSync, writeFileSync } from "node:fs"
import { createHash } from "node:crypto"
import assert from "node:assert/strict"
import { rigAtlasPaths } from "../../../src/game/creature/visual/CreatureVisualMigration.ts"

const report = new URL("slime-check.json", import.meta.url)
const table = new URL("../gri-36/load-times.json", import.meta.url)
const data = JSON.parse(readFileSync(report, "utf8"))
const times = JSON.parse(readFileSync(table, "utf8"))
const { texturePath, atlasPath } = rigAtlasPaths({ name: "slime", kind: "monster", legacy: "procedural" })
const files = {}
for (const [path, ext] of [[texturePath, "png"], [atlasPath, "json"]]) {
    const bytes = readFileSync(`public/assets/${path}`)
    files[path] = createHash("sha256").update(bytes).digest("hex")
    assert.equal(files[path], data.inventory.atlasSha256[ext])
}
assert.deepEqual(data.errors, [])
assert.ok(data.battle.atlas.clones && data.battle.legacy.clones)
if (!Array.isArray(data.load)) {
    data.load = Object.entries(data.load).map(([visual, samples]) => {
        assert.equal(samples.length, data.inventory.runs)
        const medianMs = [...samples].sort((a, b) => a - b)[Math.floor(samples.length / 2)]
        assert.equal(medianMs, data.inventory[`${visual}MedianMs`])
        return { creature: "slime", visual, samples, medianMs, files: visual === "atlas" ? files : {} }
    })
}
times.creatures.slime = data.inventory
writeFileSync(report, JSON.stringify(data, null, 2) + "\n")
writeFileSync(table, JSON.stringify(times, null, 2) + "\n")

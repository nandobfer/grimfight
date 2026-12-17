// Joins the per-section runs of jacrost-check.mjs into the published jacrost-check.json.
//
//   node merge-sections.mjs <preview dir> <load dir> <battle dir> [output file]
//
// Each directory holds the jacrost-check.json of one run (GF_ONLY=preview, load or battle). The
// output keeps the environment of the preview run, one section from each run, the time of each run
// under `runs`, and every problem of the three.
import { readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const [previewDir, loadDir, battleDir, output = join(dirname(fileURLToPath(import.meta.url)), "jacrost-check.json")] = process.argv.slice(2)
if (!previewDir || !loadDir || !battleDir) {
    console.error("usage: node merge-sections.mjs <preview dir> <load dir> <battle dir> [output file]")
    process.exit(2)
}

const read = (directory, section) => {
    const run = JSON.parse(readFileSync(join(directory, "jacrost-check.json"), "utf8"))
    if (!run[section]) throw new Error(`${directory}/jacrost-check.json has no "${section}" section (run it with GF_ONLY=${section})`)
    return run
}
const preview = read(previewDir, "preview")
const load = read(loadDir, "load")
const battle = read(battleDir, "battle")

const merged = {
    url: preview.url,
    checkedAt: preview.checkedAt,
    environment: preview.environment,
    runs: { preview: preview.checkedAt, load: load.checkedAt, battle: battle.checkedAt },
    preview: preview.preview,
    load: load.load,
    battle: battle.battle,
    problems: [...preview.problems, ...load.problems, ...battle.problems],
}
merged.ok = merged.problems.length === 0
writeFileSync(output, `${JSON.stringify(merged, null, 2)}\n`)
console.log(`wrote ${output}: ok ${merged.ok}, ${merged.problems.length} problems`)
process.exit(merged.ok ? 0 : 1)

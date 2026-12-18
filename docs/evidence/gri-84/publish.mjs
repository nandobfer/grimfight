import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import sharp from "sharp"

const out = fileURLToPath(new URL(".", import.meta.url))
const [preview, load, battle, cost] = process.argv.slice(2)
const result = { runs: {}, problems: [] }
for (const [section, directory] of Object.entries({ preview, load, battle, cost })) {
    const run = JSON.parse(readFileSync(join(directory, "sorita-check.json"), "utf8"))
    if (!run[section]) throw Error(`Missing ${section}`)
    result.runs[section] = { checkedAt: run.checkedAt, url: run.url, ...run.environment }
    result[section] = run[section]
    if (section === "cost") result.reversal = run.reversal
    for (const problem of run.problems) {
        // A combined load,battle run can fail in battle after all loader checks have finished.
        if (section === "load" && problem.startsWith("script:") && problem.includes("at traceDice")) {
            result.runs.load.retriedBattle = problem
        } else result.problems.push(problem)
    }
}
for (const name of ["battle-sorita", "loaded-dice-atlas", "loaded-dice-legacy", "reversal-atlas", "reversal-legacy", "history-avatar-atlas-before", "history-avatar-atlas", "history-avatar-legacy"]) {
    const dir = name.startsWith("reversal") || name.startsWith("history") ? cost : battle
    await sharp(join(dir, `${name}.png`)).webp({ lossless: true }).toFile(join(out, `${name.replace("history-avatar", "history")}.webp`))
}
result.ok = !result.problems.length
writeFileSync(join(out, "sorita-check.json"), JSON.stringify(result, null, 2) + "\n")
if (!result.ok) throw Error(result.problems.join("\n"))

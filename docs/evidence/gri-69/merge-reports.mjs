// Joins the partial reports of fandral-check.mjs (`fandral-check.<sections>.json`, one per GF_ONLY
// run) into fandral-check.json. A later partial run never overwrites an earlier one, and the merge
// refuses reports that measured different committed files (different `assets.sha256`), that ran
// the same section twice, or that leave a required section (preview, load, battle, cost, reversal)
// out: then it writes nothing and exits with 1. With every section there, it writes the report and
// still exits with 1 when any run recorded a problem (`ok: false`).
//
//   node docs/evidence/gri-69/merge-reports.mjs <dir with the partial reports>
import { readdirSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"

const SECTIONS = { preview: ["preview"], load: ["load"], battle: ["battle"], cost: ["cost", "reversal"] }
/** Every section the evidence needs: a merge that lacks any of them is incomplete and fails. */
const REQUIRED = Object.values(SECTIONS).flat()

const dir = process.argv[2]
if (!dir) throw new Error("usage: node merge-reports.mjs <dir with fandral-check.<sections>.json>")
const files = readdirSync(dir)
    .filter((file) => /^fandral-check\.[a-z-]+\.json$/.test(file))
    .sort()
if (!files.length) throw new Error(`no partial report (fandral-check.<sections>.json) in ${dir}`)

const reports = files.map((file) => ({ file, report: JSON.parse(readFileSync(join(dir, file), "utf8")) }))
const [first] = reports
const hashes = JSON.stringify(first.report.assets?.sha256)
for (const { file, report } of reports) {
    if (JSON.stringify(report.assets?.sha256) !== hashes) throw new Error(`${file} measured other files than ${first.file}: ${JSON.stringify(report.assets?.sha256)} vs ${hashes}`)
    if (!Array.isArray(report.only)) throw new Error(`${file} is not a partial report (no "only" list)`)
}

const merged = { url: first.report.url, assets: first.report.assets, environment: first.report.environment, runs: {} }
const owner = {}
for (const { file, report } of reports) {
    for (const section of report.only) {
        for (const key of SECTIONS[section] ?? [section]) {
            if (owner[key]) throw new Error(`section "${key}" is in both ${owner[key]} and ${file}`)
            if (report[key] === undefined) throw new Error(`${file} ran "${section}" but has no "${key}" section`)
            owner[key] = file
            merged[key] = report[key]
        }
    }
    merged.runs[report.only.join(",")] = { file, checkedAt: report.checkedAt, ok: report.ok, problems: report.problems }
}
const missing = REQUIRED.filter((key) => merged[key] === undefined)
if (missing.length) {
    console.error(`incomplete evidence: no report has the section(s) ${missing.join(", ")} (read ${files.join(", ")}); fandral-check.json not written`)
    process.exit(1)
}
merged.problems = reports.flatMap(({ report }) => report.problems)
merged.ok = merged.problems.length === 0
writeFileSync(join(dir, "fandral-check.json"), `${JSON.stringify(merged, null, 2)}\n`)
console.log(`merged ${files.join(", ")} -> fandral-check.json (ok ${merged.ok})`)
// A failed section fails the merge too (the report stays written, for the diagnosis).
if (!merged.ok) {
    console.error(`failed evidence: ${merged.problems.length} problem(s)\n${merged.problems.join("\n")}`)
    process.exit(1)
}

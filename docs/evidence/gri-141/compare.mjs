import sharp from "sharp"
import { readFileSync, writeFileSync } from "node:fs"
import { deepStrictEqual } from "node:assert"
import { createHash } from "node:crypto"
const out = "docs/evidence/gri-141",
    dir = process.env.PW
const performanceRuns = []
for (const scenario of ["single", "multi"])
    for (const label of ["before", "after"]) {
        const { id, stats, peaks, residue } = JSON.parse(readFileSync(`${dir}/${label}-canvas-${scenario}.json`))
        performanceRuns.push({ id, peaks, residue, frame: stats.frame, phases: stats.phases })
    }
writeFileSync(`${out}/performance.json`, JSON.stringify(performanceRuns, null, 2))
for (const mode of ["canvas", "webgl", "temple"]) {
    const read = (label) => JSON.parse(readFileSync(`${dir}/${label}-${mode}-capture.json`))
    const before = read("before"),
        after = read("after")
    for (const key of ["events", "flight", "seed"]) deepStrictEqual(after[key], before[key])
    const { events, flight, seed } = after
    const trace = createHash("sha256").update(JSON.stringify(flight)).digest("hex")
    const metrics = { events, seed, trace, samples: flight.length }
    for (const { id, peaks, residue } of [before, after]) metrics[id] = { peaks, residue }
    writeFileSync(`${out}/${mode}.json`, JSON.stringify(metrics))
    const pages = []
    for (let i = 0; i < 77; i++) {
        pages.push(
            await sharp({ create: { width: 768, height: 240, channels: 4, background: "black" } })
                .composite(["before", "after"].map((label, j) => ({ input: `${dir}/${label}-${mode}-capture-${i}.png`, left: j * 384, top: 0 })))
                .raw()
                .toBuffer()
        )
    }
    await sharp(Buffer.concat(pages), { raw: { width: 768, height: 240 * pages.length, pageHeight: 240, channels: 4 } })
        .webp({ delay: 67, loop: 0, quality: 90 })
        .toFile(`${out}/${mode}.webp`)
}

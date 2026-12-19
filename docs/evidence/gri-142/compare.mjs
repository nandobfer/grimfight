import sharp from "sharp"
import { readFileSync, writeFileSync } from "node:fs"
import { deepStrictEqual, strictEqual } from "node:assert"

const [, , dir, mode] = process.argv
const out = new URL("./", import.meta.url)
const load = (label) => JSON.parse(readFileSync(`${dir}/${label}-${mode}.json`))
const before = mode === "high" ? JSON.parse(readFileSync(`${dir}/after-normal.json`)) : load("before"),
    after = load("after")
deepStrictEqual(before.hits, after.hits)
const combat = (data) => data.samples.map((row) => row.slice(0, 8))
deepStrictEqual(combat(before), combat(after))
strictEqual(after.webgl, mode !== "low")
strictEqual(after.remaining, 0)
const summary = {}
for (const [name, frames] of Object.entries(after.frames)) {
    const rows = after.samples.filter((row) => row[0] === name)
    const peak = Math.max(...rows.map((row) => row[8]))
    if (!peak || (name === "lost" && rows.slice(13, 29).some((row) => row[8]))) throw Error(name)
    summary[name] = { peak, finalPosition: rows.at(-1).slice(4, 8) }
    const pairs = []
    for (const [i, frame] of frames.entries()) {
        const raw = await sharp({ create: { width: 800, height: 360, channels: 4, background: "black" } })
            .composite([before.frames[name][i], frame].map((value, j) => ({ input: Buffer.from(value, "base64"), left: j * 400, top: 0 })))
            .raw()
            .toBuffer()
        pairs.push(raw)
        if (name === "protect" && [1, 11, 13, 15].includes(i))
            await sharp(raw, { raw: { width: 800, height: 360, channels: 4 } })
                .png()
                .toFile(new URL(`phase-${i}.png`, out).pathname)
    }
    await sharp(Buffer.concat(pairs), { raw: { width: 800, height: 360 * pairs.length, pageHeight: 360, channels: 4 } })
        .webp({ delay: 50, loop: 0, quality: 86 })
        .toFile(new URL(`${name}-${mode}.webp`, out).pathname)
}
writeFileSync(
    new URL(`${mode}.json`, out),
    JSON.stringify(
        {
            summary,
            hits: after.hits,
            previousError: before.disposalError,
            previousRemaining: before.remaining,
            remaining: after.remaining,
            webgl: after.webgl,
            medianMs: [before.medianMs, after.medianMs],
        },
        null,
        2,
    ) + "\n",
)

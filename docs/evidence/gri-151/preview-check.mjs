import assert from "node:assert/strict"
import { readFileSync, writeFileSync } from "node:fs"
import sharp from "sharp"

const dir = import.meta.dirname,
    source = process.argv[2]
for (const mode of ["canvas", "webgl"]) {
    const load = (label) => JSON.parse(readFileSync(`${source}/${label}-${mode}.json`, "utf8"))
    const before = load("before"),
        after = load("after")
    assert.deepEqual(
        after.events.filter((e) => e[1] !== "fx-feral-threat"),
        before.events,
    )
    assert.deepEqual(
        after.events.filter((e) => e[1] === "fx-feral-threat").map((e) => e[0]),
        [0, 58, 130],
    )
    assert.equal(after.rng, before.rng)
    for (const [i, row] of after.samples.entries()) assert.deepEqual(row.slice(0, 13), before.samples[i].slice(0, 13))
    for (const data of [before, after]) {
        assert.equal(data.remaining, 0)
        const sorted = [...data.timings].sort((a, b) => a - b)
        data.medianMs = sorted[Math.floor(sorted.length / 2)]
        data.p95Ms = sorted[Math.floor(sorted.length * 0.95)]
        console.log(mode, data.medianMs, data.p95Ms)
    }
    writeFileSync(`${dir}/${mode}.json`, JSON.stringify({ before, after }) + "\n")
    const frames = []
    for (let i = 0; i < after.samples.length; i++) {
        const halves = ["before", "after"].map((label, j) => ({ input: `${source}/${label}-${mode}-${i}.png`, left: 480 * j, top: 0 }))
        frames.push(
            await sharp({ create: { width: 960, height: 384, channels: 3, background: "black" } })
                .composite(halves)
                .removeAlpha()
                .raw()
                .toBuffer(),
        )
    }
    const save = (name, images, delay = 67) =>
        sharp(Buffer.concat(images), { raw: { width: 960, height: 384 * images.length, pageHeight: 384, channels: 3 } })
            .webp({ quality: 90, loop: 0, delay })
            .toFile(`${dir}/${name}.webp`)
    await save(mode, frames)
    if (mode === "canvas") {
        await save(
            "feral",
            [2, 12, 17, 28, 36, 44].map((i) => frames[i]),
            420,
        )
        for (const [name, i] of Object.entries({ death: 3, wait: 10, return: 18 })) await save(name, [frames[i]])
    }
}

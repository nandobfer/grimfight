import assert from "node:assert/strict"
import { readFileSync, writeFileSync } from "node:fs"
import sharp from "sharp"

const dir = import.meta.dirname,
    source = process.argv[2]
for (const mode of ["canvas", "webgl"]) {
    const load = (label) => JSON.parse(readFileSync(`${source}/${label}-${mode}.json`, "utf8"))
    const before = load("before"),
        after = load("after")
    assert.deepEqual(after.events, before.events)
    assert.deepEqual(after.rng, before.rng)
    assert.deepEqual(
        after.samples.map((row) => row.slice(0, 9)),
        before.samples.map((row) => row.slice(0, 9))
    )
    assert.ok(after.events.some((row) => row[4] === "Arcane Communion" && row[5] > 0))
    assert.ok(after.events.some((row) => row[4] === "Explosion"))
    const full = after.samples.filter(([step]) => step >= 60 && step < 112)
    assert.equal(new Set(full.map((row) => row[10])).size, 1, "unexpected allocations during steady state")
    assert.notEqual(after.samples.find(([step]) => step === 108)[2], after.samples.find(([step]) => step === 112)[2])
    for (const [step, on] of [
        [0, true],
        [144, false],
        [160, true],
        [220, false],
        [228, false],
    ]) {
        const row = after.samples.find((row) => row[0] === step)
        assert.equal(row[1], on)
        assert.equal(row[9] > 0, on)
    }
    for (const data of [before, after]) {
        assert.equal(data.remaining, 0)
        const sorted = [...data.timings].sort((a, b) => a - b)
        data.summary = {
            medianMs: sorted[Math.floor(sorted.length / 2)],
            p95Ms: sorted[Math.floor(sorted.length * 0.95)],
            peakVisibleSprites: Math.max(...data.samples.map((row) => row[9])),
        }
        console.log(data.id, data.summary)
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
                .toBuffer()
        )
    }
    const save = (name, images, delay) =>
        sharp(Buffer.concat(images), { raw: { width: 960, height: 384 * images.length, pageHeight: 384, channels: 3 } })
            .webp({ quality: 88, loop: 0, delay })
            .toFile(`${dir}/${name}.webp`)
    await save(mode, frames, 67)
    if (mode === "canvas") await save("interruptions", frames.slice(26, 42), 160)
}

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
        before.samples.map((row) => row.slice(0, 9)),
    )
    assert.ok(after.events.some((row) => row[4] === "Life Drain" && row[5] > 0))
    assert.ok(after.events.some((row) => row[4] === "Explosion"))
    assert.equal(after.events.filter((e) => e[3] === "dark" && e[4] === "Attack").length, 2)
    const tolerance = 1e-9 // world pixels, floating point integration only
    assert.equal(after.flights.length, before.flights.length)
    after.flights.forEach(([step, owner, x, y, width, sx, sy, scale, fps], i) => {
        const [frame, unit, bx, by, w, , , s, rate] = before.flights[i]
        assert.deepEqual([step, owner, width, scale, fps], [frame, unit, w, s, rate])
        assert.ok(Math.hypot(x - bx, y - by) < tolerance && Math.hypot(x - sx, y - sy) < tolerance)
    })
    assert.ok(after.samples.every((row) => row[13] > 0))
    assert.deepEqual(
        after.samples.map((row) => row[13]),
        before.samples.map((row) => row[13]),
    )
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
                .toBuffer(),
        )
    }
    const save = (name, images, delay) =>
        sharp(Buffer.concat(images), { raw: { width: 960, height: 384 * images.length, pageHeight: 384, channels: 3 } })
            .webp({ quality: 88, loop: 0, delay })
            .toFile(`${dir}/${name}.webp`)
    await save(mode, frames, 67)
    if (mode === "webgl")
        for (const [name, i] of Object.entries({ release: 17, recovery: 19, drain: 37, interruption: 53 }))
            await save(name, [frames[i]], 67)
    if (mode === "canvas") await save("interruptions", frames.slice(48, 57), 160)
}

const traits = await Promise.all(Array.from({length: 28}, (_, i) =>
    sharp(`${source}/traits-canvas-${i}.png`).removeAlpha().raw().toBuffer()))
await sharp(Buffer.concat(traits), { raw: { width: 480, height: 384 * traits.length, pageHeight: 384, channels: 3 } })
    .webp({ quality: 88, loop: 0, delay: 67 })
    .toFile(`${dir}/traits.webp`)

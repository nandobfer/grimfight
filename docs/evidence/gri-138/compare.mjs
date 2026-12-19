import sharp from "sharp"
import assert from "node:assert/strict"
import { readFileSync, writeFileSync } from "node:fs"
import { fileURLToPath } from "node:url"

const root = process.argv[2]
const out = (name) => fileURLToPath(new URL(name, import.meta.url))
for (const mode of ["canvas", "webgl"]) {
    const runs = ["before", "after"].map((label) => JSON.parse(readFileSync(`${root}/${label}-${mode}.json`)))
    const [before, after] = runs
    for (const key of ["theme", "events", "flight", "ends", "casts", "rng"]) assert.deepEqual(after[key], before[key], `${mode}: ${key}`)
    assert.equal(new Set(after.requests).size, 2)
    assert.equal(after.requests.length, 2)
    assert.deepEqual(after.pixels.map(p => p.slice(0, 2)), before.pixels.map(p => p.slice(0, 2)))
    if (mode === "webgl") {
        const low = JSON.parse(readFileSync(`${root}/after-low.json`))
        for (const key of ["theme", "events", "flight", "ends", "casts", "rng"]) assert.deepEqual(low[key], after[key], `low: ${key}`)
        writeFileSync(out(low.id + ".json"), JSON.stringify(low) + "\n")
    }
    for (const run of runs) {
        assert.ok(run.pixels.length >= 8 && run.pixels.every((p) => p[2] > 0))
        assert.ok(run.visual.every(([, w, h, x, y]) => w === 64 && h === 80 && x === 35 / 64 && y === 0.5))
        writeFileSync(out(run.id + ".json"), JSON.stringify(run) + "\n")
    }
    console.log(mode, after.events.length, after.flight.length, after.pixels)
    async function encode(name, n, start, end, delay, step = 1) {
        const frames = []
        for (let i = start; i <= end; i += step) {
            const inputs = ["before", "after"].map((label, j) => ({
                input: `${root}/${label}-${mode}-${n}-${i}.png`,
                left: j * 512,
                top: 0,
            }))
            frames.push(
                await sharp({ create: { width: 1024, height: 560, channels: 4, background: "black" } })
                    .composite(inputs)
                    .raw()
                    .toBuffer(),
            )
        }
        await sharp(Buffer.concat(frames), { raw: { width: 1024, height: 560 * frames.length, channels: 4, pageHeight: 560 } })
            .webp({ quality: 88, loop: 0, delay })
            .toFile(out(name + ".webp"))
    }
    if (mode === "canvas") {
        await encode("canvas", 1, 0, 54, 33, 2)
        await encode("contacts", 1, 5, 30, 110)
        await encode("wall", 1, 27, 36, 140)
        await encode("diagonal", 2, 0, 33, 50)
    } else {
        await encode("combat", 1, 0, 54, 33, 2)
        await encode("simultaneous", 2, 0, 33, 33, 2)
    }
}

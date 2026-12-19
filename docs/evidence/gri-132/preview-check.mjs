import assert from "node:assert/strict"
import { readFileSync, writeFileSync } from "node:fs"
import sharp from "sharp"

const [, , folder, ...modes] = process.argv
const dir = import.meta.dirname
const width = 440,
    height = 400
for (const mode of modes) {
    const load = (version) => JSON.parse(readFileSync(`${folder}/${version}-${mode}.json`, "utf8"))
    if (mode === "mobile") {
        const { count, intercepted, left } = load("after")
        assert.ok(intercepted && !left)
        for (let i = 0; i < count; i++) {
            await sharp(`${folder}/after-mobile-${i}.png`).resize(390).webp({ quality: 94 }).toFile(`${dir}/mobile-${i}.webp`)
        }
        continue
    }
    const before = load("before"),
        after = load("after")
    assert.deepEqual(after.events, before.events)
    assert.deepEqual(after.path, before.path)
    assert.deepEqual(after.walls, before.walls)
    assert.ok(after.walls.length && after.events.some((e) => e[1] === "poison"))
    assert.ok(before.lethal && after.lethal && after.peak >= 24)
    assert.equal(after.count, before.count)
    assert.equal(after.loads.length, 10)
    assert.equal(new Set(after.loads).size, 10)
    assert.equal(after.remaining, 0)
    assert.equal(after.persistent, 0)
    writeFileSync(`${dir}/${mode}.json`, JSON.stringify({ before, after }, null, 2) + "\n")
    const frames = []
    for (let i = 0; i < after.count; i++) {
        const halves = ["before", "after"].map((name, j) => ({ input: `${folder}/${name}-${mode}-${i}.png`, left: j * width, top: 0 }))
        const pair = sharp({ create: { width: width * 2, height, channels: 3, background: "black" } }).composite(halves)
        frames.push(await pair.removeAlpha().raw().toBuffer())
        if (i === 8 || i === after.count - 1)
            await pair.webp({ lossless: true }).toFile(`${dir}/${mode}-${i === 8 ? "bounds" : "lethal"}.webp`)
    }
    await sharp(Buffer.concat(frames), { raw: { width: width * 2, height: height * frames.length, pageHeight: height, channels: 3 } })
        .webp({ quality: 90, loop: 0, delay: frames.map((_, i) => (i === after.count - 1 ? 700 : 67)) })
        .toFile(`${dir}/${mode}.webp`)
}

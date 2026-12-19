import assert from "node:assert/strict"
import { copyFileSync, readFileSync } from "node:fs"
import { join } from "node:path"
import sharp from "sharp"

const src = process.argv[2]
const output = name => new URL(name, import.meta.url)
for (const mode of ["canvas", "webgl"]) {
    const [before, after] = ["before", "after"].map(label => {
        const file = `${label}-${mode}.json`
        const data = JSON.parse(readFileSync(join(src, file), "utf8"))
        copyFileSync(join(src, file), output(file))
        return data
    })
    const steps = data => data.casts.map(({ x, y, hit }) => [x, y, hit?.[0], hit?.[2]])
    assert.deepEqual(steps(after), steps(before))
    assert.deepEqual(after.events, before.events)
    console.log(mode, after.events.length, "identical events; peak lights:", before.peak, after.peak)
}
const shots = { group: "canvas-37", simultaneous: "canvas-71", high: "webgl-3", normal: "webgl-5", low: "webgl-6", cancel: "webgl-7" }
for (const [name, id] of Object.entries(shots)) copyFileSync(join(src, `after-${id}.jpg`), output(`${name}.jpg`))

const frames = [], delay = []
for (let i = 0; i < 96; i++) {
    const inputs = await Promise.all(["before", "after"].map(async (label, k) => ({
        input: await sharp(join(src, `${label}-canvas-${i}.jpg`)).extract({ width: 610, height: 500, top: 130, left: 38 }).png().toBuffer(),
        left: k * 610, top: 0,
    })))
    frames.push(await sharp({ create: { width: 1220, height: 500, channels: 3, background: "black" } })
        .composite(inputs).removeAlpha().raw().toBuffer())
    delay.push(i === 33 || i === 34 ? 33 : 67)
}
await sharp(Buffer.concat(frames), { raw: { width: 1220, height: 500 * frames.length, channels: 3, pageHeight: 500 } })
    .webp({ loop: 0, delay, quality: 85 }).toFile(output("comparison.webp").pathname)

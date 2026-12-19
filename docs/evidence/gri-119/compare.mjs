import { readFileSync, readdirSync, writeFileSync } from "node:fs"
import assert from "node:assert/strict"
import sharp from "sharp"

const dir = new URL("./", import.meta.url)
const presets = ["low", "normal", "high"]
const record = (label) => JSON.parse(readFileSync(new URL(`${label}.json`, dir)))
for (const suffix of ["", "-webgl"]) {
    const before = record(`before${suffix}`),
        after = record(`after${suffix}`)
    for (const run of [before, after]) {
        assert.equal(run.remaining, 0)
        assert.deepEqual(run.start, run.end)
        assert.deepEqual(run.effects.map((e) => e.last).slice(0, 3), [60, 90, 130])
        assert.deepEqual(
            run.hits.filter((h) => h[1] === 5).map((h) => h[0]),
            [87]
        )
        assert(!run.hits.some((h) => h[1] === 3))
        for (const e of run.effects) {
            e.duration = e.clip[0] / e.clip[1]
            delete e.clip
        }
    }
    assert.deepEqual(after, before)
    console.log(after.renderer, after.hits.length, "hits; peak lights:", after.peak)
}

const reference = record("after-webgl")
for (const preset of presets) {
    const run = record(`webgl-${preset}`)
    assert.equal(run.renderer, 2)
    assert.deepEqual(run.hits, reference.hits)
    assert.deepEqual(run.effects, reference.effects)
    assert.equal(run.remaining, 0)
    assert.deepEqual(run.start, run.end)
}

const folder = process.argv[2]
if (folder) {
    await sharp({ create: { width: 416 * 4, height: 320 * 3, channels: 4, background: "black" } })
        .composite(
            presets.flatMap((name, row) =>
                [0, 1, 2, 3].map((i) => ({ input: `${folder}/webgl-${name}-${i}.png`, left: i * 416, top: row * 320 }))
            )
        )
        .webp({ quality: 90 })
        .toFile(new URL("presets.webp", dir).pathname)
    const pages = readdirSync(folder).filter((f) => /^before-\d+.png$/.test(f)).length
    const width = 832,
        pageHeight = 320
    const overlays = Array.from({ length: pages }, (_, i) =>
        ["before", "after"].map((label, j) => ({
            input: `${folder}/${label}-${i}.png`,
            left: 416 * j,
            top: pageHeight * i,
        }))
    ).flat()
    const raw = { width, height: pages * pageHeight, channels: 4 }
    const pixels = await sharp({ create: { ...raw, background: "black" } })
        .composite(overlays)
        .raw()
        .toBuffer()
    await sharp(pixels, { raw: { ...raw, pageHeight } })
        .webp({ quality: 86, loop: 0, delay: Array.from({ length: pages }, (_, i) => (i >= 37 && i < 50 ? 17 : 50)) })
        .toFile(new URL("cycle.webp", dir).pathname)
}

// Project trimmed pixels at arena scale; the Arcade square doesn't rotate.
const atlas = new URL("../../../public/assets/particles/rig/froststrike-wide", dir).pathname
const { frames } = JSON.parse(readFileSync(atlas + ".json"))
const { data, info } = await sharp(atlas + ".png")
    .raw()
    .toBuffer({ resolveWithObject: true })
const result = []
for (const angle of [0, Math.PI / 4, Math.PI / 2, -0.51777]) {
    const counts = { angle, total: 0, inside: 0, innerEnemy: 0, outerEnemy: 0 }
    for (const { frame: f, spriteSourceSize: r, sourceSize: s } of Object.values(frames)) {
        for (let j = 0; j < f.h; j++)
            for (let i = 0; i < f.w; i++) {
                if (data[4 * ((f.y + j) * info.width + f.x + i) + 3] < 32) continue
                const x = r.x + i + 0.5 - s.w / 2,
                    y = r.y + j + 0.5 - s.h / 2
                const dx = 1.4 * (x * Math.cos(angle) - y * Math.sin(angle))
                const dy = 1.4 * (x * Math.sin(angle) + y * Math.cos(angle))
                counts.total++
                if (Math.max(Math.abs(dx), Math.abs(dy)) <= 134.4) counts.inside++
                if (Math.abs(dx - 163) < 32 && Math.abs(dy + 30) < 32) counts.innerEnemy++
                if (Math.abs(dx + 174) < 32 && Math.abs(dy) < 32) counts.outerEnemy++
            }
    }
    result.push(counts)
}
assert(result.every((sample) => sample.innerEnemy > 0))
writeFileSync(new URL("projection.json", dir), JSON.stringify(result, null, 2) + "\n")

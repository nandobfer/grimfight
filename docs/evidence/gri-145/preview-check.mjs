import assert from "node:assert/strict"
import { readFileSync, writeFileSync } from "node:fs"
import sharp from "sharp"

const dir = import.meta.dirname,
    source = process.argv[2]
const atlas = JSON.parse(readFileSync(`${dir}/../../../public/assets/particles/rig/robilton-neutron-explosion.json`, "utf8"))
const duration = (1000 * atlas.animations.play.length) / atlas.clips.play.fps
const stepMs = 1000 / 60
function checkBursts(data) {
    assert.deepEqual(new Set(data.bursts.map((b) => b.speed)), new Set([1, 2]))
    for (const b of data.bursts) {
        assert.equal(b.frame, atlas.animations.play[0])
        assert.ok(data.events.some((e) => e[0] === b.step && e[4] === "Estrela de Nêutrons" && e[5] > 0))
        assert.ok(Math.abs((b.endStep - b.step) * stepMs - duration / b.speed) <= stepMs)
        assert.ok(Math.abs(b.end - b.start - duration) <= stepMs * b.speed)
        assert.equal(b.idle, false)
    }
    assert.equal(data.remaining, 0)
    assert.deepEqual(data.roundObjects, [])
}
const speed = JSON.parse(readFileSync(`${source}/after-canvas-speed.json`, "utf8"))
checkBursts(speed)
writeFileSync(`${dir}/speed.json`, JSON.stringify(speed) + "\n")
for (const mode of ["canvas", "webgl"]) {
    const load = (label) => JSON.parse(readFileSync(`${source}/${label}-${mode}.json`, "utf8"))
    const before = load("before"),
        after = load("after")
    assert.deepEqual(after.events, before.events)
    assert.deepEqual(after.rng, before.rng)
    assert.equal(after.finished, before.finished)
    // Death now clears the channel immediately. The old tween kept casting=true until completion.
    for (const [i, sample] of after.samples.entries()) {
        const expected = before.samples[i].slice(0, 9)
        if (sample[0] >= after.finished) expected[1] = false
        assert.deepEqual(sample.slice(0, 9), expected)
    }
    assert.ok(after.events.some((row) => row[4] === "Estrela de Nêutrons" && row[5] > 0))
    assert.ok(after.events.some((row) => row[4] === "Explosion"))
    const idle = after.finished + 36
    for (let i = 0; i < idle; i++) assert.deepEqual(after.motion[i], before.motion[i], `combat step ${i}`)
    assert.ok(after.motion.slice(idle).every((row) => row.length === 5 && row.slice(1).every((u) => u[2] === 0)))
    checkBursts(after)
    assert.deepEqual(after.casts, before.casts)
    assert.ok(after.casts.every(([, , mana, max, spent]) => mana === max && spent === 0))
    for (const data of [before, after]) {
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
    if (mode === "canvas") await save("interruptions", frames.slice(-16), 160)
    if (mode === "canvas") {
        const debug = []
        for (let i = 0; i < after.bodies; i++) debug.push(await sharp(`${source}/after-canvas-body-${i}.png`).removeAlpha().raw().toBuffer())
        await sharp(Buffer.concat(debug), { raw: { width: 480, height: 384 * debug.length, pageHeight: 384, channels: 3 } })
            .webp({ quality: 94, delay: 140, loop: 0 })
            .toFile(`${dir}/bodies.webp`)
        const crop = []
        for (let i = 40; i < 60; i++)
            crop.push(
                await sharp(`${source}/after-canvas-${i}.png`)
                    .extract({ left: 120, top: 30, width: 200, height: 200 })
                    .resize(600)
                    .removeAlpha()
                    .raw()
                    .toBuffer(),
            )
        await sharp(Buffer.concat(crop), { raw: { width: 600, height: 600 * crop.length, pageHeight: 600, channels: 3 } })
            .webp({ quality: 90, delay: 125, loop: 0 })
            .toFile(`${dir}/collapse.webp`)
    }
}

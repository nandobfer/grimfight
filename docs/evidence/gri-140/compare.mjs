import assert from "node:assert/strict"
import { readFileSync, writeFileSync } from "node:fs"
import sharp from "sharp"

const dir = process.argv[2],
    out = "docs/evidence/gri-140"
const json = (path) => JSON.parse(readFileSync(path, "utf8"))
const measurements = {}
for (const mode of ["canvas", "webgl"]) {
    const paths = ["before", "after"].map((version) => `${dir}/${version}-${mode}`)
    const [before, after] = paths.map((path) => json(path + ".json"))
    const common = ({damageText, target, ...hit}) => hit
    assert.deepEqual(after.hits.map(common), before.hits.map(common))
    for (const hit of after.hits) assert.equal(hit.damageText, String(Math.round(hit.loss)))
    assert.deepEqual(
        after.hits.map((h) => h.face),
        [1, 2, 3, 4, 5, 6],
    )
    assert.ok(after.hits.every((h) => h.loss > 0 && h.mana > 0 && h.spent === 0))
    assert.equal(after.interrupted, mode === "webgl")
    assert.equal(after.step, before.step)
    assert.deepEqual(
        after.samples.map((s) => [s.age, s.physics, s.hp]),
        before.samples.map((s) => [s.age, s.physics, s.hp]),
    )
    assert.deepEqual(
        after.requests.sort(),
        Array.from({ length: 6 }, (_, i) => ["json", "png"].map((ext) => `/assets/particles/rig/sorita-dice-${i + 1}.${ext}`)).flat(),
    )
    assert.equal(before.requests.length, 0)
    const frames = []
    for (let i = 0; i < after.samples.length; i += 2) {
        const pair = sharp({ create: { width: 960, height: 400, channels: 3, background: "black" } }).composite(
            paths.map((path, j) => ({ input: `${path}-${i}.png`, left: j * 480, top: 0 })),
        )
        if (i === 20) await pair.clone().webp({ lossless: true }).toFile(`${out}/${mode}-read.webp`)
        frames.push(await pair.removeAlpha().raw().toBuffer())
    }
    await sharp(Buffer.concat(frames), { raw: { width: 960, height: 400 * frames.length, channels: 3, pageHeight: 400 } })
        .webp({ quality: 92, loop: 0, delay: 33 })
        .toFile(`${out}/${mode}.webp`)
    measurements[mode] = {
        hits: after.hits,
        requests: after.requests,
        end: after.step,
        interrupted: after.interrupted,
        samples: after.samples.map((s, i) => ({ ...s, before: before.samples[i].progress })),
    }
}
writeFileSync(`${out}/measurements.json`, JSON.stringify(measurements) + "\n")

// Reconstruct trimmed local frames at world size before magnifying.
const cells = []
for (let i = 1; i <= 6; i++) {
    const path = `public/assets/particles/rig/sorita-dice-${i}`,
        a = json(path + ".json")
    const {
        logical: { w, h },
        resolution: r,
    } = a.meta
    for (const [column, t] of [0, 0.17, 0.5, 0.93].entries()) {
        const { frame, spriteSourceSize: p } = a.frames[a.animations.play[Math.floor(t * a.clips.play.count)]]
        const crop = await sharp(path + ".png")
            .extract({ left: frame.x, top: frame.y, width: frame.w, height: frame.h })
            .png()
            .toBuffer()
        const full = await sharp({ create: { width: w * r, height: h * r, channels: 4, background: "#191423" } })
            .composite([{ input: crop, left: p.x, top: p.y }])
            .png()
            .toBuffer()
        cells.push({ input: await sharp(full).resize(w, h).png().toBuffer(), left: column * w, top: (i - 1) * h })
    }
}
const sheet = await sharp({ create: { width: 288, height: 504, channels: 3, background: "#191423" } })
    .composite(cells)
    .png()
    .toBuffer()
for (const n of [1, 4])
    await sharp(sheet)
        .resize(288 * n, null, { kernel: "nearest" })
        .png()
        .toFile(`${out}/faces-${n}.png`)

import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import sharp from "sharp"

const dir = import.meta.dirname
async function animate(mode, labels, count, output, delay) {
    const frames = []
    for (let i = 0; i < count; i++) {
        const frame = await sharp({ create: { width: 768, height: 352, channels: 3, background: "black" } })
            .composite(
                labels.map((label, index) => ({
                    input: `${process.argv[2]}/${label}-${mode}-${i}.png`,
                    left: index * 384,
                    top: 0,
                })),
            )
            .removeAlpha()
            .raw()
            .toBuffer()
        frames.push(frame)
    }
    await sharp(Buffer.concat(frames), { raw: { width: 768, height: 352 * count, pageHeight: 352, channels: 3 } })
        .webp({ quality: 90, loop: 0, delay })
        .toFile(`${dir}/${output}.webp`)
}

for (const mode of ["canvas", "webgl"]) {
    const read = (label) => JSON.parse(readFileSync(`${dir}/${label}-${mode}.json`, "utf8"))
    const before = read("before"),
        after = read("after")
    assert.deepEqual(after.events, before.events)
    assert.deepEqual(after.path, before.path)
    assert.ok(after.path.length >= 8)
    assert.ok(after.events.some((e) => e[2] === "hit" && e[3] === "melo" && e[6] > 0))
    for (const source of ["Healing Prayer", "Trait: Holy", "Avenging Shield"])
        assert.ok(after.events.some((e) => e[2] === "heal" && e[4] === source && e[6] > 0))
    assert.deepEqual(
        after.events.filter((e) => e[0] === 0 && e[2] === "heal").map((e) => e[1]),
        ["dranho", "iago", "lalatina"],
    )
    assert.ok(after.samples.every((x) => x.peak > 0 && ((mode === "webgl" && x.preset === "normal") || x.lights === 0)))
    assert.equal(after.remaining, 0)
    assert.equal(before.remaining, 0)
    const peaks = (run) => run.samples.map(({ preset, speed, peak }) => [preset, speed, peak])
    assert.deepEqual(peaks(after), peaks(before))
    assert.equal(after.remainingLights, 0)
    for (const { lights, used, capacity } of after.samples) {
        assert.ok(lights <= used && used <= capacity)
    }
    if (mode === "webgl") assert.ok(after.samples[0].lights > 0)
    assert.equal(after.illumination.length > 0, mode === "webgl")
    for (const [step, x, y, lx, ly] of after.illumination) {
        assert.ok(step < 108)
        assert.deepEqual([lx, ly], [x, y])
    }
    assert.deepEqual(
        after.requests.sort(),
        ["holy-heal", "holybolt"].flatMap((id) => ["json", "png"].map((ext) => `/assets/particles/rig/${id}.${ext}`)),
    )
    if (!process.argv[2]) continue // verify committed traces without raw captures
    await animate(mode, ["before", "after"], 92, mode, 33)
}

for (const speed of [1, 2]) {
    const { illumination: flight } = JSON.parse(readFileSync(`${dir}/focus${speed}-webgl.json`, "utf8"))
    assert.equal(flight.length, 42 / speed)
    assert.ok(new Set(flight.map((row) => row[5])).size > 1)
    assert.ok(new Set(flight.map((row) => row[6])).size > 1)
    for (const [, x, y, lx, ly, radius, intensity] of flight) {
        assert.deepEqual([lx, ly], [x, y])
        assert.ok(radius > 0 && intensity > 0)
    }
    if (process.argv[2]) await animate("webgl", [`unlit${speed}`, `focus${speed}`], flight.length, `lighting-${speed}x`, 33)
}

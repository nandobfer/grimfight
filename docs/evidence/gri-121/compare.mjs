import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import sharp from "sharp"

const dir = import.meta.dirname
const STEP_MS = 1000 / 60
const EPSILON_MS = 1e-7

function checkCadence(mode, { tracks, deltas }) {
    const speeds = [...Array(12).fill(1), ...Array(10).fill(2), ...Array(8).fill(1)]
    assert.equal(deltas.length, speeds.length)
    deltas.forEach((ms, i) => assert.ok(Math.abs(ms - speeds[i] * STEP_MS) < EPSILON_MS, `${mode}: combat step ${i}`))
    for (const [id, count] of [["snowball", 1], ["protective-frost", 6]]) {
        const atlas = JSON.parse(readFileSync(`${dir}/../../../public/assets/particles/rig/${id}.json`, "utf8"))
        const frames = atlas.animations.play
        const period = 1000 / atlas.clips.play.fps
        const clips = tracks.filter((t) => t.key === `fx-${id}`)
        assert.equal(clips.length, count)
        for (const [index, { names }] of clips.entries()) {
            // Preserve the authored start phase of each band across both speed changes and the loop seam.
            const start = frames.indexOf(names[0])
            assert.ok(start >= 0)
            assert.equal(names.length, deltas.length + 1)
            let elapsed = 0
            deltas.forEach((ms, i) => {
                elapsed += ms
                const offset = Math.floor((elapsed + EPSILON_MS) / period)
                assert.equal(names[i + 1], frames[(start + offset) % frames.length], `${mode} ${id}[${index}] step ${i + 1} at ${speeds[i]}x`)
            })
        }
    }
}

for (const mode of ["canvas", "webgl"]) {
    const read = (label) => JSON.parse(readFileSync(`${dir}/${label}-${mode}.json`, "utf8"))
    checkCadence(mode, read("cadence"))
    const before = read("before"),
        after = read("after")
    for (const key of ["path", "events", "states", "rng"]) assert.deepEqual(after[key], before[key], key)
    assert.equal(after.events.filter((e) => e[2] === "gain").length, 6)
    assert.equal(after.events.filter((e) => e[2] === "hit").length, 1)
    assert.equal(after.events.find((e) => e[2] === "gain")[0], after.states[1][0])
    assert.equal(after.states[1][1], "0001111")
    assert.equal(after.states.at(-1)[1], "0000000")
    assert.ok(after.path.length && after.peak > 1)
    assert.equal(after.remaining, 0)
    assert.deepEqual(
        after.requests.sort(),
        ["protective-frost", "snowball"].flatMap((id) => ["json", "png"].map((ext) => `/assets/particles/rig/${id}.${ext}`)),
    )
}
// The committed JSONs suffice for verification; only rebuilding the WebPs requires captured PNGs.
if (!process.argv[2]) process.exit(0)
for (const [name, start, end, delay] of [
    ["flight", 0, 23, 55],
    ["storm", 22, 83, 33],
    ["impact", 48, 60, 170],
    ["alternate", 0, 83, 33],
]) {
    const labels = name === "alternate" ? ["alternate"] : ["before", "after"]
    const width = labels.length * 448
    const frames = []
    for (let i = start; i < end; i++) {
        const frame = await sharp({ create: { width, height: 360, channels: 3, background: "black" } })
            .composite(labels.map((label, index) => ({ input: `${process.argv[2]}/${label}-${i}.png`, left: index * 448, top: 0 })))
            .removeAlpha()
            .raw()
            .toBuffer()
        frames.push(frame)
    }
    await sharp(Buffer.concat(frames), { raw: { width, height: 360 * frames.length, pageHeight: 360, channels: 3 } })
        .webp({ quality: 92, loop: 0, delay })
        .toFile(`${dir}/${name}.webp`)
}

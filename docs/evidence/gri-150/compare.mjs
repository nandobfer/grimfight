import assert from "node:assert/strict"
import { readFileSync, writeFileSync } from "node:fs"
import sharp from "sharp"

for (const mode of process.argv[3] ? [process.argv[3]] : ["canvas", "webgl"]) {
    const path = (label) => `${process.argv[2]}/${mode}-${label}`
    const report = (label) => JSON.parse(readFileSync(path(label) + ".json"))
    const before = report("before"),
        after = report("after")
    for (const key of ["events", "pools", "alive", "draws"]) assert.deepEqual(after[key], before[key])
    if (mode === "canvas") {
        assert.deepEqual(after.tracks, before.tracks)
        after.trajectorySamples = after.tracks.flat().length
        assert.ok(after.trajectorySamples > 0)
        delete after.tracks
    }
    assert.equal(after.alive, 0)
    for (const key of ["normal", "burst", "saturated", "end"]) {
        const a = before.metrics[key],
            b = after.metrics[key]
        assert.equal(a.peak, b.peak)
        for (const [name, metric] of Object.entries(a.counts)) {
            assert.equal(b.counts[name].value, metric.value + (name === "textures" ? 3 : 0), name)
        }
        console.log(mode, key, ...[a, b].map((m) => [m.frame.fps.value, m.phases.renderCpu.average.value, m.peak]))
    }
    const frames = []
    const count = mode === "canvas" ? 51 : 49
    for (let i = 0; i < count; i++) {
        const input = await sharp({
            create: { width: 840, height: 260, channels: 4, background: "black" },
        })
            .composite(
                ["before", "after"].map((label, k) => ({
                    input: `${path(label)}-${i}.png`,
                    left: k * 420,
                    top: 0,
                })),
            )
            .raw()
            .toBuffer()
        frames.push(input)
    }
    await sharp(Buffer.concat(frames), {
        raw: {
            width: 840,
            height: 260 * frames.length,
            pageHeight: 260,
            channels: 4,
        },
    })
        .webp({
            delay: frames.map((_, i) => (i >= 48 ? 650 : 50)),
            loop: 0,
            quality: 90,
        })
        .toFile(`docs/evidence/gri-150/${mode}.webp`)
    const { metrics, ...combat } = after
    writeFileSync(`docs/evidence/gri-150/${mode}.json`, JSON.stringify({ ...combat, before: before.metrics, after: metrics }, null, 2) + "\n")
}

import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import sharp from "sharp"

const dir = import.meta.dirname
for (const [scenario, count] of [
    ["canvas-controlled", 76],
    ["webgl-controlled", 76],
    ["canvas-auto", 100],
]) {
    const read = (label) => JSON.parse(readFileSync(`${dir}/${label}-${scenario}.json`, "utf8"))
    const before = read("before"),
        after = read("after")
    assert.deepEqual(after.events, before.events)
    assert.deepEqual(after.samples, before.samples)
    assert.deepEqual(
        after.requests.sort(),
        ["magic_circle.png", "rig/dark-slash.png", "rig/dark-slash.json", "rig/magic-circle.png", "rig/magic-circle.json"]
            .map((file) => `/assets/particles/${file}`)
            .sort(),
    )
    if (scenario.endsWith("controlled")) {
        assert.equal(after.events.filter((e) => e[1] === "spawn").length, 6)
        assert.equal(after.events.filter((e) => e[2] === "magic_circle2").length, 7)
        assert.equal(after.events.filter((e) => e[2] === "dark_slash").length, 8)
    }
    assert.equal(after.remaining, 0)
    assert.equal(before.remaining, 0)
    for (const [key, clip] of Object.entries(before.clips)) {
        assert.equal(after.clips[key].ms, clip.ms)
        assert.equal(after.clips[key].frames.length, clip.frames.length)
    }
    const frames = []
    for (let i = 0; i < count; i++) {
        const frame = await sharp({ create: { width: 768, height: 320, channels: 3, background: "black" } })
            .composite(
                ["before", "after"].map((label, index) => ({
                    input: `${process.argv[2]}/${label}-${scenario}-${i}.png`,
                    left: index * 384,
                    top: 0,
                })),
            )
            .removeAlpha()
            .raw()
            .toBuffer()
        frames.push(frame)
    }
    await sharp(Buffer.concat(frames), { raw: { width: 768, height: 320 * count, pageHeight: 320, channels: 3 } })
        .webp({ quality: 88, loop: 0, delay: 50 })
        .toFile(`${dir}/${scenario}.webp`)
    console.log(scenario, after.events.length)
}

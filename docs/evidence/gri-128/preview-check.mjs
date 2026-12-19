import assert from "node:assert/strict"
import { readFileSync, writeFileSync } from "node:fs"
import sharp from "sharp"

const dir = import.meta.dirname,
    folder = process.argv[2]
const combat = {},
    timing = {}
for (const mode of ["canvas", "webgl"]) {
    const read = (label) => JSON.parse(readFileSync(`${folder}/${label}-${mode}.json`, "utf8"))
    const before = read("before"),
        after = read("after")
    assert.equal(before.count, after.count)
    assert.deepEqual(after.events, before.events)
    assert.equal(after.peak, 3)
    for (const source of ["Fire Empowerment", "Explosion", "Attack"]) assert.ok(after.events.some((e) => e[4] === source))
    const status = (data) => data.timing.map(({ frames, follow, ...rest }) => rest)
    assert.deepEqual(status(after), status(before))
    const at = (step) => after.timing.find((t) => t.step === step)
    assert.deepEqual(at(119).frames, at(125).frames)
    assert.equal(at(245).follow, at(0).follow)
    assert.equal(at(245).frames.length, 0)
    combat[mode] = { before: before.events, after: after.events, peak: after.peak }
    timing[mode] = { before: before.timing, after: after.timing }
    const clips = [[mode, 0, after.count]]
    if (mode === "canvas")
        clips.push(
            ["combat", 0, 16, 70, 98, 340, 174],
            ["follow", 2, 23, 125, 88, 168, 192],
            ["combined", 9, 34, 104, 0, 294, 270],
            ["expiration", 47, 78, 110, 90, 320, 184],
        )
    for (const [name, start, end, left = 0, top = 0, width = 480, height = 340] of clips) {
        const frames = []
        for (let i = start; i < end; i++) {
            const halves = await Promise.all(
                ["before", "after"].map(async (label, j) => ({
                    input: await sharp(`${folder}/${label}-${mode}-${i}.png`).extract({ left, top, width, height }).png().toBuffer(),
                    left: j * width,
                    top: 0,
                })),
            )
            frames.push(
                await sharp({ create: { width: width * 2, height, channels: 3, background: "black" } })
                    .composite(halves)
                    .removeAlpha()
                    .raw()
                    .toBuffer(),
            )
        }
        await sharp(Buffer.concat(frames), { raw: { width: width * 2, height: height * frames.length, pageHeight: height, channels: 3 } })
            .webp({ quality: 90, loop: 0, delay: mode === "canvas" ? 50 : 150 })
            .toFile(`${dir}/${name}.webp`)
    }
}
for (const [name, data] of Object.entries({ combat, timing })) writeFileSync(`${dir}/${name}.json`, JSON.stringify(data, null, 2) + "\n")

import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import sharp from "sharp"

const dir = import.meta.dirname
for (const mode of ["canvas", "webgl"]) {
    const read = (label) => JSON.parse(readFileSync(`${dir}/${label}-${mode}.json`))
    const before = read("before"),
        after = read("after")
    assert.deepEqual(after.events, before.events)
    assert.deepEqual(after.radii, before.radii)
    assert.equal(after.remaining, 0)
    const count = (i, key) => after.samples[i].filter((k) => k === key).length
    assert.equal(count(4, "fx-coldhit"), 1)
    assert.equal(count(26, "fx-frozen"), 3)
    assert.equal(count(26, "magic_shield"), 1)
    assert.equal(count(44, "fx-freezing-nova"), 2)
    for (const step of [26, 62, 75, 93, 124]) assert.equal(count(step, "fx-freezing-nova"), 0)
}
const frames = []
for (let i = 0; i < 63; i++) {
    frames.push(
        await sharp({ create: { width: 1152, height: 576, channels: 3, background: "black" } })
            .composite(
                ["before", "after"].map((label, index) => ({ input: `${process.argv[2]}/${label}-${i}.png`, left: index * 576, top: 0 })),
            )
            .removeAlpha()
            .raw()
            .toBuffer(),
    )
}
await sharp(Buffer.concat(frames), { raw: { width: 1152, height: 576 * frames.length, pageHeight: 576, channels: 3 } })
    .webp({ quality: 90, loop: 0, delay: 33 })
    .toFile(`${dir}/combat.webp`)

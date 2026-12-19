import assert from "node:assert/strict"
import { readFileSync, writeFileSync } from "node:fs"
import sharp from "sharp"

const [, , folder, mode = "canvas"] = process.argv
const dir = import.meta.dirname
const read = (label) => JSON.parse(readFileSync(`${folder}/${label}-${mode}.json`, "utf8"))
const before = read("before"),
    after = read("after")
assert.deepEqual(after.events, before.events)
assert.equal(after.count, before.count)
assert.equal(after.seen.length, 4)
for (const source of ["Regrowth", "Rejuvenation", "Rake", "Bear Cleave", "Attack", "Círculo das Estrelas"])
    assert.ok(after.events.some((e) => e[4] === source))
writeFileSync(`${dir}/${mode}.json`, JSON.stringify({ before, after }, null, 2) + "\n")
const clips =
    mode === "canvas"
        ? [
              ["transform", 1, 21, 50, 85, 360, 150],
              ["follow", 3, 20, 36, 165, 170, 160],
              ["bite", 6, 13, 52, 6, 136, 150],
              ["cleave", 4, 13, 203, 4, 316, 196],
              ["combined", 0, 22],
              ["chalice", 21, 40],
              ["return", 38, 50],
              ["canvas", 0, 50],
          ]
        : [["webgl", 0, after.count]]
for (const [name, start, end, left = 0, top = 0, width = 520, height = 340] of clips) {
    const frames = []
    for (let i = start; i < end; i++) {
        const halves = await Promise.all(
            ["before", "after"].map(async (label, j) => ({
                input: await sharp(`${folder}/${label}-${mode}-${i}.png`).extract({ left, top, width, height }).png().toBuffer(),
                left: j * width,
                top: 0,
            })),
        )
        const data = await sharp({ create: { width: width * 2, height, channels: 3, background: "black" } })
            .composite(halves)
            .removeAlpha()
            .raw()
            .toBuffer()
        frames.push(data)
    }
    await sharp(Buffer.concat(frames), { raw: { width: 2 * width, height: height * frames.length, pageHeight: height, channels: 3 } })
        .webp({ quality: 90, loop: 0, delay: mode === "canvas" ? 50 : 150 })
        .toFile(`${dir}/${name}.webp`)
}

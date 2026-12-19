import assert from "node:assert/strict"
import { readFileSync, writeFileSync } from "node:fs"
import sharp from "sharp"

const [, , folder, mode] = process.argv
const read = (label) => JSON.parse(readFileSync(`${folder}/${label}-${mode}.json`))
const before = read("before"),
    after = read("after")
assert.equal(after.events.length, before.events.length)
after.events.forEach((event, i) => {
    const original = before.events[i]
    if (event[1] !== "launch") return assert.deepEqual(event, original)
    assert.deepEqual(event.slice(0, 2), original.slice(0, 2))
    assert.ok(Math.hypot(event[2] - original[2], event[3] - original[3]) < 1e-8)
})
assert.equal(after.seen.length, 9)
assert.ok(after.flights.length && after.flights.every((row) => row[3] === 9))
writeFileSync(`${import.meta.dirname}/${mode}.json`, JSON.stringify({ before, after }, null, 2) + "\n")
if (mode === "canvas") {
    const tiles = []
    for (const [row, frame] of [10, 90, 144].entries()) {
        for (const [col, label] of ["before", "after"].entries()) {
            const input = await sharp(`${folder}/${label}-${mode}-${frame}.png`)
                .extract({ left: 126, top: 166, width: 140, height: 90 })
                .resize(560, 360, { kernel: "nearest" }).png().toBuffer()
            tiles.push({ input, left: col * 560, top: row * 360 })
        }
    }
    await sharp({ create: { width: 1120, height: 1080, channels: 3, background: "black" } })
        .composite(tiles).png().toFile(`${import.meta.dirname}/figures-4x.png`)
}
const clips =
    mode === "canvas"
        ? [
              ["cycle", 0, 183, 126, 158, 144, 115],
              ["archer", 6, 26, 124, 0, 148, 274],
              ["transition", 47, 76, 124, 0, 148, 274],
              ["dragon", 66, 112, 124, 150, 148, 130],
              ["chalice", 134, 177],
              ["combined", 139, 155],
              ["canvas", 0, 194],
              ["cleanup", 180, 194],
          ]
        : [["webgl", 0, 49]]
for (const [name, start, end, left = 0, top = 0, width = 420, height = 408] of clips) {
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
        .webp({ quality: 88, loop: 0, delay: mode === "canvas" ? 50 : 200 })
        .toFile(`${import.meta.dirname}/${name}.webp`)
}

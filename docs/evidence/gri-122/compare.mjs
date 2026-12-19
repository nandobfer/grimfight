import assert from "node:assert/strict"
import { readFileSync, writeFileSync } from "node:fs"
import sharp from "sharp"

const output = (name) => new URL(name, import.meta.url)
const metrics = {}
const width = 440,
    height = 360
for (const renderer of ["canvas", "webgl"]) {
    const captures = ["before", "after"].map((label) => JSON.parse(readFileSync(`${process.argv[2]}/${label}-${renderer}.json`)))
    const [{ frames: left, ...before }, { frames: right, ...after }] = captures
    metrics[renderer] = { before, after }
    assert.equal(left.length, right.length)
    assert.equal(before.shots.length, after.shots.length)
    for (const [i, old] of before.shots.entries()) {
        const current = after.shots[i]
        const physical = ({ texture, first, ...shot }) => ({ ...shot, first: first.slice(0, 5) })
        assert.deepEqual(physical(old), physical(current))
        const special = current.contact ? current.type === "true" : i === after.shots.length - 1
        assert.equal(current.texture, special ? "fx-silver-bolt" : "fx-arrow")
    }
    if (after.wall.length) assert.equal(after.wall.at(-1)[1], "silver-bolt-0")
    const decode = (frame) => sharp(Buffer.from(frame, "base64"))
    const frames = []
    // Start at the wind-up and keep every second simulation frame (30 fps).
    for (let i = 0; i < left.length; i++) {
        const raw = await sharp({ create: { width: width * 2, height, channels: 3, background: "black" } })
            .composite([left[i], right[i]].map((value, side) => ({ input: Buffer.from(value, "base64"), top: 0, left: side * width })))
            .removeAlpha()
            .raw()
            .toBuffer()
        frames.push(raw)
    }
    await sharp(Buffer.concat(frames), { raw: { width: width * 2, height: height * frames.length, pageHeight: height, channels: 3 } })
        .webp({ quality: 87, effort: 2, delay: 33, loop: 0 })
        .toFile(output(`${renderer}.webp`).pathname)
    if (renderer === "canvas") {
        const cells = []
        for (const [row, step] of [33, 97, 161, 225, 289, 353, 403, 435, 467, 499].entries()) {
            for (const [col, images] of [left, right].entries()) {
                const input = await decode(images[Math.ceil(step / 2) - 3])
                    .extract({ left: 56, top: 176, width: 112, height: 84 })
                    .resize(448, 336, { kernel: "nearest" })
                    .png()
                    .toBuffer()
                cells.push({ input, top: 336 * (row % 5), left: 448 * (col + 2 * Math.floor(row / 5)) })
            }
        }
        await sharp({ create: { width: 1792, height: 1680, channels: 3, background: "black" } })
            .composite(cells)
            .png()
            .toFile(output("poses.png").pathname)
    }
}
writeFileSync(output("measurements.json"), JSON.stringify(metrics, null, 2) + "\n")

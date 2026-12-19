import assert from "node:assert/strict"
import { readFileSync, writeFileSync } from "node:fs"
import sharp from "sharp"
import { getRagnarosLavaConePoints } from "../../../src/game/creature/classes/RagnarosLavaRetaliation.ts"

const [, , folder, ...modes] = process.argv
const dir = import.meta.dirname
const width = 440,
    height = 300
for (const mode of modes) {
    const load = (version) => JSON.parse(readFileSync(`${folder}/${version}-${mode}.json`, "utf8"))
    const before = load("before"),
        after = load("after")
    assert.deepEqual(after.events, before.events)
    assert.equal(after.events.filter((e) => e[1] === "cast").length, 5)
    assert.ok(after.events.some((e) => e[1] === "fire"))
    assert.equal(after.peak, 4)
    assert.equal(after.remaining, 0)
    assert.equal(after.persistent, 2)
    writeFileSync(`${dir}/${mode}.json`, JSON.stringify({ before, after }, null, 2) + "\n")
    const frames = []
    for (let i = 0; i < 41; i++) {
        const halves = ["before", "after"].map((name, j) => ({ input: `${folder}/${name}-${mode}-${i}.png`, left: j * width, top: 0 }))
        const pair = sharp({ create: { width: width * 2, height, channels: 3, background: "black" } }).composite(halves)
        frames.push(await pair.removeAlpha().raw().toBuffer())
        if (i === 16 && mode === "canvas") {
            // At 60 Hz the first unit travels 36 px to the right, the second remains stationary.
            const paths = [
                [96, 191, 0],
                [350, 211, -Math.PI / 2],
            ].map(([x, y, angle]) => {
                const points = getRagnarosLavaConePoints({ x, y }, angle, undefined, undefined, 100)
                return `<polygon points="${points.map((p) => `${p.x},${p.y}`).join(" ")}" fill="none" stroke="cyan" stroke-width="1.5"/>`
            })
            const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${paths.join("")}</svg>`
            await sharp(halves[1].input)
                .composite([{ input: Buffer.from(svg) }])
                .png()
                .toFile(`${dir}/geometry.png`)
        }
    }
    await sharp(Buffer.concat(frames), { raw: { width: width * 2, height: height * frames.length, pageHeight: height, channels: 3 } })
        .webp({ quality: 90, loop: 0, delay: frames.map((_, i) => (i < 12 ? 50 : 33)) })
        .toFile(`${dir}/${mode}.webp`)
}

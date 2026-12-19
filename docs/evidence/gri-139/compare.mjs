import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import sharp from "sharp"
import { fileURLToPath } from "node:url"

const out = fileURLToPath(new URL(".", import.meta.url))
for (const mode of ["canvas", "webgl"]) {
    const [before, after] = ["before", "after"].map((label) => JSON.parse(readFileSync(`${out}${label}-${mode}.json`)))
    assert.deepEqual(after.events, before.events)
    assert.deepEqual(after.samples, before.samples)
    const blocks = after.events.filter((e) => e[1] === "block")
    assert.deepEqual(
        after.impacts.map((e) => e[0]),
        blocks.map((e) => e[0]),
    )
    assert.equal(new Set(after.loads).size, 4)
    assert.equal(after.loads.length, 4)
    console.log(mode, blocks.length, "blocks, peak:", after.peak)
    if (!process.argv[2]) continue
    const frame = (label, i) => `${process.argv[2]}/${label}-${mode}-${i}.png`
    const base = (width, height) => sharp({ create: { width, height, channels: 3, background: "#000" } })
    const comparisons = []
    for (let i = 0; i < after.samples.length; i++) {
        comparisons.push(
            await base(800, 320)
                .composite(["before", "after"].map((label, j) => ({ input: frame(label, i), left: 400 * j, top: 0 })))
                .removeAlpha()
                .raw()
                .toBuffer(),
        )
    }
    const animate = (name, indices, delay) =>
        sharp(Buffer.concat(indices.map((i) => comparisons[i])), {
            raw: { width: 800, height: 320 * indices.length, channels: 3, pageHeight: 320 },
        })
            .webp({ loop: 0, delay, quality: 87 })
            .toFile(`${out}${name}-${mode}.webp`)
    const series = after.samples.flatMap(([, t], i) => (i >= 3 && t % 4 === 0 ? [i] : []))
    await animate("combat", series, 67)
    const last = after.samples.flatMap(([step], i) => (step >= blocks.at(-1)[0] - 4 ? [i] : []))
    await animate("last", last, 170)
    await base(800, 1280)
        .composite(
            comparisons
                .slice(0, 4)
                .map((input, i) => ({ input, raw: { width: 800, height: 320, channels: 3 }, left: 0, top: i * 320 })),
        )
        .png()
        .toFile(`${out}directions-${mode}.png`)
    const [, , , , , x, y, w, h] = after.events.find((e) => e[1] === "up")
    const overlay = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="176 204 400 320" width="400" height="320">
        <rect x="${x - w / 2}" y="${y - h / 2}" width="${w}" height="${h}" fill="none" stroke="#ec6"/>
        ${blocks.map(([, , , sx, sy], i) => `<path d="M${sx} ${sy}L${after.impacts[i][1]} ${after.impacts[i][2]}" stroke="white"/><circle cx="${sx}" cy="${sy}" r="3" fill="red"/><circle cx="${after.impacts[i][1]}" cy="${after.impacts[i][2]}" r="2" fill="lime"/>`).join("")}</svg>`
    await sharp(frame("after", 3))
        .composite([{ input: Buffer.from(overlay) }])
        .png()
        .toFile(`${out}zone-${mode}.png`)
}

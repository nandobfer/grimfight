import sharp from "sharp"
import { readFileSync, writeFileSync } from "node:fs"
import assert from "node:assert/strict"
import { join } from "node:path"

const [, , directory, mode] = process.argv
const file = (name) => join(directory, name)
const output = (name) => join(import.meta.dirname, name)
const report = (label) => JSON.parse(readFileSync(file(`${label}-${mode}.json`)))
const before = report("before"),
    after = report("after")
assert.deepEqual(after, { ...before, textures: before.textures + 2 })
writeFileSync(output(`${mode}.json`), JSON.stringify({ ...after, previousTextures: before.textures }, null, 2) + "\n")
const width = 896,
    pageHeight = 424,
    pages = []
for (let i = 0; i < 60; i++) {
    const pair = sharp({ create: { width, height: pageHeight, channels: 3, background: "black" } }).composite(
        ["before", "after"].map((label, index) => ({ input: file(`${label}-${mode}-${i}.png`), left: (index * width) / 2, top: 0 }))
    )
    if (i === 0 || i === 30)
        await pair
            .clone()
            .webp({ quality: 95 })
            .toFile(output(`${mode}-${i ? "mixed" : "long"}.webp`))
    pages.push(await pair.removeAlpha().raw().toBuffer())
}
const raw = { width, height: pageHeight * pages.length, pageHeight, channels: 3 }
await sharp(Buffer.concat(pages), { raw })
    .webp({ quality: 88, loop: 0, delay: pages.map((_, i) => (i % 15 === 14 ? 450 : 33)) })
    .toFile(output(`${mode}.webp`))

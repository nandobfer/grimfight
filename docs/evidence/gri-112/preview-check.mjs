import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import sharp from "sharp"

const output = (name) => new URL(name, import.meta.url)
const json = (name) => JSON.parse(readFileSync(output(name + ".json"), "utf8"))
const original = json("reno-before")
const corrected = json("reno-after")
for (const key of ["bounds", "hits", "speed"]) assert.deepEqual(corrected[key], original[key], key)
assert.equal(corrected.hits.length, 1)
assert(corrected.hits[0][2] > 0)
assert.deepEqual(corrected.path.map(row => row.slice(0, 4)), original.path.map(row => row.slice(0, 4)))
for (const [, , front, , tip] of corrected.path) assert(Math.abs(front - tip) < 0.01)
assert.equal(corrected.path.find(([, , front, left]) => front > left)[0], corrected.hits[0][0])
for (const mode of process.argv.includes("--webgl") ? ["", "-webgl"] : [""]) {
    const before = json("before" + mode),
        after = json("after" + mode)
    for (const key of ["renderer", "bounds", "path", "angles", "status", "hits", "rolls", "rng"])
        assert.deepEqual(after[key], before[key], key)
    assert.deepEqual(after.resources[0], after.resources[1])
    for (const id of ["blizzard", "frozen", "coldhit", "iceshard"])
        for (const ext of ["json", "png"]) {
            assert.equal(after.loads.filter((p) => p.endsWith(`/rig/${id}.${ext}`)).length, 1)
        }
    assert(after.loads.includes("/assets/particles/ice1.png"))
    console.log(mode || "canvas", after.hits.length, "hits", after.peak, "peak", after.lights, "lights")
}

const dir = process.argv[2]
if (!dir || dir.startsWith("--")) process.exit(0)
const width = 1088,
    pageHeight = 560
for (const [name, count, delay] of [
    ["combat", 26, 160],
    ["flight", 12, 80],
    ["contact", 13, 110],
    ["bounds", 1, 100],
    ["loop", 6, 100],
    ["freeze", 10, 180],
    ["simultaneous", 9, 100],
]) {
    const pages = []
    const labels = name === "contact" ? ["reno-before", "reno-after"] : ["before", "after"]
    for (let i = 0; i < count; i++) {
        const image = sharp({ create: { width, height: pageHeight, channels: 3, background: "black" } })
        pages.push(
            await image
                .composite(labels.map((label, j) => ({ input: `${dir}/${label}-${name}-${i}.png`, left: 544 * j, top: 0 })))
                .removeAlpha()
                .raw()
                .toBuffer(),
        )
    }
    const raw = { width, height: pageHeight * count, channels: 3, pageHeight }
    const dest = output(name + ".webp")
    await sharp(Buffer.concat(pages), { raw }).webp({ quality: 86, loop: 0, delay }).toFile(dest.pathname)
    assert.equal((await sharp(dest.pathname).metadata()).pages ?? 1, count)
}

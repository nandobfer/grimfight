import assert from "node:assert/strict"
import { readFileSync, writeFileSync } from "node:fs"
import sharp from "sharp"

const [, , folder, mode] = process.argv
const dir = import.meta.dirname
const metrics = (label) => JSON.parse(readFileSync(`${folder}/${label}-${mode}.json`, "utf8"))
const { seen: legacy, ...before } = metrics("before")
const { seen, lethalContact, ...after } = metrics("after")
if (mode === "edge") assert.deepEqual(lethalContact, { step: after.contacts.at(-1)[0], frame: "flame-slash-6" })
assert.deepEqual(legacy, [])
assert.ok(seen.includes("flame-slash-6"))
assert.deepEqual(after, before)
assert.deepEqual(
    after.contacts.map((c) => c[1]),
    mode === "edge" ? ["up", "up"] : ["up", "right", "down", "left", "up", "up"],
)
assert.deepEqual(
    after.events.filter((e) => e[0] === after.contacts[0][0]).map((e) => e[1]),
    [3, 4],
)
assert.ok(!after.events.some((e) => e[1] === 5))
const counts = Object.fromEntries(Object.entries(Object.groupBy(after.events, (e) => e[2])).map(([k, v]) => [k, v.length]))
console.log(mode, counts, seen)
writeFileSync(`${dir}/${mode}.json`, JSON.stringify({ identical: Object.keys(after), counts, seen, lethalContact, ...after }, null, 2) + "\n")
const width = 1080,
    height = 400
const frames = []
for (let i = 0; i < after.count; i++) {
    const halves = ["before", "after"].map((label, j) => ({ input: `${folder}/${label}-${mode}-${i}.png`, left: (j * width) / 2, top: 0 }))
    frames.push(
        await sharp({ create: { width, height, channels: 3, background: "black" } })
            .composite(halves)
            .removeAlpha()
            .raw()
            .toBuffer(),
    )
}
await sharp(Buffer.concat(frames), { raw: { width, height: height * frames.length, pageHeight: height, channels: 3 } })
    .webp({ quality: 90, delay: mode === "webgl" ? 67 : 33, loop: 0 })
    .toFile(`${dir}/${mode}.webp`)

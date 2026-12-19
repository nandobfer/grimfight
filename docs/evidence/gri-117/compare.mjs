import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import sharp from "sharp"

const dir = import.meta.dirname
for (const mode of ["canvas", "webgl"]) {
    const read = (label) => JSON.parse(readFileSync(`${dir}/${label}-${mode}.json`, "utf8"))
    const before = read("before"),
        after = read("after")
    assert.deepEqual(after.events, before.events)
    assert.deepEqual(after.path, before.path)
    assert.ok(after.path.length >= 8)
    assert.ok(after.events.some((e) => e[2] === "hit" && e[3] === "melo" && e[6] > 0))
    for (const source of ["Healing Prayer", "Trait: Holy", "Avenging Shield"])
        assert.ok(after.events.some((e) => e[2] === "heal" && e[4] === source && e[6] > 0))
    assert.deepEqual(
        after.events.filter((e) => e[0] === 0 && e[2] === "heal").map((e) => e[1]),
        ["dranho", "iago", "lalatina"],
    )
    assert.ok(after.samples.every((x) => x.peak > 0 && ((mode === "webgl" && x.preset === "normal") || x.lights === 0)))
    assert.equal(after.remaining, 0)
    assert.equal(before.remaining, 0)
    const peaks = (run) => run.samples.map(({ peak, lights }) => [peak, lights])
    assert.deepEqual(peaks(after), peaks(before))
    assert.deepEqual(
        after.requests.sort(),
        ["holy-heal", "holybolt"].flatMap((id) => ["json", "png"].map((ext) => `/assets/particles/rig/${id}.${ext}`)),
    )
    if (!process.argv[2]) continue // verify committed traces without raw captures
    const frames = []
    for (let i = 0; i < 92; i++) {
        const frame = await sharp({ create: { width: 768, height: 352, channels: 3, background: "black" } })
            .composite(
                ["before", "after"].map((label, index) => ({
                    input: `${process.argv[2]}/${label}-${mode}-${i}.png`,
                    left: index * 384,
                    top: 0,
                })),
            )
            .removeAlpha()
            .raw()
            .toBuffer()
        frames.push(frame)
    }
    await sharp(Buffer.concat(frames), { raw: { width: 768, height: 352 * frames.length, pageHeight: 352, channels: 3 } })
        .webp({ quality: 90, loop: 0, delay: 33 })
        .toFile(`${dir}/${mode}.webp`)
}

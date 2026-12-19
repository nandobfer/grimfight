import sharp from "sharp"
import { readFileSync, writeFileSync } from "node:fs"
import assert from "node:assert/strict"
import { fileURLToPath } from "node:url"

const root = process.argv[2]
const out = (name) => fileURLToPath(new URL(name, import.meta.url))
// Reconstruct the logical image, including transparent trim, for a full-speed
// isolated loop and a slow inspection of every frame at the join.
const atlas = out("../../../public/assets/particles/rig/iago-whirlwind")
const { frames: rects } = JSON.parse(readFileSync(`${atlas}.json`))
const isolated = []
for (const { frame: f, spriteSourceSize: p, sourceSize: s } of Object.values(rects)) {
    const pixels = await sharp(`${atlas}.png`)
        .extract({ left: f.x, top: f.y, width: f.w, height: f.h })
        .extend({ left: p.x, top: p.y, right: s.w - p.x - f.w, bottom: s.h - p.y - f.h, background: "#00000000" })
        .png()
        .toBuffer()
    isolated.push(await sharp(pixels).resize(64, 64).raw().toBuffer())
}
await sharp(Buffer.concat(isolated), { raw: { width: 64, height: 64 * isolated.length, channels: 4, pageHeight: 64 } })
    .webp({ lossless: true, loop: 0, delay: Math.round((100 * Math.PI) / isolated.length) })
    .toFile(out("isolated.webp"))
for (const mode of ["canvas", "webgl"]) {
    const [before, after] = ["before", "after"].map((label) => JSON.parse(readFileSync(`${root}/${label}-${mode}.json`)))
    for (const key of ["events", "flight", "ends", "rolls"]) assert.deepEqual(after[key], before[key], key)
    assert.equal(after.ends.length, 7)
    assert.equal(after.clips.length, after.flight.length)
    assert.equal(new Set(after.clips.map((c) => c[1])).size, isolated.length)
    assert.equal(new Set(after.requests).size, 2)
    assert.equal(after.requests.length, 2)
    assert.equal(
        after.clips.some((row) => row[2]),
        mode === "webgl",
    )
    const hits = after.events.filter((e) => e[2] === "Steel Tempest")
    for (let i = 0; i < 5; i++)
        assert.deepEqual(
            hits.filter((e) => Math.floor(e[0] / 60) === i).map((e) => e[1]),
            [4, 5, 6],
        )
    console.log(mode, after.flight.length, hits.length, after.ends)
    writeFileSync(out(`${mode}.json`), JSON.stringify(after))
    const frames = []
    for (let i = 0; i < 120; i++) {
        const inputs = ["before", "after"].map((label, j) => ({ input: `${root}/${label}-${mode}-${i}.png`, left: j * 420, top: 0 }))
        frames.push(
            await sharp({ create: { width: 840, height: 340, channels: 4, background: "black" } })
                .composite(inputs)
                .raw()
                .toBuffer(),
        )
    }
    async function encode(name, start, end, delay) {
        await sharp(Buffer.concat(frames.slice(start, end)), { raw: { width: 840, height: 340 * (end - start), channels: 4, pageHeight: 340 } })
            .webp({ quality: 90, loop: 0, delay })
            .toFile(out(`${name}.webp`))
    }
    await encode(mode, 0, 120, 50)
    if (mode === "canvas") await encode("loop", 3, 11, 200)
}

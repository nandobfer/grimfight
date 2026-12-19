import assert from "node:assert/strict"
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import sharp from "sharp"

const out = (name) => fileURLToPath(new URL(name, import.meta.url))
const report = {}
for (const mode of ["canvas", "webgl"]) {
    const load = (version) => JSON.parse(readFileSync(join(process.argv[2], `${version}-${mode}.json`)))
    const { frames: left, requests: old, ...before } = load("before")
    const { frames: right, requests, ...after } = load("after")
    for (const key of ["edges", "hits", "shots", "gained", "resources"]) assert.deepEqual(after[key], before[key], key)
    assert.deepEqual(after.edges, [false, true, true, true, false])
    assert.ok(after.gained > 0 && after.shots.some(([, owner, target]) => owner === 0 && target === 5))
    assert.equal(after.resources.at(-1)[2], 0)
    assert.equal(after.paths.length, before.paths.length)
    const paths = after.paths.map((row, i) =>
        row.map((value, j) => {
            assert.ok(Math.abs(before.paths[i][j] - value) < 1e-9, `path ${i}, field ${j}`)
            return +value.toFixed(4)
        }),
    )
    assert.ok(old.includes("/assets/particles/arrow.webp"))
    assert.deepEqual(
        requests.sort(),
        ["arrow.json", "arrow.png", "soul-knife.json", "soul-knife.png"].map((f) => "/assets/particles/rig/" + f),
    )
    report[mode] = { ...after, paths, requests, old }
    assert.deepEqual(
        left.map((f) => f[0]),
        right.map((f) => f[0]),
    )
    const clips = mode === "canvas" ? ["normal", "critical", "near", "mixed", "bounds", "loop", "wall", "fast"] : ["mixed", "normal"]
    for (const clip of clips) {
        const pages = []
        const [x, y, w, h] = {
            normal: [125, 20, 110, 440],
            critical: [125, 20, 110, 440],
            near: [140, 25, 205, 445],
            loop: [125, 220, 110, 60],
            wall: [215, 200, 150, 90],
        }[clip] ?? [0, 0, 440, 480]
        for (const [i, [name, data]] of left.entries()) {
            if (name !== clip) continue
            const halves = await Promise.all(
                [data, right[i][1]].map((d) =>
                    sharp(Buffer.from(d, "base64")).extract({ left: x, top: y, width: w, height: h }).png().toBuffer(),
                ),
            )
            pages.push(
                await sharp({ create: { width: w * 2, height: h, channels: 4, background: "black" } })
                    .composite(halves.map((input, j) => ({ input, left: j * w, top: 0 })))
                    .raw()
                    .toBuffer(),
            )
        }
        assert.ok(pages.length)
        const delay = mode === "webgl" ? 133 : clip === "loop" ? 120 : ["near", "fast"].includes(clip) ? 17 : 33
        await sharp(Buffer.concat(pages), { raw: { width: w * 2, height: h * pages.length, pageHeight: h, channels: 4 } })
            .webp({ loop: 0, delay, quality: 94 })
            .toFile(out(`${mode}-${clip}.webp`))
    }
    console.log(mode, paths.length, "samples matched")
}
writeFileSync(out("measurements.json"), JSON.stringify(report) + "\n")

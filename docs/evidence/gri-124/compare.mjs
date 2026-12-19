import sharp from "sharp"
import { readFileSync, writeFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import assert from "node:assert/strict"

const out = (name) => fileURLToPath(new URL(name, import.meta.url))
const report = {}
for (const mode of process.argv.slice(3).length ? process.argv.slice(3) : ["canvas", "webgl"]) {
    const get = (label) => JSON.parse(readFileSync(`${process.argv[2]}/${label}-${mode}.json`))
    const before = get("before"),
        { frames, ...after } = get("after")
    for (const key of ["hits", "vows", "announcements", "launches"]) assert.deepEqual(after[key], before[key], key)
    assert.deepEqual(
        after.launches.map((l) => l.placement),
        ["front", "middle", "back"],
    )
    assert.deepEqual(
        after.launches.map((l) => l.cell.row),
        [2, 3, 4],
    )
    assert.equal(new Set(after.launches.map((l) => l.origin[1])).size, 3)
    for (const [i, { placement, center, origin, step }] of after.launches.entries()) {
        assert.deepEqual(origin, center, `launch outside confirmed cell: ${placement}`)
        const [x, y] = center
        assert.deepEqual(after.announcements[i].slice(0, 2), [placement, [x + 32, y - 64]])
        const sample = after.paths.find((p) => p[0] === step + 1)
        assert.ok(sample && Math.hypot(sample[1] - x, sample[2] - y) > 0, `no flight: ${placement}`)
    }
    assert.equal(after.paths.length, before.paths.length)
    assert.ok(after.paths.length > 0)
    after.paths.forEach((row, i) => row.forEach((v, j) => assert.ok(Math.abs(v - before.paths[i][j]) < 1e-8, `path ${i} field ${j}`)))
    assert.deepEqual(
        after.hits.filter((h) => h.at(-1) === "Avenging Shield").map((h) => h[1]),
        [4, 6, 5, 4, 5, 4],
    )
    assert.deepEqual(after.resources.at(-1).slice(1), [0, 0, false])
    const maxDeviation = after.paths[0].map((_, j) => Math.max(...after.paths.map((row, i) => Math.abs(row[j] - before.paths[i][j]))))
    report[mode] = {
        ...after,
        paths: after.paths.map((row) => row.map((n) => +n.toFixed(5))),
        legacyResources: before.resources,
        legacyLaunches: before.launches,
        maxDeviation,
    }
    const pages = []
    for (const [i, frame] of frames.entries()) {
        const halves = [before.frames[i], frame].map((d, j) => ({ input: Buffer.from(d, "base64"), left: j * 400, top: 0 }))
        pages.push(
            await sharp({ create: { width: 800, height: 450, channels: 4, background: "black" } })
                .composite(halves)
                .raw()
                .toBuffer(),
        )
        if (mode === "canvas" && i === 12) {
            const overlays = [before, after].map((data, j) => {
                const [, , , x, y, w, h] = data.paths.find((row) => row[0] === i * 4 + 1)
                const rect = `<svg width="400" height="450"><rect x="${x - 180}" y="${y - 140}" width="${w}" height="${h}" fill="none" stroke="#30ff9b"/></svg>`
                return { input: Buffer.from(rect), left: j * 400, top: 0 }
            })
            await sharp(pages.at(-1), { raw: { width: 800, height: 450, channels: 4 } })
                .composite(overlays)
                .png()
                .toFile(out("bounds.png"))
        }
    }
    await sharp(Buffer.concat(pages), { raw: { width: 800, height: 450 * pages.length, pageHeight: 450, channels: 4 } })
        .webp({ loop: 0, delay: mode === "canvas" ? 67 : 200, quality: 88 })
        .toFile(out(`${mode}.webp`))
}
writeFileSync(out("measurements.json"), JSON.stringify(report) + "\n")
const pages = []
for (let i = 0; i < 32; i++)
    pages.push(
        await sharp(out("holy-shield-1.png"))
            .extract({ left: ((i % 16) % 6) * 80, top: Math.floor((i % 16) / 6) * 56, width: 80, height: 56 })
            .ensureAlpha()
            .raw()
            .toBuffer(),
    )
await sharp(Buffer.concat(pages), { raw: { width: 80, height: 56 * 32, pageHeight: 56, channels: 4 } })
    .webp({ loop: 0, delay: 120, lossless: true })
    .toFile(out("spin.webp"))

import assert from "node:assert/strict"
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import sharp from "sharp"

const root = process.argv[2]
const out = (name) => fileURLToPath(new URL(name, import.meta.url))
const load = (label) => JSON.parse(readFileSync(join(root, `${label}.json`)))
const base = load("before")
const after = load("after")
const check = (a, b) => {
    for (const k of ["variants", "edges", "wall", "peak", "resources", "lights", "close"]) assert.deepEqual(a[k], b[k], k)
    for (const k of ["angles", "paths", "shots", "hits"]) {
        assert.equal(a[k].length, b[k].length)
        a[k].forEach((row, i) =>
            row.forEach((value, j) => {
                const actual = b[k][i][j]
                // The clock starts before the controlled steps, during real-time scene setup.
                if ((k === "shots" || k === "hits") && j === row.length - 1)
                    assert.ok(Math.abs(value - a.shots[0].at(-1) - (actual - b.shots[0].at(-1))) < 0.002, `${k} clock ${i}`)
                else if (j === 10) assert.ok(Math.abs(value - actual) < 1e-12, `${k} angle ${i}`)
                else assert.equal(value, actual, `${k}[${i}][${j}]`)
            }),
        )
    }
    assert.equal(b.paths.length, 10)
    // A one-pixel target midway between adjacent circles at this radius must miss every ray.
    const radius = b.paths[0][6] / 2
    for (let i = 1; i < b.paths.length; i++) {
        const left = b.paths[i - 1],
            right = b.paths[i]
        const x = (left[4] + right[4]) / 2,
            y = (left[5] + right[5]) / 2
        for (const [, , px, py, bx, by, , , , , angle] of b.paths) {
            const across = Math.abs((x - bx) * Math.sin(angle) - (y - by) * Math.cos(angle))
            assert.ok(across > radius + Math.SQRT1_2, `gap ${i}`)
            assert.equal(bx, px)
            assert.equal(by, py - 8)
        }
    }
    assert.ok(b.hits.length && b.wall.length)
    assert.equal(b.hits.length + b.wall.length, b.shots.length)
    assert.equal(new Set(b.hits.map((x) => x[1])).size, b.hits.length)
    assert.ok(b.wall.every((x) => !x[3] && !x[4]))
    assert.equal(b.resources.at(-1)[1], 0)
    // Arcade resolves the overlap before postUpdate moves the sprite by one step.
    assert.ok(b.contacts.every(([, frame, d]) => frame.startsWith("arrow-") && Number.isFinite(d) && d <= 500 / 60))
    assert.deepEqual(b.requests.slice().sort(), [
        "/assets/particles/arrow.webp",
        "/assets/particles/rig/arrow.json",
        "/assets/particles/rig/arrow.png",
    ])
    assert.deepEqual(
        b.consumers.map((x) => x[1]),
        ["fx-arrow", "fx-arrow", "fx-arrow"],
    )
    assert.deepEqual(
        a.consumers.map((x) => x.slice(2)),
        b.consumers.map((x) => x.slice(2)),
    )
    assert.equal(b.consumers[1][2], 0x00ff00)
}
check(base, after)
const measurements = { base, after }
if (process.argv.includes("--webgl")) {
    const beforeGL = load("before-webgl"),
        afterGL = load("after-webgl")
    check(beforeGL, afterGL)
    Object.assign(measurements, { beforeGL, afterGL })
    for (const [i, name] of [
        [0, "webgl"],
        [2, "webgl-mixed"],
        [4, "webgl-consumers"],
    ]) {
        await sharp(join(root, `after-webgl-${i}.png`))
            .webp({ lossless: true })
            .toFile(out(name + ".webp"))
    }
}
writeFileSync(out("measurements.json"), JSON.stringify(measurements, null, 2) + "\n")
if (process.argv.includes("--metrics-only")) process.exit(0)
async function animate(name, start, end, left, top, w, height, delay = 33) {
    const pages = []
    const width = w * 2
    for (let i = start; i <= end; i++) {
        const pair = await Promise.all(
            ["before", "after"].map(async (label, j) => ({
                left: j * w,
                top: 0,
                input: await sharp(join(root, `${label}-${i}.png`))
                    .extract({ left, top, width: w, height })
                    .png()
                    .toBuffer(),
            })),
        )
        pages.push(
            await sharp({ create: { width, height, channels: 4, background: "#000" } })
                .composite(pair)
                .raw()
                .toBuffer(),
        )
    }
    await sharp(Buffer.concat(pages), { raw: { width, height: height * pages.length, pageHeight: height, channels: 4 } })
        .webp({ lossless: true, loop: 0, delay })
        .toFile(out(name + ".webp"))
}
await animate("single", 0, 19, 260, 180, 100, 410)
await animate("volley", 20, 43, 98, 140, 430, 450)
await animate("mixed", 44, 74, 80, 98, 600, 502)
await animate("seam", 75, 90, 340, 360, 80, 40, 140)
for (const [i, name] of [
    [32, "canvas"],
    [44, "wall"],
    [91, "near"],
    [92, "consumers"],
])
    await sharp(join(root, `after-${i}.png`))
        .webp({ lossless: true })
        .toFile(out(name + ".webp"))
const paths = after.paths.map(
    ([x, y, px, py, bx, by], i) =>
        `<path d="M${x} ${y}L${px} ${py}" stroke="#75cff7" opacity=".5"/><circle cx="${bx}" cy="${by}" r="2" fill="#ff7454"/><text x="${bx - 4}" y="${by - 8}" fill="white">${i + 1}</text>`,
)
await sharp(join(root, "after-32.png"))
    .composite([{ input: Buffer.from(`<svg width="768" height="768" xmlns="http://www.w3.org/2000/svg">${paths.join("")}</svg>`) }])
    .webp({ lossless: true })
    .toFile(out("paths.webp"))

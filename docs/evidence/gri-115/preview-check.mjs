import assert from "node:assert/strict"
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import sharp from "sharp"

const root = process.argv[2]
const out = (name) => fileURLToPath(new URL(name, import.meta.url))
const load = (label) => JSON.parse(readFileSync(join(root, `${label}.json`)))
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
// Two renders of the exact same sprite over black and white recover the alpha
// of the rasterized silhouette. Only read RGB over black, never the lit floor.
async function luminance(label, sample) {
    const images = await Promise.all(
        [sample.black, sample.white, sample.dark, sample.local, sample.restored].map((i) =>
            sharp(join(root, `${label}-${i}.png`))
                .removeAlpha()
                .raw()
                .toBuffer({ resolveWithObject: true }),
        ),
    )
    const { width } = images[0].info
    const luma = (img, i) => 0.2126 * img.data[i] + 0.7152 * img.data[i + 1] + 0.0722 * img.data[i + 2]
    return sample.positions.map(([x, y, angle]) => {
        const regions = { head: [], shaft: [], feathers: [] }
        for (let v = Math.floor(y) - 26; v < y + 26; v++)
            for (let u = Math.floor(x) - 26; u < x + 26; u++) {
                const dx = u + 0.5 - x,
                    dy = v + 0.5 - y
                const along = dx * Math.cos(angle) + dy * Math.sin(angle)
                if (Math.abs(dy * Math.cos(angle) - dx * Math.sin(angle)) > 4 || along < -24 || along > 8) continue
                const i = 3 * (v * width + u)
                if (255 - (luma(images[1], i) - luma(images[0], i)) < sample.alpha) continue
                const region = along >= 0 ? "head" : along < -14 ? "feathers" : "shaft"
                regions[region].push(i)
            }
        return Object.fromEntries(
            Object.entries(regions).map(([name, indices]) => {
                assert.ok(indices.length >= 3, `${label}: empty ${name}`)
                const mean = (img) => +(indices.reduce((sum, i) => sum + luma(img, i), 0) / indices.length).toFixed(2)
                const [ambient, , dark, local, restored] = images.map(mean)
                assert.ok(ambient > 10 && Math.abs(ambient - restored) <= 1, `${label}: ${name} not restored`)
                return [name, { pixels: indices.length, ambient, dark, local, restored }]
            }),
        )
    })
}
function assertResponse(rows, lit) {
    for (const [index, row] of rows.entries())
        for (const [part, m] of Object.entries(row)) {
            const ambient = m.ambient - m.dark,
                local = m.local - m.ambient
            assert.ok(lit ? ambient > 5 : Math.abs(ambient) <= 1, `ambient ${part} ${index}: ${ambient}`)
            if (!lit || (index === rows.length - 1 && rows.length > 1)) assert.ok(Math.abs(local) <= 1, `far ${part}: ${local}`)
            else if (index === 0) assert.ok(local > 5, `local ${part}: ${local}`)
        }
}
if (process.argv.includes("--mutation")) {
    const label = "lighting-mutation-webgl"
    assertResponse(await luminance(label, load(label).lit.samples.single), true)
    process.exit(0)
}
if (process.argv.includes("--lighting")) {
    const report = {}
    for (const suffix of ["-webgl", ""]) {
        const labels = ["before", "after"].map((t) => `lighting-${t}${suffix}`)
        const [a, b] = labels.map(load)
        check(a, b)
        assert.deepEqual(a.contacts, b.contacts)
        assert.deepEqual(a.lit.sequence, b.lit.sequence)
        for (const [i, data] of [a, b].entries()) {
            const { lit } = data,
                label = labels[i],
                illuminated = !!suffix && i === 1
            const expected = suffix ? (illuminated ? "Light2D" : "MultiPipeline") : "Canvas"
            assert.equal(lit.pipeline.volley.length, data.paths.length)
            assert.ok(lit.fade[0] > 0 && lit.fade[0] < 1 && lit.fade[3] === "arrow-0")
            assert.ok(
                Object.values(lit.pipeline)
                    .flat()
                    .every((p) => p === expected),
            )
            assert.deepEqual(lit.start.slice(3), lit.volley.slice(3))
            for (const [, pipelines, , visible] of lit.presets)
                assert.ok(visible && pipelines.length && pipelines.every((p) => p === expected))
            for (const [name, p, light] of lit.consumers) {
                const silver = name === "vania" && !!suffix
                assert.equal(p, silver ? "Light2D" : expected)
                assert.equal(light, silver)
            }
            const readings = {}
            for (const [name, sample] of Object.entries(lit.samples)) {
                assert.deepEqual(sample.positions, a.lit.samples[name].positions)
                readings[name] = await luminance(label, sample)
                assertResponse(readings[name], illuminated)
            }
            const { sequence, ...details } = lit
            report[label] = {
                ...details,
                readings,
                contacts: data.contacts,
                paths: data.paths,
                hits: data.hits.length,
                walls: data.wall.length,
                peak: data.peak,
            }
        }
        if (process.argv.includes("--metrics-only")) continue
        for (const [name, left, top, w, h] of suffix
            ? [
                  ["single", 250, 175, 120, 435],
                  ["volley", 92, 135, 440, 475],
                  ["torch", 100, 120, 370, 150],
                  ["mixed", 80, 98, 610, 505],
              ]
            : [["canvas", 92, 135, 440, 475]]) {
            const ids = b.lit.sequence
                .filter(([clip]) => (name === "canvas" ? ["single", "volley"].includes(clip) : clip === name))
                .map((row) => row[2])
            await animate("lighting-" + name, ids, left, top, w, h, 33, labels)
        }
    }
    writeFileSync(out("lighting-measurements.json"), JSON.stringify(report, null, 2) + "\n")
    process.exit(0)
}
const base = load("before")
const after = load("after")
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
async function animate(name, ids, left, top, w, height, delay = 33, labels = ["before", "after"]) {
    const pages = []
    const width = w * 2
    for (const i of ids) {
        const pair = await Promise.all(
            labels.map(async (label, j) => ({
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
const range = (start, end) => Array.from({ length: end - start + 1 }, (_, i) => start + i)
await animate("single", range(0, 19), 260, 180, 100, 410)
await animate("volley", range(20, 43), 98, 140, 430, 450)
await animate("mixed", range(44, 74), 80, 98, 600, 502)
await animate("seam", range(75, 90), 340, 360, 80, 40, 140)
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

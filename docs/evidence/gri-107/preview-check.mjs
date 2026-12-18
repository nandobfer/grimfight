import assert from "node:assert/strict"
import sharp from "sharp"
import { readFile } from "node:fs/promises"
import { dirname } from "node:path"
import { fileURLToPath } from "node:url"
const dir = dirname(fileURLToPath(import.meta.url))
const evidence = async (name) => JSON.parse(await readFile(`${dir}/${name}.json`))
assert.deepEqual(await evidence("edge-after"), await evidence("edge-before"), "last eligible step and first excluded step")
const hardware = process.argv[2] === "--hardware"
for (const prefix of hardware ? ["performance-hardware-"] : ["performance-", "performance-webgl-"]) {
    const baseline = await evidence(prefix + "before"),
        rig = await evidence(prefix + "after")
    assert.equal(rig.gpu, baseline.gpu)
    if (hardware) {
        assert.ok(rig.gpu && !/swiftshader|llvmpipe|softpipe|software|basic render|\bwarp\b|lavapipe/i.test(rig.gpu))
        assert.match(rig.webglStatus, /^enabled(?:_on|_force)?$/)
        for (const key of ["webglStatus", "browser", "renderer", "canvas", "dpr"]) assert.deepEqual(rig[key], baseline[key])
        console.log(rig.gpu, rig.browser, rig.canvas, rig.dpr)
    }
    for (const stage of ["combat", "burst"]) {
        const old = baseline[stage],
            current = rig[stage]
        assert.deepEqual(current.events, old.events, `${prefix}${stage} workload`)
        assert.deepEqual(current.counts, old.counts)
        if (hardware) {
            const reference = (await evidence("performance-webgl-before"))[stage]
            assert.deepEqual(current.events, reference.events, `${stage} reference workload`)
            assert.equal(current.lights, reference.lights)
            assert.equal(old.lights, current.lights)
            for (const [version, sample] of [["base", old], ["rig", current]]) {
                const { frame } = sample.metrics
                const values = [frame.fps, frame.average, frame.p95, frame.p99].map(metric => metric.value)
                assert.ok(values.every(value => Number.isFinite(value) && value > 0))
                console.log(stage, version, "FPS / avg / P95 / P99 (ms):", values.map(value => value.toFixed(2)).join(" / "), "lights:", sample.lights)
            }
        }
        for (const window of [old, current]) {
            assert.equal(window.metrics.graphicsPreset, "normal")
            assert.equal(window.metrics.pacing.physicsRate.value, 60, `${stage}: expected Arcade at 60 Hz`)
            assert.equal(window.metrics.frame.samples, 120)
            assert.equal(window.lights > 0, hardware || prefix.includes("webgl"))
            assert.ok(window.peaks.every((n) => n > 0))
            if (stage === "burst") assert.ok(window.peaks[2] >= 2)
        }
    }
}
if (hardware) process.exit(0)
const load = async (label) => JSON.parse(await readFile(`${dir}/combat-${label}.json`))
const before = await load("before"),
    after = await load("after")
assert.ok(after.hits.length && after.events.length && after.overlap.length)
for (const key of ["events", "overlap", "hits"]) assert.deepEqual(after[key], before[key], key)
for (const id of ["fx-fireball", "explosion"])
    for (const field of ["size", "relative"])
        after.bounds[id][field].forEach((value, i) => assert.ok(Math.abs(before.bounds[id][field][i] - value) < 1e-8))
assert.equal(after.requests.filter((x) => x.includes("particles/rig/")).length, 6)
assert.equal(after.requests.filter((x) => /particles\/(fire\/fire|explosion)/.test(x)).length, 0)
const root = process.argv[2] ?? "/tmp/opencode/gri107"
const probes = async (label) => JSON.parse(await readFile(`${dir}/probes-${label}.json`))
const a = await probes("before"),
    b = await probes("after")
for (const field of ["wall", "shield", "bounds", "orbs", "left"]) assert.deepEqual(a[field], b[field])
assert.equal(b.left, 0)
assert.deepEqual(b.pull.slice(1), a.pull.slice(1))
assert.ok(Math.abs(b.pull[0] - Math.atan2(b.pull[2], b.pull[1])) < 1e-8)
assert.equal(b.shield[2], 0)
assert.equal(b.wall[0], false)
assert.equal(b.shield[0], false)
for (const [i, row] of b.angles.entries()) row.forEach((n, j) => assert.ok(Math.abs(n - a.angles[i][j]) < 1e-8))
for (const kind of ["bounds", "orbs"]) {
    const images = await Promise.all(["before", "after"].map((label) => sharp(`${root}/${label}-${kind}.png`).resize(768, 768).png().toBuffer()))
    await sharp({ create: { width: 1536, height: 768, channels: 3, background: "#000" } })
        .composite(images.map((input, j) => ({ input, left: 768 * j, top: 0 })))
        .webp({ quality: 90 })
        .toFile(`${dir}/${kind}.webp`)
}
const loop = []
for (let i = 44; i < 52; i++) {
    const frames = await Promise.all(
        ["before", "after"].map((label) =>
            sharp(`${root}/${label}-loop${i}.png`).extract({ left: 200, top: 360, width: 160, height: 80 }).png().toBuffer(),
        ),
    )
    loop.push(
        await sharp({ create: { width: 320, height: 80, channels: 3, background: "#000" } })
            .composite(frames.map((input, j) => ({ input, left: 160 * j, top: 0 })))
            .removeAlpha()
            .raw()
            .toBuffer(),
    )
}
await sharp(Buffer.concat(loop), { raw: { width: 320, height: 80 * loop.length, channels: 3, pageHeight: 80 } })
    .webp({ quality: 94, loop: 0, delay: 90 })
    .toFile(`${dir}/loop.webp`)
const width = 768,
    height = 480,
    frames = []
for (let i = 0; i < 67; i++) {
    const frame = await sharp({ create: { width, height, channels: 3, background: "#000" } })
        .composite(["before", "after"].map((label, j) => ({ input: `${root}/${label}-${i}.png`, left: 384 * j, top: 0 })))
        .png()
        .toBuffer()
    frames.push(await sharp(frame).removeAlpha().raw().toBuffer())
}
await sharp(Buffer.concat(frames), { raw: { width, height: height * frames.length, channels: 3, pageHeight: height } })
    .webp({ quality: 82, loop: 0, delay: 33 })
    .toFile(`${dir}/combat.webp`)

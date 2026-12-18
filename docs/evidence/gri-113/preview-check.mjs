import sharp from "sharp"
import assert from "node:assert/strict"
import { readFileSync, copyFileSync } from "node:fs"
const dir = process.argv[2]
const out = "docs/evidence/gri-113"
const load = (name) => JSON.parse(readFileSync(`${dir}/${name}.json`))
const before = load("combat-before"),
    after = load("combat-after")
for (const [mode, run] of Object.entries(after)) {
    assert.deepEqual(run.events, before[mode].events)
    assert.ok(run.flight.length > 0)
    assert.equal(run.flight.length, before[mode].flight.length)
    run.flight.forEach((row, i) => row.forEach((v, j) => assert.ok(Math.abs(v - before[mode].flight[i][j]) < 1e-6, `${mode} ${i} ${j}`)))
    const hits = run.events.filter((e) => e[3] === "lightning")
    assert.equal(hits.length, mode === "isolated" ? 1 : mode === "chain" ? 5 : 10)
    const perf = load("performance-after")[mode]
    assert.equal(perf.remaining, 0)
    assert.deepEqual(
        perf.requests.sort(),
        ["lightningbolt", "lightninghit"].flatMap((id) => ["json", "png"].map((ext) => `/assets/particles/rig/${id}.${ext}`)),
    )
}
for (const key of ["bounds", "wall", "shield"]) after.isolated[key].forEach((v, i) => assert.ok(Math.abs(v - before.isolated[key][i]) < 1e-6))
assert.equal(after.isolated.shield[2], 0)
for (const name of ["combat", "performance"])
    for (const label of ["before", "after"]) {
        const file = `${name}-${label}.json`
        copyFileSync(`${dir}/${file}`, `${out}/${file}`)
    }
for (const id of [...Object.keys(after), "loop", "bounds"]) {
    const small = ["loop", "bounds"].includes(id),
        width = small ? 164 : 420,
        height = small ? 100 : 420
    const count = small ? (id === "loop" ? 27 : 1) : 83
    const frames = []
    for (let i = 0; i < count; i++) {
        const pair = ["before", "after"].map((label, j) => ({ input: `${dir}/${label}-${id}-${i}.png`, left: j * width, top: 0 }))
        frames.push(
            await sharp({ create: { width: width * 2, height, channels: 4, background: "black" } })
                .composite(pair)
                .raw()
                .toBuffer(),
        )
    }
    await sharp(Buffer.concat(frames), { raw: { width: width * 2, height: height * count, pageHeight: height, channels: 4 } })
        .webp({ quality: 86, delay: small ? 90 : 33, loop: 0 })
        .toFile(`${out}/${id}.webp`)
}

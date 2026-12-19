import assert from "node:assert/strict"
import { readFileSync, writeFileSync } from "node:fs"
import sharp from "sharp"

const folder = process.argv[2],
    dir = import.meta.dirname
const { includingTorch } = JSON.parse(readFileSync(`${dir}/../gri-107/inventory.json`, "utf8"))
const performance = { includingTorch }
for (const mode of ["canvas", "webgl"]) {
    const load = (name) => JSON.parse(readFileSync(`${folder}/${name}-${mode}.json`, "utf8"))
    const before = load("before"),
        after = load("after")
    assert.deepEqual(after.events, before.events)
    assert.deepEqual(
        after.flight.map(([step, , , x, y, w]) => [step, x, y, w]),
        before.flight.map(([step, , , x, y, w]) => [step, x, y, w]),
    )
    assert.ok(after.flight.every(([, x, y, cx, cy]) => Math.hypot(x - cx, y - cy) < 1e-6))
    assert.deepEqual(
        after.samples.map((row) => row.slice(0, 2)),
        before.samples.map((row) => row.slice(0, 2)),
    )
    assert.equal(after.remaining, 0)
    assert.equal(after.keys.length, 7)
    for (const key of ["Renewing Mist", "Ki Orb", "Vivify"]) assert.ok(after.events.some((e) => e[4] === key))
    performance[mode] = {}
    if (mode === "canvas") {
        assert.deepEqual(after.interruptions.map(row => row.event), ["accelerated", "retarget", "pending", "launched"])
        performance.interruptions = after.interruptions
        const input = after.interruptions.map((_, index) => ({
            input: `${folder}/after-canvas-${after.samples.length + index}.png`,
            left: (index % 2) * 520,
            top: Math.floor(index / 2) * 360,
        }))
        await sharp({ create: { width: 1040, height: 720, channels: 3, background: "black" } })
            .composite(input).webp({ quality: 92 }).toFile(`${dir}/interruptions.webp`)
    }
    for (const [label, { remaining, peak, keys, events, flight, samples, endpoints }] of Object.entries({ before, after })) {
        performance[mode][label] = { peak, remaining, keys, events: events.length, stepsInFlight: flight.length }
        if (mode === "canvas")
            writeFileSync(`${dir}/combat-${label}.json`, JSON.stringify({ events, flight, samples, endpoints }, null, 2) + "\n")
    }
    const clips =
        mode === "webgl"
            ? [["simultaneous", 0, after.samples.length]]
            : [
                  ["front", 0, 6, 40, 62, 245, 170],
                  ["middle", 5, 24, 164, 64, 212, 220],
                  ["back", 0, 37, 75, 212, 375, 145],
                  ["clone-expiration", 37, after.samples.length],
                  ["no-lights", 0, 37],
                  ["projectile-bounds", 14, 20, 182, 80, 154, 175],
              ]
    for (const [name, start, end, left = 0, top = 0, width = 520, height = 360] of clips) {
        const frames = []
        for (let i = start; i < end; i++) {
            const halves = await Promise.all(
                ["before", "after"].map(async (label, j) => ({
                    input: await sharp(`${folder}/${label}-${mode}-${i}.png`).extract({ left, top, width, height }).png().toBuffer(),
                    left: j * width,
                    top: 0,
                })),
            )
            if (name === "projectile-bounds") {
                const sample = after.flight.find((f) => f[0] === after.samples[i][0])
                if (!sample) continue
                for (const j of [0, 1])
                    halves.push({
                        input: Buffer.from(
                            `<svg width="${width}" height="${height}"><circle cx="${sample[3] - 126 - left}" cy="${sample[4] - 218 - top}" r="3" fill="none" stroke="#ff4973"/></svg>`,
                        ),
                        left: j * width,
                        top: 0,
                    })
            }
            frames.push(
                await sharp({ create: { width: width * 2, height, channels: 3, background: "black" } })
                    .composite(halves)
                    .removeAlpha()
                    .raw()
                    .toBuffer(),
            )
        }
        const delay = frames.map((_, i) =>
            name === "projectile-bounds"
                ? 150
                : Math.round(
                      (1000 / 60) * Math.min(mode === "canvas" ? 4 : 12, (after.samples[start + i + 1]?.[0] ?? after.samples[start + i][0] + 4) - after.samples[start + i][0]),
                  ),
        )
        await sharp(Buffer.concat(frames), { raw: { width: width * 2, height: height * frames.length, pageHeight: height, channels: 3 } })
            .webp({ quality: 88, loop: 0, delay })
            .toFile(`${dir}/${name}.webp`)
    }
}
writeFileSync(`${dir}/performance.json`, JSON.stringify(performance, null, 2) + "\n")

import assert from "node:assert/strict"
import { readFileSync, writeFileSync } from "node:fs"
import sharp from "sharp"

const dir = import.meta.dirname,
    folder = process.argv[2],
    width = 420,
    height = 360
const load = (path) => JSON.parse(readFileSync(path, "utf8"))
const duration = (id) => load(`public/assets/particles/rig/${id}.json`).clips.play.duration
const sample = 1000 / 30
for (const mode of ["canvas", "webgl"]) {
    const [before, after] = ["before", "after"].map((v) => load(`${folder}/${v}-${mode}.json`))
    assert.deepEqual(after.events, before.events)
    assert.deepEqual(after.probes, before.probes)
    assert.equal(after.draws, before.draws)
    assert.equal(after.remaining, 0)
    assert.deepEqual(after.counts.at(-1), [0, 1])
    const elapsed = (start, index) => sample * after.counts.slice(start, start + 13).filter((c) => c[index]).length
    assert.ok(Math.abs(elapsed(0, 0) - duration("ludens-tempest")) <= sample)
    assert.ok(Math.abs(elapsed(13, 1) - duration("titanic-hydra")) <= sample)
    assert.ok(Math.abs(elapsed(39, 1) - duration("titanic-hydra") / 2) <= sample)
    assert.deepEqual(after.counts[26], [1, 1])
    assert.deepEqual(after.counts[39], [0, 2])
    writeFileSync(`${dir}/${mode}.json`, JSON.stringify({ before, after }, null, 2) + "\n")
    const file = (v, i) => `${folder}/${v}-${mode}-${i}.png`
    const hud = load(`${folder}/hud-${mode}.json`)
    assert.deepEqual(hud.counts, [[1, 1]])
    assert.equal(hud.remaining, 0)
    await sharp(file("hud", 0)).webp({ lossless: true }).toFile(`${dir}/${mode}-hud.webp`)
    const angles = load(`${folder}/angles-${mode}.json`)
    assert.equal(angles.remaining, 0)
    assert.equal(angles.events[0][2], "Attack")
    assert.ok(angles.events[0][0] > 0)
    assert.ok(angles.counts.every(([mana, cone]) => mana === 0 && cone === 1))
    await sharp({ create: { width: width * 5, height, channels: 3, background: "black" } })
        .composite(angles.counts.map((_, i) => ({ input: file("angles", i), left: width * i, top: 0 })))
        .webp({ quality: 95 })
        .toFile(`${dir}/${mode}-angles.webp`)
    for (const [name, start] of [
        ["mana", 0],
        ["cone", 13],
        ["both", 26],
        ["double", 39],
    ]) {
        const frames = []
        for (let i = start; i < start + 13; i++) {
            const pair = ["before", "after"].map((v, j) => ({ input: file(v, i), left: j * width, top: 0 }))
            frames.push(
                await sharp({ create: { width: width * 2, height, channels: 3, background: "black" } })
                    .composite(pair)
                    .removeAlpha()
                    .raw()
                    .toBuffer(),
            )
        }
        await sharp(Buffer.concat(frames), { raw: { width: width * 2, height: height * frames.length, pageHeight: height, channels: 3 } })
            .webp({ quality: 88, loop: 0, delay: frames.map((_, i) => (i === 12 ? 440 : 33)) })
            .toFile(`${dir}/${mode}-${name}.webp`)
    }
    await sharp(file("after", 53)).webp({ lossless: true }).toFile(`${dir}/${mode}-final.webp`)
    for (const [i, c] of after.probes.slice(0, 2).entries()) {
        const hits = after.events.filter((e) => e[0] === c.step && e[2] === "Titanic Hydra" && e[5] > 0).map((e) => e[1])
        const dots = c.targets.map(([x, y, inside], j) => {
            assert.equal(hits.includes(j + 2), inside)
            if (i)
                assert.equal(
                    after.events.some((e) => e[0] === c.step && e[1] === j + 2 && e[2] === "Ludens Tempest" && e[5] > 0),
                    Math.hypot(x - 360, y - 360) <= 128,
                )
            return `<circle cx="${x - 160}" cy="${y - 180}" r="3" fill="${inside ? "lime" : "red"}"/>`
        })
        const x = c.r * Math.cos(c.half),
            y = c.r * Math.sin(c.half)
        const overlay = `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="360">
            ${i ? '<circle cx="200" cy="180" r="128" fill="none" stroke="cyan"/>' : ""}
            <path transform="translate(${c.x - 160} ${c.y - 180}) rotate(${(c.angle * 180) / Math.PI})" d="M0 0L${x} ${-y}A${c.r} ${c.r} 0 0 1 ${x} ${y}Z" fill="none" stroke="white"/>${dots.join("")}</svg>`
        await sharp(file("after", i ? 27 : 14))
            .composite([{ input: Buffer.from(overlay) }])
            .webp({ lossless: true })
            .toFile(`${dir}/${mode}-geometry-${i}.webp`)
    }
}

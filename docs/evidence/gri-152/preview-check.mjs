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

// Sample the copper rim on the actual screenshot before drawing diagnostic marks.
// Use multiple normals because damage text can obscure part of a side.
async function measureRim(path, cone) {
    const pixels = await sharp(path).removeAlpha().raw().toBuffer()
    const copper = (distance, angle) => {
        const x = Math.round(cone.x - 160 + distance * Math.cos(cone.angle + angle))
        const y = Math.round(cone.y - 180 + distance * Math.sin(cone.angle + angle))
        const offset = (y * width + x) * 3
        return pixels[offset] - pixels[offset + 2] > 80
    }
    const edges = [-1, 1, 0].map((side) => {
        const offsets = []
        for (let d = 16; d <= 70; d++) {
            for (let delta = 5; delta >= -4; delta--) {
                const visible = side ? copper(d, side * (cone.half + delta / d)) : copper(cone.r + delta, (d - 43) / 45)
                if (visible) {
                    offsets.push(delta)
                    break
                }
            }
        }
        assert.ok(offsets.length >= 10, `${path}: missing rim ${side}`)
        assert.ok(Math.max(...offsets) < 3, `${path}: rim reaches excluded targets on ${side}`)
        const median = offsets.sort((a, b) => a - b)[Math.floor(offsets.length / 2)]
        assert.ok(Math.abs(median) <= 2, `${path}: shifted rim ${side}`)
        return { side, samples: offsets.length, median, outermost: Math.max(...offsets) }
    })
    return edges
}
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
    const trim = load(`${folder}/trim-${mode}.json`)
    assert.deepEqual(trim.events, hud.events)
    assert.deepEqual(trim.counts, hud.counts)
    assert.equal(trim.remaining, 0)
    assert.deepEqual(
        hud.clips.map((c) => c.key),
        ["fx-ludens-tempest", "fx-titanic-hydra"],
    )
    for (const c of hud.clips) {
        const json = load(`public/assets/particles/rig/${c.key.slice(3)}.json`)
        assert.equal(c.name, json.animations.play[0])
        assert.equal(c.x, json.frames[c.name].spriteSourceSize.x)
    }
    assert.deepEqual(
        trim.clips,
        hud.clips.map((c) => ({ ...c, x: c.x + 1 })),
    )
    const solo = ["solo-before", "solo-after"].map((v) => load(`${folder}/${v}-${mode}.json`))
    assert.deepEqual(solo[0].events, solo[1].events)
    for (const run of solo) {
        assert.deepEqual(run.equipment, ["Ludens Tempest"])
        assert.equal(run.events.filter((e) => e[2] === "cast").length, 2)
        assert.equal(run.events.filter((e) => e[1] === 2 && e[2] === "Ludens Tempest" && e[5] > 0).length, 2)
        assert.ok(run.events.every((e) => e[2] !== "Titanic Hydra"))
        assert.equal(run.remaining, 0)
    }
    for (const i of [0, 13]) assert.deepEqual(solo[1].counts[i], [1, 0])
    assert.deepEqual(hud.counts, [[1, 1]])
    assert.equal(hud.remaining, 0)
    await sharp(file("hud", 0)).webp({ lossless: true }).toFile(`${dir}/${mode}-hud.webp`)
    const angles = load(`${folder}/angles-${mode}.json`)
    assert.equal(angles.remaining, 0)
    assert.equal(angles.events[0][2], "Attack")
    assert.ok(angles.events[0][0] > 0)
    assert.ok(angles.counts.every(([mana, cone]) => mana === 0 && cone === 1))
    assert.equal(angles.probes.length, 4)
    assert.equal(angles.counts.length, 5)
    const panels = [{ input: file("angles", 0), left: 0, top: 0 }]
    for (const [i, c] of angles.probes.entries()) {
        c.rim = await measureRim(file("angles", i + 1), c)
        assert.deepEqual(
            c.targets.map((p) => p.inside),
            [false, true, true, false, true, false, true, false],
        )
        const dots = c.targets.map((p) => {
            const hits = angles.events.filter((e) => e[0] === c.step && e[1] === p.id && e[2] === "Titanic Hydra")
            assert.equal(hits.length, Number(p.inside))
            if (p.inside) {
                assert.ok(p.before > p.after)
                assert.ok(Math.abs(p.before - p.after - hits[0][5]) < 1e-8)
            } else assert.equal(p.before, p.after)
            return `<circle cx="${p.x - 160}" cy="${p.y - 180}" r="1.3" stroke="black" stroke-width=".4" fill="${p.inside ? "lime" : "red"}"/>`
        })
        const x = c.r * Math.cos(c.half),
            y = c.r * Math.sin(c.half)
        const overlay = `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="360"><path transform="translate(${c.x - 160} ${c.y - 180}) rotate(${(c.angle * 180) / Math.PI})" d="M0 0L${x} ${-y}A${c.r} ${c.r} 0 0 1 ${x} ${y}Z" fill="none" stroke="white" stroke-width=".6"/>${dots.join("")}</svg>`
        const input = await sharp(file("angles", i + 1))
            .composite([{ input: Buffer.from(overlay) }])
            .png()
            .toBuffer()
        panels.push({ input, left: width * (i + 1), top: 0 })
    }
    writeFileSync(`${dir}/${mode}-checks.json`, JSON.stringify({ solo, angles, hud, trim }, null, 2) + "\n")
    await sharp({ create: { width: width * 5, height, channels: 3, background: "black" } })
        .composite(panels)
        .webp({ quality: 95 })
        .toFile(`${dir}/${mode}-angles.webp`)
    for (const [name, start] of [
        ["mana", 0],
        ["cone", 13],
        ["both", 26],
        ["double", 39],
    ]) {
        const frames = []
        const isolated = name === "mana"
        for (let i = start; i < start + (isolated ? 26 : 13); i++) {
            const pair = ["before", "after"].map((v, j) => ({ input: file(isolated ? `solo-${v}` : v, i), left: j * width, top: 0 }))
            frames.push(
                await sharp({ create: { width: width * 2, height, channels: 3, background: "black" } })
                    .composite(pair)
                    .removeAlpha()
                    .raw()
                    .toBuffer(),
            )
        }
        await sharp(Buffer.concat(frames), { raw: { width: width * 2, height: height * frames.length, pageHeight: height, channels: 3 } })
            .webp({ quality: 88, loop: 0, delay: frames.map((_, i) => (i === frames.length - 1 ? 440 : 33)) })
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

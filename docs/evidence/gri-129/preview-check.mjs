import assert from "node:assert/strict"
import { readFileSync, writeFileSync } from "node:fs"
import sharp from "sharp"

const out = (name) => new URL(name, import.meta.url)
const evidence = { before: {}, after: {} },
    resources = {}
for (const mode of ["canvas", "webgl"]) {
    const pairs = []
    for (const label of ["before", "after"]) {
        const { frames, samples, ...stats } = JSON.parse(readFileSync(`${process.argv[2]}/${label}-${mode}.json`))
        pairs.push(frames)
        evidence[label][mode] = stats
        resources[`${label}-${mode}`] = samples
        assert.equal(stats.remaining, 0)
        if (label === "before") continue
        assert.deepEqual(stats, evidence.before[mode])
        const rays = stats.hits.filter((hit) => hit.at(-1) === "Fire Ray")
        assert.equal(rays.length, 6)
        for (const [name, step, , , , count, tips] of samples) {
            assert.equal(tips.filter((t) => t[2] === "fire-ray-tip-15").length, rays.filter((hit) => hit[1] === step).length)
            if (name === "interruptions" && step >= stats.casts.find((c) => c[0] === name)[1] + 9) assert.equal(count, 0)
        }
    }
    for (const name of Object.keys(pairs[0])) {
        const width = 880,
            height = 400,
            stack = []
        for (const [i] of pairs[0][name].entries()) {
            const frame = sharp({ create: { width, height, channels: 3, background: "black" } }).composite(
                pairs.map((p, j) => ({ input: Buffer.from(p[name][i], "base64"), left: j * 440, top: 0 })),
            )
            if (mode === "canvas" && name === "far" && i === 13)
                await sharp(await frame.png().toBuffer())
                    .resize(width * 2)
                    .png()
                    .toFile(out("detail.png").pathname)
            stack.push(await frame.removeAlpha().raw().toBuffer())
        }
        const file = mode === "webgl" ? name : name === "far" ? "no-lights" : `${name}-canvas`
        await sharp(Buffer.concat(stack), { raw: { width, height: height * stack.length, pageHeight: height, channels: 3 } })
            .webp({ quality: 88, effort: 2, delay: 50, loop: 0 })
            .toFile(out(file + ".webp").pathname)
    }
}
for (const label of ["before", "after"]) writeFileSync(out(`combat-${label}.json`), JSON.stringify(evidence[label], null, 2) + "\n")
writeFileSync(out("performance.json"), JSON.stringify(resources) + "\n")

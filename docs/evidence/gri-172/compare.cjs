// Run from the capture directory after both passes. Keep the raw files outside the repo.
const sharp = require("sharp")
const fs = require("node:fs")
const assert = require("node:assert/strict")

async function compare() {
    const metrics = {}
    for (const file of fs.readdirSync(".").filter((f) => /^before-.*\.json$/.test(f))) {
        const id = file.slice(7, -5)
        const [before, after] = ["before", "after"].map((label) => JSON.parse(fs.readFileSync(`${label}-${id}.json`)))
        assert.deepEqual(before.units, after.units)
        metrics[id] = { units: before.units, before: before.metrics, after: after.metrics }
        for (const key of Object.keys(before.metrics)) {
            const a = before.metrics[key],
                b = after.metrics[key]
            assert.equal(a.tick, b.tick)
            assert.equal(a.lights - a.budget, 4)
            assert.equal(b.lights - b.budget, 0)
            assert.equal(a.flames - b.flames, 4)
            if (!key.endsWith("normal")) continue
            const pair = ["before", "after"].map((label, i) => ({ input: `${label}-${id}-${key}.webp`, left: i * 768, top: 0 }))
            const blank = (width, height) => sharp({ create: { width, height, channels: 3, background: "black" } })
            await blank(1536, 768).composite(pair).webp({ quality: 92 }).toFile(`${id}-${key}.webp`)
            if (key === "idle-normal" && id.includes("-0-")) {
                const crops = []
                for (const { input, left } of pair)
                    for (const [i, x] of [80, 528].entries())
                        for (const [j, y] of [80, 500].entries()) {
                            const crop = await sharp(input).extract({ left: x, top: y, width: 160, height: 160 }).toBuffer()
                            crops.push({ input: crop, left: (left / 768) * 320 + i * 160, top: j * 160 })
                        }
                await blank(640, 320).composite(crops).webp({ quality: 95 }).toFile(`${id}-corners.webp`)
            }
        }
    }
    assert.equal(Object.keys(metrics).length, 12)
    fs.writeFileSync("metrics.json", JSON.stringify(metrics, null, 2) + "\n")
}
compare()

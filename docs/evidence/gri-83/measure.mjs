// pnpm exec node docs/evidence/gri-83/measure.mjs <sheet directory> <browser output>
import assert from "node:assert/strict"
import { readFileSync, statSync, writeFileSync } from "node:fs"
import { createHash } from "node:crypto"
import { join } from "node:path"
import sharp from "sharp"

const [sheets, browser] = process.argv.slice(2)
const base = "public/assets/spritesheets/characters/rodolfo"
const output = "docs/evidence/gri-83"
const atlas = JSON.parse(readFileSync(`${base}.json`, "utf8"))
const bytes = (path) => statSync(path).size
const hash = (path) => createHash("sha256").update(readFileSync(path)).digest("hex")
const { data, info } = await sharp(`${base}.png`).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
const bounds = {}
for (const [key, names] of Object.entries(atlas.animations)) {
    const xs = [],
        ys = [],
        soles = []
    for (const name of names) {
        const { frame, spriteSourceSize } = atlas.frames[name]
        let sole = 0
        for (let y = 0; y < frame.h; y++)
            for (let x = 0; x < frame.w; x++) {
                const alpha = data[4 * ((frame.y + y) * info.width + frame.x + x) + 3]
                if (alpha < 128) continue // exclude the translucent shadow
                xs.push(spriteSourceSize.x + x)
                ys.push(spriteSourceSize.y + y)
                sole = Math.max(sole, spriteSourceSize.y + y)
            }
        soles.push(sole)
    }
    bounds[key] = { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), soles }
    assert(Math.min(...xs, ...ys) > 0 && Math.max(...xs) < 63 && Math.max(...soles) <= atlas.meta.feet.y + 1, key)
}
const cost = {
    rgbaBytes: info.width * info.height * 4,
    downloadBytes: bytes(`${base}.png`) + bytes(`${base}.json`),
    portraitBytes: bytes("public/assets/portraits/rodolfo-rig.webp"),
    bounds,
}
console.log(cost)
const save = (name, value) => writeFileSync(join(output, name), `${JSON.stringify(value, null, 2)}\n`)
save("rodolfo-check-cost.json", cost)
async function convert(file, name, crop) {
    const src = sharp(`${file}.png`)
    if (crop) src.extract(crop)
    await src.webp({ lossless: true }).toFile(join(output, `${name}.webp`))
}
await convert(join(sheets, "rodolfo-sheet-1x"), "contact-sheet-1x")
await convert(join(sheets, "rodolfo-portrait-4x"), "portrait-rig-4x")
await convert(join(sheets, "rodolfo-portrait-sizes"), "portrait-sizes")
if (browser) {
    const report = JSON.parse(readFileSync(join(browser, "rodolfo-check.json"), "utf8"))
    assert.deepEqual(report.problems, [])
    for (const { files } of report.loadRows) for (const [path, digest] of Object.entries(files)) assert.equal(hash(`public/assets/${path}`), digest)
    for (const { src, sha256 } of Object.values(report.portrait)) assert.equal(hash(`public/${src.split("?")[0]}`), sha256)
    save("rodolfo-check.json", report)
    for (const name of [
        "preview-rodolfo-1x",
        "preview-rodolfo-2x",
        "preview-rodolfo-4x",
        "preview-rodolfo-casting",
        "preview-rodolfo-stepped",
        "preview-rodolfo-impact",
        "battle-rodolfo",
        "battle-fate-sorcery",
        "history-atlas",
        "history-legacy",
        "reversal-atlas",
        "reversal-legacy",
    ])
        await convert(join(browser, name), name)
    await convert(join(browser, "preview-pilotos-rodolfo"), "preview-pilotos-rodolfo", { left: 1536, top: 0, width: 1024, height: 1386 })
}

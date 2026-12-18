// Reconstruct the logical frame before enlarging: trimming must not align the eyes or the feet.
import sharp from "sharp"
import { readFileSync } from "node:fs"
import { rigAtlasPaths } from "../../../src/game/creature/visual/CreatureVisualMigration.ts"

const paths = rigAtlasPaths({ name: "slime", kind: "monster", legacy: "procedural" })
const atlas = JSON.parse(readFileSync(`public/assets/${paths.atlasPath}`, "utf8"))
const png = readFileSync(`public/assets/${paths.texturePath}`)
const directions = ["up", "left", "down", "right"]
for (const [action, zoom] of [["casting", 2], ["idle", 4]]) {
    const rows = directions.map(dir => atlas.animations[`${action}_${dir}`])
    const parts = []
    for (const [i, row] of rows.entries()) {
        for (const [j, key] of row.entries()) {
            const { frame: f, spriteSourceSize: trim } = atlas.frames[key]
            const input = await sharp(png).extract({ left: f.x, top: f.y, width: f.w, height: f.h }).png().toBuffer()
            parts.push({ input, left: j * 64 + trim.x, top: i * 64 + trim.y })
        }
    }
    const width = rows[0].length * 64
    const sheet = await sharp({ create: { width, height: rows.length * 64, channels: 4, background: "#121827" } }).composite(parts).png().toBuffer()
    await sharp(sheet).resize(width * zoom, null, { kernel: "nearest" }).webp({ lossless: true }).toFile(new URL(`${action}-${zoom}x.webp`, import.meta.url).pathname)
}

// Run from the project root with pnpm exec node docs/evidence/gri-82/bounds.mjs
import assert from "node:assert/strict"
import { readFileSync, writeFileSync } from "node:fs"
import sharp from "sharp"
import { OPAQUE_ALPHA } from "../../../scripts/creature-rig/airborne.ts"

const base = "public/assets/spritesheets/characters/maricuri"
const atlas = JSON.parse(readFileSync(`${base}.json`, "utf8"))
const { data, info } = await sharp(`${base}.png`).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
const boxes = {}
for (const [name, { frame, spriteSourceSize: offset }] of Object.entries(atlas.frames)) {
    const xs = [], ys = []
    for (let y = 0; y < frame.h; y++) for (let x = 0; x < frame.w; x++) {
        if (data[((frame.y + y) * info.width + frame.x + x) * 4 + 3] < OPAQUE_ALPHA) continue
        xs.push(offset.x + x)
        ys.push(offset.y + y)
    }
    assert(xs.length && Math.min(...xs, ...ys) > 0 && Math.max(...xs) < 63 && Math.max(...ys) <= atlas.meta.feet.y, name)
    boxes[name] = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
}
const ticks = Object.fromEntries(Object.entries(atlas.animations).map(([key, names]) => [key, names.map(name => boxes[name])]))
writeFileSync(new URL("./bounds.json", import.meta.url), JSON.stringify({ alpha: OPAQUE_ALPHA, order: "xmin ymin xmax ymax (inclusive)", ticks }, null, 2).replace(/\[\s+(\d+),\s+(\d+),\s+(\d+),\s+(\d+)\s+\]/g, "[$1, $2, $3, $4]") + "\n")

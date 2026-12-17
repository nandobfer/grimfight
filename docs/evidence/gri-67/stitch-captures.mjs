// Stitches the preview captures that melo-check.mjs saved in parts (a canvas larger than its scroll
// container is only painted where it is visible) into one image per capture, and reports how far the
// drawn content reaches, so a cut grid shows up as a content edge short of the canvas width.
//
//   node docs/evidence/gri-67/stitch-captures.mjs <dir with melo-check.json and the parts> [<out dir>]
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import sharp from "sharp"

const source = process.argv[2]
const out = process.argv[3] ?? source
const evidence = JSON.parse(readFileSync(join(source, "melo-check.json"), "utf8"))
const report = {}
const WEBP_MAX = 16383

for (const view of Object.values(evidence.preview ?? {})) {
    for (const shot of view?.shots ?? []) {
        const composites = []
        for (const part of shot.parts) composites.push({ input: await sharp(join(source, part.file)).ensureAlpha().toBuffer(), left: part.x, top: part.y })
        const image = sharp({ create: { width: shot.canvas.width, height: shot.canvas.height, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 1 } } }).composite(composites)
        const { data, info } = await image.clone().raw().toBuffer({ resolveWithObject: true })
        // The compare scene paints its background on every pixel: the right-most column that is not
        // pure black is where the drawn content ends.
        let contentRight = -1
        for (let x = info.width - 1; x >= 0 && contentRight < 0; x--) {
            for (let y = 0; y < info.height; y++) {
                const index = (y * info.width + x) * info.channels
                if (data[index] || data[index + 1] || data[index + 2]) {
                    contentRight = x
                    break
                }
            }
        }
        // WebP stops at 16383 px per side: a wider grid (the pilots at 2x) is written in vertical
        // slices `<name>-<n>.webp`, left to right.
        const files = []
        if (info.width <= WEBP_MAX) {
            await sharp(data, { raw: info }).webp({ quality: 82 }).toFile(join(out, `${shot.name}.webp`))
            files.push(`${shot.name}.webp`)
        } else {
            for (let left = 0, index = 1; left < info.width; left += WEBP_MAX, index++) {
                const width = Math.min(WEBP_MAX, info.width - left)
                await sharp(data, { raw: info }).extract({ left, top: 0, width, height: info.height }).webp({ quality: 82 }).toFile(join(out, `${shot.name}-${index}.webp`))
                files.push(`${shot.name}-${index}.webp`)
            }
        }
        report[shot.name] = { canvas: `${shot.canvas.width}x${shot.canvas.height}`, parts: shot.parts.length, contentRightPx: contentRight, files }
    }
}

writeFileSync(join(source, "stitched.json"), `${JSON.stringify(report, null, 2)}\n`)
console.log(JSON.stringify(report, null, 2))

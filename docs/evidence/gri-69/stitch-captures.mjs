// Stitches the preview captures that fandral-check.mjs saved in parts (a canvas larger than its scroll
// container is only painted where it is visible) into one image per capture, and reports how far the
// drawn content reaches, so a cut grid shows up as a content edge short of the canvas width.
//
//   node docs/evidence/gri-69/stitch-captures.mjs <dir with fandral-check.json and the parts> [<out dir>]
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import sharp from "sharp"

const source = process.argv[2]
const out = process.argv[3] ?? source
const evidence = JSON.parse(readFileSync(join(source, "fandral-check.json"), "utf8"))
const report = {}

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
        await image.webp({ quality: 82 }).toFile(join(out, `${shot.name}.webp`))
        report[shot.name] = { canvas: `${shot.canvas.width}x${shot.canvas.height}`, parts: shot.parts.length, contentRightPx: contentRight }
    }
}

writeFileSync(join(source, "stitched.json"), `${JSON.stringify(report, null, 2)}\n`)
console.log(JSON.stringify(report, null, 2))

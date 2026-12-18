// Adapted from docs/evidence/gri-69/stitch-captures.mjs (left untouched: it documents GRI-69).
// Stitches the preview captures that robilton-check.mjs saved in parts (a canvas larger than its scroll
// container is only painted where it is visible) into one image per capture, and reports how far the
// drawn content reaches, so a cut grid shows up as a content edge short of the canvas width.
//
//   node docs/evidence/gri-75/stitch-captures.mjs <dir with robilton-check.json and the parts> [<out dir>]
//
// The results also go into <dir>/robilton-check.json -> preview.stitched (and stitched.json).
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import sharp from "sharp"

const source = process.argv[2]
const out = process.argv[3] ?? source
const evidence = JSON.parse(readFileSync(join(source, "robilton-check.json"), "utf8"))
const report = {}
const failures = []
/** Share of a sprite box that must differ from its background for the cell to count as drawn. */
const MIN_DRAWN_FRACTION = 0.08
const WEBP_MAX_SIDE = 16383
const SLICE_WIDTH = 16000
/** Prefix of the problems the stitching adds to the report. */
const STITCH_PROBLEM = "stitch: "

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
        // Robilton's 20 atlas cells must be drawn in the published image: inside each sprite box (grid
        // coordinates), enough pixels differ from the box's most common colour (its background) to
        // be Robilton, so it is not an empty or uncaptured stretch.
        const cells = shot.robiltonCells ?? []
        const drawnCells = cells.filter((cell) => {
            const counts = new Map()
            let total = 0
            for (let y = Math.max(0, cell.y); y < Math.min(info.height, cell.y + cell.height); y++) {
                for (let x = Math.max(0, cell.x); x < Math.min(info.width, cell.x + cell.width); x++) {
                    const index = (y * info.width + x) * info.channels
                    const colour = (data[index] << 16) | (data[index + 1] << 8) | data[index + 2]
                    counts.set(colour, (counts.get(colour) ?? 0) + 1)
                    total++
                }
            }
            const background = Math.max(0, ...counts.values())
            return total > 0 && (total - background) / total >= MIN_DRAWN_FRACTION
        })
        // WebP holds at most 16383 px a side: a wider grid (the pilots view) is published as
        // consecutive vertical slices `<name>-1.webp`, `<name>-2.webp`, ... that join edge to edge.
        const files = []
        const raw = { raw: { width: info.width, height: info.height, channels: info.channels } }
        if (info.width <= WEBP_MAX_SIDE) {
            await sharp(data, raw).webp({ quality: 82 }).toFile(join(out, `${shot.name}.webp`))
            files.push(`${shot.name}.webp`)
        } else {
            for (let left = 0, index = 1; left < info.width; left += SLICE_WIDTH, index++) {
                const width = Math.min(SLICE_WIDTH, info.width - left)
                const file = `${shot.name}-${index}.webp`
                await sharp(data, raw).extract({ left, top: 0, width, height: info.height }).webp({ quality: 82 }).toFile(join(out, file))
                files.push(file)
            }
        }
        // GRI-75: Robilton's own 20 cells, cut from the stitched image and laid out as a mosaic (rows: idle,
        // walking, attacking1, attacking2, casting; columns: up, left, down, right), since the pilots grid
        // spreads them over a canvas too wide to read whole.
        if (cells.length) {
            const ACTIONS = ["idle", "walking", "attacking1", "attacking2", "casting"]
            const DIRECTIONS = ["up", "left", "down", "right"]
            const margin = 4
            const tileWidth = Math.max(...cells.map((cell) => cell.width)) + 2 * margin
            const tileHeight = Math.max(...cells.map((cell) => cell.height)) + 2 * margin
            const tiles = []
            for (const cell of cells) {
                const match = /-(idle|walking|attacking1|attacking2|casting)-(up|left|down|right)$/.exec(cell.key ?? "")
                if (!match) continue
                const left = Math.max(0, cell.x - margin)
                const top = Math.max(0, cell.y - margin)
                const width = Math.min(info.width - left, cell.width + 2 * margin)
                const height = Math.min(info.height - top, cell.height + 2 * margin)
                const input = await sharp(data, raw).extract({ left, top, width, height }).png().toBuffer()
                tiles.push({ input, left: DIRECTIONS.indexOf(match[2]) * tileWidth, top: ACTIONS.indexOf(match[1]) * tileHeight })
            }
            const file = `${shot.name}-robilton.webp`
            const mosaic = await sharp({ create: { width: DIRECTIONS.length * tileWidth, height: ACTIONS.length * tileHeight, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 1 } } }).composite(tiles).png().toBuffer()
            await sharp(mosaic).webp({ quality: 88 }).toFile(join(out, file))
            files.push(file)
        }
        report[shot.name] = { canvas: `${shot.canvas.width}x${shot.canvas.height}`, parts: shot.parts.length, files, contentRightPx: contentRight, robiltonCellsDrawn: `${drawnCells.length}/${cells.length}` }
        if (cells.length !== 20 || drawnCells.length !== cells.length) failures.push(`${shot.name}: ${drawnCells.length} of ${cells.length} Robilton cells drawn (expected 20 of 20)`)
    }
}

writeFileSync(join(source, "stitched.json"), `${JSON.stringify(report, null, 2)}\n`)
// The published report carries these results in `preview.stitched`: written into the report the
// captures came from, so the reproduction produces the committed format. The stitching failures join
// its problems and its status; a new stitching replaces the diagnoses of the previous one.
if (evidence.preview) {
    evidence.preview.stitched = report
    evidence.problems = [...(evidence.problems ?? []).filter((problem) => !problem.startsWith(STITCH_PROBLEM)), ...failures.map((failure) => `${STITCH_PROBLEM}${failure}`)]
    evidence.ok = evidence.problems.length === 0
    writeFileSync(join(source, "robilton-check.json"), `${JSON.stringify(evidence, null, 2)}\n`)
}
console.log(JSON.stringify(report, null, 2))
if (failures.length) {
    console.error(failures.join("\n"))
    process.exit(1)
}

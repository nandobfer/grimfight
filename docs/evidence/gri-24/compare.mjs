// GRI-24 offline comparison: every animation frame of Fireball, FireHit and torch, at the
// size it is drawn in game, rendered from the original PNG ("before") and from the atlas
// frame rebuilt inside its source size and compensated scale ("after"). Does not load the game.
//
//   node docs/evidence/gri-24/compare.mjs
//
// Writes compare.json (per-frame metrics) and compare-<texture>.png (before | after pairs).
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import sharp from "sharp"
import { FIRE_SEQUENCE_LIST, fireFrameName, fireSpriteScale } from "../../../src/game/fx/FireTextures.ts"

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, "../../..")
const COLUMNS = 8
const GAP = 4
const BACKGROUND = { r: 24, g: 24, b: 28, alpha: 1 }

const raw = async (image) => {
    const { data, info } = await image.ensureAlpha().raw().toBuffer({ resolveWithObject: true })
    return { data, width: info.width, height: info.height }
}

/** Alpha bounding box and alpha-weighted centroid of a raw RGBA frame. */
function shape({ data, width, height }) {
    let minX = width, minY = height, maxX = -1, maxY = -1, sum = 0, cx = 0, cy = 0
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const alpha = data[(y * width + x) * 4 + 3]
            if (!alpha) continue
            if (x < minX) minX = x
            if (x > maxX) maxX = x
            if (y < minY) minY = y
            if (y > maxY) maxY = y
            sum += alpha
            cx += x * alpha
            cy += y * alpha
        }
    }
    if (maxX < 0) return { bbox: null, centroid: null }
    return { bbox: { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 }, centroid: { x: cx / sum, y: cy / sum } }
}

function meanAbsDiff(a, b) {
    let total = 0
    for (let i = 0; i < a.data.length; i++) total += Math.abs(a.data[i] - b.data[i])
    return total / a.data.length
}

const round = (value) => Math.round(value * 1000) / 1000

async function compareSequence(sequence) {
    const atlas = JSON.parse(readFileSync(join(ROOT, "public/assets", sequence.atlasPath), "utf8"))
    const page = join(ROOT, "public/assets", sequence.texturePath)
    const scale = fireSpriteScale(sequence)
    const width = Math.round(sequence.sourceSize.width * sequence.displayScale)
    const height = Math.round(sequence.sourceSize.height * sequence.displayScale)

    const frames = []
    const pairs = []
    for (let index = 0; index < sequence.frameCount; index++) {
        const before = await raw(sharp(join(ROOT, sequence.sourceDir, sequence.sourceFile(index))).ensureAlpha().resize(width, height, { fit: "fill", kernel: "lanczos3" }))

        const entry = atlas.frames[fireFrameName(sequence, index)]
        const cropped = await sharp(page).extract({ left: entry.frame.x, top: entry.frame.y, width: entry.frame.w, height: entry.frame.h }).png().toBuffer()
        const rebuilt = await sharp({ create: { width: entry.sourceSize.w, height: entry.sourceSize.h, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
            .composite([{ input: cropped, left: entry.spriteSourceSize.x, top: entry.spriteSourceSize.y }])
            .png()
            .toBuffer()
        // drawn size = source size x compensated scale, the same box the original covered
        const after = await raw(sharp(rebuilt).resize(width, height, { fit: "fill", kernel: "lanczos3" }))

        const beforeShape = shape(before)
        const afterShape = shape(after)
        frames.push({
            frame: index,
            meanAbsDiff: round(meanAbsDiff(before, after)),
            bboxBefore: beforeShape.bbox,
            bboxAfter: afterShape.bbox,
            centroidBefore: beforeShape.centroid && { x: round(beforeShape.centroid.x), y: round(beforeShape.centroid.y) },
            centroidAfter: afterShape.centroid && { x: round(afterShape.centroid.x), y: round(afterShape.centroid.y) },
        })
        pairs.push([before, after])
    }

    // jitter: the frame-to-frame centroid motion must be the same before and after
    let maxJitterDelta = 0
    let maxCentroidOffset = 0
    let maxBboxEdgeDelta = 0
    for (let i = 0; i < frames.length; i++) {
        const frame = frames[i]
        if (frame.centroidBefore && frame.centroidAfter) {
            maxCentroidOffset = Math.max(maxCentroidOffset, Math.hypot(frame.centroidBefore.x - frame.centroidAfter.x, frame.centroidBefore.y - frame.centroidAfter.y))
        }
        if (frame.bboxBefore && frame.bboxAfter) {
            const a = frame.bboxBefore, b = frame.bboxAfter
            maxBboxEdgeDelta = Math.max(maxBboxEdgeDelta, Math.abs(a.x - b.x), Math.abs(a.y - b.y), Math.abs(a.x + a.w - b.x - b.w), Math.abs(a.y + a.h - b.y - b.h))
        }
        const previous = frames[i - 1]
        if (previous?.centroidBefore && previous.centroidAfter && frame.centroidBefore && frame.centroidAfter) {
            const moveBefore = { x: frame.centroidBefore.x - previous.centroidBefore.x, y: frame.centroidBefore.y - previous.centroidBefore.y }
            const moveAfter = { x: frame.centroidAfter.x - previous.centroidAfter.x, y: frame.centroidAfter.y - previous.centroidAfter.y }
            maxJitterDelta = Math.max(maxJitterDelta, Math.hypot(moveBefore.x - moveAfter.x, moveBefore.y - moveAfter.y))
        }
    }

    // contact sheet: before | after for every frame, over a dark background
    const cellWidth = width * 2 + GAP
    const rows = Math.ceil(pairs.length / COLUMNS)
    const composites = []
    for (const [index, [before, after]] of pairs.entries()) {
        const left = (index % COLUMNS) * (cellWidth + GAP * 3) + GAP
        const top = Math.floor(index / COLUMNS) * (height + GAP * 3) + GAP
        for (const [offset, image] of [[0, before], [width + GAP, after]]) {
            composites.push({ input: Buffer.from(image.data), raw: { width, height, channels: 4 }, left: left + offset, top })
        }
    }
    const sheet = `compare-${sequence.key}.png`
    await sharp({ create: { width: COLUMNS * (cellWidth + GAP * 3) + GAP, height: rows * (height + GAP * 3) + GAP, channels: 4, background: BACKGROUND } })
        .composite(composites)
        .png({ compressionLevel: 9 })
        .toFile(join(HERE, sheet))

    return {
        texture: sequence.key,
        animation: sequence.animationKey,
        drawnSize: `${width}x${height}`,
        spriteScale: { x: round(scale.x), y: round(scale.y) },
        frames: frames.length,
        summary: {
            maxMeanAbsDiff: Math.max(...frames.map((frame) => frame.meanAbsDiff)),
            avgMeanAbsDiff: round(frames.reduce((sum, frame) => sum + frame.meanAbsDiff, 0) / frames.length),
            maxCentroidOffsetPx: round(maxCentroidOffset),
            maxFrameToFrameJitterDeltaPx: round(maxJitterDelta),
            maxBboxEdgeDeltaPx: maxBboxEdgeDelta,
        },
        sheet,
        perFrame: frames,
    }
}

const report = {
    method:
        "Each frame drawn at its in-game size (original size x display scale) from the original PNG and from the atlas frame rebuilt in its source size; lanczos3 for both. meanAbsDiff is per RGBA channel (0-255). Centroid is alpha-weighted. Jitter delta compares frame-to-frame centroid motion before vs after.",
    sequences: [],
}
mkdirSync(HERE, { recursive: true })
for (const sequence of FIRE_SEQUENCE_LIST) report.sequences.push(await compareSequence(sequence))
writeFileSync(join(HERE, "compare.json"), `${JSON.stringify(report, null, 2)}\n`)
for (const sequence of report.sequences) console.log(sequence.texture, sequence.drawnSize, JSON.stringify(sequence.summary))

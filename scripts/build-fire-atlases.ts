/**
 * Offline generator of the fire atlases (Fireball, FireHit, torch).
 *
 *   pnpm atlas:fire           regenerate public/assets/particles/fire/* and the inventory
 *   pnpm atlas:fire --check   regenerate in memory and compare with the committed files
 *
 * Reads only the frames each animation uses from assets-src/, downscales every whole
 * frame (so all frames keep the same source size), trims transparent borders, merges
 * identical frames and packs them into one page per sequence. Fails when the pages
 * reach the RGBA budget. Node 24+ runs this TypeScript directly.
 */
import { createHash } from "node:crypto"
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import sharp from "sharp"
import {
    FIRE_ATLAS_OVERSAMPLE,
    FIRE_SEQUENCE_LIST,
    fireFrameName,
    fireGeneratedSize,
    type FireSequence,
} from "../src/game/fx/FireTextures.ts"
import { FIRE_TEXTURE_BUDGET_BYTES, framesRgbaBytes, pagesRgbaBytes, toMiB, withinFireBudget } from "./fire-atlas/budget.ts"
import { packAtlas, packingProblems, type PackItem } from "./fire-atlas/pack.ts"
import { blitRgba, cropRgba, trimRect, type Rect } from "./fire-atlas/trim.ts"

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..")
const PUBLIC_ASSETS = join(ROOT, "public/assets")
const INVENTORY_PATH = join(ROOT, "docs/evidence/gri-24/inventory.json")
const PADDING = 2
const MAX_PAGE_SIZE = 2048

/** Frames each sequence loaded before the atlases (one texture per PNG, at full size). */
const LEGACY_LOADED_FRAMES: Record<string, number> = {
    "fx-fireball": 41,
    "fx-firehit": 34,
    "fx-torch": 53,
}

interface AtlasFrameJson {
    frame: { x: number; y: number; w: number; h: number }
    rotated: false
    trimmed: boolean
    spriteSourceSize: { x: number; y: number; w: number; h: number }
    sourceSize: { w: number; h: number }
}

export interface AtlasJson {
    frames: Record<string, AtlasFrameJson>
    meta: {
        app: string
        image: string
        format: "RGBA8888"
        size: { w: number; h: number }
        scale: "1"
        textureScale: number
        oversample: number
        originalFrameSize: { w: number; h: number }
        source: string
        uniqueFrames: number
    }
}

interface BuiltAtlas {
    sequence: FireSequence
    json: AtlasJson
    rgba: Uint8Array
    width: number
    height: number
}

async function loadFrame(sequence: FireSequence, index: number) {
    const file = join(ROOT, sequence.sourceDir, sequence.sourceFile(index))
    if (!existsSync(file)) throw new Error(`Missing source frame ${file}`)

    const size = fireGeneratedSize(sequence)
    const { data, info } = await sharp(file)
        .ensureAlpha()
        .resize(size.width, size.height, { fit: "fill", kernel: "lanczos3" })
        .raw()
        .toBuffer({ resolveWithObject: true })
    if (info.channels !== 4 || info.width !== size.width || info.height !== size.height) {
        throw new Error(`Unexpected resize output for ${file}: ${info.width}x${info.height}x${info.channels}`)
    }
    return new Uint8Array(data.buffer, data.byteOffset, data.byteLength)
}

async function buildAtlas(sequence: FireSequence): Promise<BuiltAtlas> {
    const size = fireGeneratedSize(sequence)
    const frames: { name: string; trim: Rect; hash: string }[] = []
    const unique = new Map<string, { item: PackItem; pixels: Uint8Array }>()

    for (let index = 0; index < sequence.frameCount; index++) {
        const pixels = await loadFrame(sequence, index)
        const trim = trimRect(pixels, size.width, size.height)
        const cropped = cropRgba(pixels, size.width, trim)
        const hash = createHash("sha1").update(cropped).digest("hex")
        if (!unique.has(hash)) unique.set(hash, { item: { id: hash, width: trim.width, height: trim.height }, pixels: cropped })
        frames.push({ name: fireFrameName(sequence, index), trim, hash })
    }

    const page = packAtlas(
        [...unique.values()].map(({ item }) => item),
        { padding: PADDING, maxSize: MAX_PAGE_SIZE }
    )
    const problems = packingProblems(page, PADDING)
    if (problems.length) throw new Error(`Invalid packing for ${sequence.key}: ${problems.join("; ")}`)

    const rgba = new Uint8Array(page.width * page.height * 4)
    const positions = new Map(page.placements.map((placement) => [placement.id, placement]))
    for (const [hash, { pixels }] of unique) blitRgba(rgba, page.width, pixels, positions.get(hash)!)

    const json: AtlasJson = {
        frames: {},
        meta: {
            app: "grimfight scripts/build-fire-atlases.ts",
            image: sequence.texturePath.split("/").pop()!,
            format: "RGBA8888",
            size: { w: page.width, h: page.height },
            scale: "1",
            textureScale: sequence.textureScale,
            oversample: FIRE_ATLAS_OVERSAMPLE,
            originalFrameSize: { w: sequence.sourceSize.width, h: sequence.sourceSize.height },
            source: sequence.sourceDir,
            uniqueFrames: unique.size,
        },
    }
    for (const frame of frames) {
        const placement = positions.get(frame.hash)!
        json.frames[frame.name] = {
            frame: { x: placement.x, y: placement.y, w: frame.trim.width, h: frame.trim.height },
            rotated: false,
            trimmed: frame.trim.width !== size.width || frame.trim.height !== size.height,
            spriteSourceSize: { x: frame.trim.x, y: frame.trim.y, w: frame.trim.width, h: frame.trim.height },
            sourceSize: { w: size.width, h: size.height },
        }
    }

    return { sequence, json, rgba, width: page.width, height: page.height }
}

function inventory(atlases: BuiltAtlas[]) {
    const rows = atlases.map(({ sequence, width, height, json }) => {
        const loadedBefore = LEGACY_LOADED_FRAMES[sequence.key] ?? sequence.frameCount
        const beforeBytes = framesRgbaBytes(loadedBefore, sequence.sourceSize)
        const afterBytes = pagesRgbaBytes([{ width, height }])
        return {
            texture: sequence.key,
            animation: sequence.animationKey,
            before: {
                textures: loadedBefore,
                perTexture: `${sequence.sourceSize.width}x${sequence.sourceSize.height}x4`,
                bytes: beforeBytes,
                mib: toMiB(beforeBytes),
            },
            after: {
                textures: 1,
                animationFrames: sequence.frameCount,
                uniqueFrames: json.meta.uniqueFrames,
                page: `${width}x${height}x4`,
                bytes: afterBytes,
                mib: toMiB(afterBytes),
            },
        }
    })
    const beforeBytes = rows.reduce((sum, row) => sum + row.before.bytes, 0)
    const afterBytes = pagesRgbaBytes(atlases.map(({ width, height }) => ({ width, height })))
    return {
        method: "width x height x 4 per loaded texture page (RGBA, empty space included, each texture counted once); excludes mipmaps and driver memory",
        budgetBytes: FIRE_TEXTURE_BUDGET_BYTES,
        budgetMiB: toMiB(FIRE_TEXTURE_BUDGET_BYTES),
        sequences: rows,
        total: { beforeBytes, beforeMiB: toMiB(beforeBytes), afterBytes, afterMiB: toMiB(afterBytes) },
    }
}

async function encodePng(atlas: BuiltAtlas) {
    return sharp(Buffer.from(atlas.rgba), { raw: { width: atlas.width, height: atlas.height, channels: 4 } })
        .png({ compressionLevel: 9, adaptiveFiltering: true })
        .toBuffer()
}

async function decodePng(file: string) {
    const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
    return { data: new Uint8Array(data.buffer, data.byteOffset, data.byteLength), width: info.width, height: info.height }
}

async function check(atlases: BuiltAtlas[]): Promise<string[]> {
    const problems: string[] = []
    for (const atlas of atlases) {
        const jsonFile = join(PUBLIC_ASSETS, atlas.sequence.atlasPath)
        const pngFile = join(PUBLIC_ASSETS, atlas.sequence.texturePath)
        if (!existsSync(jsonFile) || !existsSync(pngFile)) {
            problems.push(`${atlas.sequence.key}: committed atlas files are missing`)
            continue
        }
        if (readFileSync(jsonFile, "utf8") !== `${JSON.stringify(atlas.json, null, 2)}\n`) problems.push(`${atlas.sequence.key}: JSON differs`)
        const committed = await decodePng(pngFile)
        if (committed.width !== atlas.width || committed.height !== atlas.height || Buffer.compare(Buffer.from(committed.data), Buffer.from(atlas.rgba)) !== 0) {
            problems.push(`${atlas.sequence.key}: PNG pixels differ`)
        }
    }
    return problems
}

async function main() {
    const checkOnly = process.argv.includes("--check")
    const atlases: BuiltAtlas[] = []
    for (const sequence of FIRE_SEQUENCE_LIST) atlases.push(await buildAtlas(sequence))

    const report = inventory(atlases)
    for (const row of report.sequences) {
        console.log(
            `${row.texture.padEnd(12)} before ${String(row.before.textures).padStart(2)} x ${row.before.perTexture.padEnd(14)} ${String(row.before.mib).padStart(7)} MiB` +
                `  ->  after ${row.after.page.padEnd(14)} ${String(row.after.mib).padStart(6)} MiB (${row.after.animationFrames} frames, ${row.after.uniqueFrames} unique)`
        )
    }
    console.log(`total        before ${report.total.beforeMiB} MiB  ->  after ${report.total.afterMiB} MiB (budget < ${report.budgetMiB} MiB)`)

    if (!withinFireBudget(report.total.afterBytes)) {
        throw new Error(`Fire atlases use ${report.total.afterMiB} MiB, budget is below ${report.budgetMiB} MiB`)
    }

    if (checkOnly) {
        const problems = await check(atlases)
        if (problems.length) throw new Error(`Committed fire atlases are out of date (run pnpm atlas:fire):\n- ${problems.join("\n- ")}`)
        console.log("committed fire atlases match the generator")
        return
    }

    // Images first; the JSON that makes each atlas loadable is written last.
    for (const atlas of atlases) {
        const pngFile = join(PUBLIC_ASSETS, atlas.sequence.texturePath)
        mkdirSync(dirname(pngFile), { recursive: true })
        writeFileSync(pngFile, await encodePng(atlas))
    }
    for (const atlas of atlases) {
        writeFileSync(join(PUBLIC_ASSETS, atlas.sequence.atlasPath), `${JSON.stringify(atlas.json, null, 2)}\n`)
    }
    mkdirSync(dirname(INVENTORY_PATH), { recursive: true })
    writeFileSync(INVENTORY_PATH, `${JSON.stringify(report, null, 2)}\n`)
    console.log(`wrote ${atlases.length} atlases and ${INVENTORY_PATH.replace(`${ROOT}/`, "")}`)
}

main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error)
    process.exit(1)
})

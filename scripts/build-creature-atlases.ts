/**
 * Offline exporter of rigged creatures (GRI-35) to a PNG + JSON atlas.
 *
 *   pnpm atlas:creatures                      regenerate every creature atlas and the inventory
 *   pnpm atlas:creatures --only dranho        one creature
 *   pnpm atlas:creatures --check              regenerate in memory and compare with the committed files
 *   pnpm atlas:creatures --sheet <dir>        also write contact sheets (1x and 4x) for inspection
 *
 * For every clip, direction and distinct pose: solves the skeleton, composes the frame SVG from
 * the skin parts, rasterizes it with supersampling, adds the 1 px contour, trims, merges identical
 * frames and packs one page. The game only plays the pre-rendered frames. Node 24+ runs this directly.
 */
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import sharp from "sharp"
import { SVG_SPRITESHEET_ANIMATIONS, SVG_SPRITESHEET_FRAME_SIZE, SVG_SPRITESHEET_TOTAL_FRAMES_PER_ROW } from "../src/game/creature/visual/SvgSpritesheetLayout.ts"
import { packAtlas, packingProblems, type PackItem } from "./fire-atlas/pack.ts"
import { blitRgba, cropRgba, frameDedupeKey, trimRect, type Rect } from "./fire-atlas/trim.ts"
import { buildCreatureAtlasJson, type AtlasClip, type CreatureAtlasJson, type PlacedFrame } from "./creature-rig/atlasJson.ts"
import { atlasFrameName, clipProblems, expandClip, RIG_DIRECTIONS } from "./creature-rig/clips.ts"
import { composeFrameSvg, declaredIds, extractSvgContent } from "./creature-rig/compose.ts"
import { CREATURE_RIGS, RIG_SUPERSAMPLE, type CreatureRigEntry } from "./creature-rig/creatures.ts"
import { applyOutline, borderContact, flipHorizontal, outlineMask, parseHexColor } from "./creature-rig/outline.ts"
import { SVG_TIMING_REFERENCE } from "./creature-rig/reference.ts"
import { rootContact, viewForDirection } from "./creature-rig/skeleton.ts"
import type { RigDirection, RigView } from "./creature-rig/types.ts"

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..")
const PUBLIC_ASSETS = join(ROOT, "public/assets")
const INVENTORY_PATH = join(ROOT, "docs/evidence/gri-35/inventory.json")
const PADDING = 2
const MAX_PAGE_SIZE = 2048

interface RenderedFrame {
    name: string
    pixels: Uint8Array
}

interface BuiltCreatureAtlas {
    entry: CreatureRigEntry
    json: CreatureAtlasJson
    rgba: Uint8Array
    width: number
    height: number
    rendered: RenderedFrame[]
}

function loadDefs(entry: CreatureRigEntry): string {
    const contents = entry.skin.sources.map((source) => {
        const file = join(ROOT, entry.skinDir, source)
        if (!existsSync(file)) throw new Error(`Missing part source ${file}`)
        return extractSvgContent(readFileSync(file, "utf8"))
    })
    const defs = contents.join("\n")
    const ids = declaredIds(defs)
    const missing = entry.skin.parts.filter((part) => !ids.has(part.id)).map((part) => part.id)
    if (missing.length) throw new Error(`${entry.name}: parts without art: ${missing.join(", ")}`)
    return defs
}

async function rasterize(svg: string, frameSize: number): Promise<Uint8Array> {
    const { data, info } = await sharp(Buffer.from(svg))
        .ensureAlpha()
        .resize(frameSize, frameSize, { fit: "fill", kernel: "lanczos3" })
        .raw()
        .toBuffer({ resolveWithObject: true })
    if (info.channels !== 4 || info.width !== frameSize || info.height !== frameSize) {
        throw new Error(`Unexpected raster output ${info.width}x${info.height}x${info.channels}`)
    }
    return new Uint8Array(data.buffer, data.byteOffset, data.byteLength)
}

/** One view of one pose, outlined, at the final frame size. */
async function renderPose(entry: CreatureRigEntry, defs: string, poseName: string, view: RigView): Promise<Uint8Array> {
    const { rig, skin } = entry
    const pose = entry.poses[poseName]
    const renderSize = rig.frameSize * RIG_SUPERSAMPLE
    const full = await rasterize(composeFrameSvg(rig, skin, defs, pose, view, { renderSize, layers: "all" }), rig.frameSize)
    const body = await rasterize(composeFrameSvg(rig, skin, defs, pose, view, { renderSize, layers: "body" }), rig.frameSize)
    applyOutline(full, outlineMask(body, rig.frameSize, rig.frameSize, skin.outline.alphaThreshold), parseHexColor(skin.outline.color))
    return full
}

async function buildCreatureAtlas(entry: CreatureRigEntry): Promise<BuiltCreatureAtlas> {
    const { rig, skin } = entry
    if (rig.frameSize !== SVG_SPRITESHEET_FRAME_SIZE) throw new Error(`${entry.name}: frames must be ${SVG_SPRITESHEET_FRAME_SIZE}px like the creature body`)

    const problems = clipProblems(skin.clips, entry.poses, SVG_TIMING_REFERENCE)
    if (problems.length) throw new Error(`${entry.name}: invalid clips:\n- ${problems.join("\n- ")}`)

    const defs = loadDefs(entry)
    const rendered: RenderedFrame[] = []
    const atlasClips: AtlasClip[] = []
    const cache = new Map<string, Uint8Array>()

    for (const clip of skin.clips) {
        const expanded = expandClip(clip)
        for (const direction of RIG_DIRECTIONS) {
            const { view, mirrored } = viewForDirection(direction)
            atlasClips.push({ direction, mirroredFrom: mirrored ? "left" : undefined, clip: expanded })

            for (const [poseIndex, poseName] of expanded.poses.entries()) {
                const contact = rootContact(rig, entry.poses[poseName], direction)
                if (Math.abs(contact.x - entry.feet.x) > 1e-6 || Math.abs(contact.y - entry.feet.y) > 1e-6) {
                    throw new Error(`${entry.name}: ${poseName} (${direction}) moves the ground contact to ${contact.x},${contact.y}`)
                }

                const key = `${poseName}|${view}`
                let pixels = cache.get(key)
                if (!pixels) {
                    pixels = await renderPose(entry, defs, poseName, view)
                    cache.set(key, pixels)
                }
                if (mirrored) pixels = flipHorizontal(pixels, rig.frameSize, rig.frameSize)

                const name = atlasFrameName(clip.action, direction as RigDirection, poseIndex)
                if (borderContact(pixels, rig.frameSize, rig.frameSize)) throw new Error(`${entry.name}: ${name} touches the frame border (it would be cut)`)
                rendered.push({ name, pixels })
            }
        }
    }

    const frames: { name: string; trim: Rect; hash: string }[] = []
    const unique = new Map<string, { item: PackItem; pixels: Uint8Array }>()
    for (const frame of rendered) {
        const trim = trimRect(frame.pixels, rig.frameSize, rig.frameSize)
        const cropped = cropRgba(frame.pixels, rig.frameSize, trim)
        const hash = frameDedupeKey(trim, cropped)
        if (!unique.has(hash)) unique.set(hash, { item: { id: hash, width: trim.width, height: trim.height }, pixels: cropped })
        frames.push({ name: frame.name, trim, hash })
    }

    const page = packAtlas(
        [...unique.values()].map(({ item }) => item),
        { padding: PADDING, maxSize: MAX_PAGE_SIZE }
    )
    const packing = packingProblems(page, PADDING)
    if (packing.length) throw new Error(`${entry.name}: invalid packing: ${packing.join("; ")}`)

    const rgba = new Uint8Array(page.width * page.height * 4)
    const positions = new Map(page.placements.map((placement) => [placement.id, placement]))
    for (const [hash, { pixels }] of unique) blitRgba(rgba, page.width, pixels, positions.get(hash)!)

    const placed: PlacedFrame[] = frames.map((frame) => {
        const placement = positions.get(frame.hash)!
        return { name: frame.name, trim: frame.trim, at: { x: placement.x, y: placement.y } }
    })

    const json = buildCreatureAtlasJson({
        app: "grimfight scripts/build-creature-atlases.ts",
        image: entry.texturePath.split("/").pop()!,
        pageSize: { width: page.width, height: page.height },
        frameSize: rig.frameSize,
        origin: entry.origin,
        feet: entry.feet,
        supersample: RIG_SUPERSAMPLE,
        source: entry.skinDir,
        uniqueFrames: unique.size,
        initialFrame: entry.initialFrame,
        frames: placed,
        clips: atlasClips,
    })

    return { entry, json, rgba, width: page.width, height: page.height, rendered }
}

function rgbaBytes(width: number, height: number): number {
    return width * height * 4
}

const toKiB = (bytes: number) => Math.round((bytes / 1024) * 10) / 10

function inventory(atlases: BuiltCreatureAtlas[], pngSizes: Map<string, number>) {
    const legacyRows = SVG_SPRITESHEET_ANIMATIONS.length * 4
    const legacyPage = { width: SVG_SPRITESHEET_TOTAL_FRAMES_PER_ROW * SVG_SPRITESHEET_FRAME_SIZE, height: legacyRows * SVG_SPRITESHEET_FRAME_SIZE }

    const creatures = atlases.map(({ entry, json, width, height }) => {
        const svgFile = join(PUBLIC_ASSETS, entry.legacySvgPath)
        const svgBytes = existsSync(svgFile) ? statSync(svgFile).size : null
        const playedFrames = Object.values(json.animations).reduce((sum, frames) => sum + frames.length, 0)
        const before = rgbaBytes(legacyPage.width, legacyPage.height)
        const after = rgbaBytes(width, height)
        return {
            creature: entry.name,
            before: {
                visual: entry.legacySvgPath,
                page: `${legacyPage.width}x${legacyPage.height}x4`,
                rgbaBytes: before,
                rgbaKiB: toKiB(before),
                fileBytes: svgBytes,
                frames: SVG_SPRITESHEET_ANIMATIONS.reduce((sum, animation) => sum + animation.usedFramesPerRow, 0) * 4,
            },
            after: {
                visual: entry.texturePath,
                page: `${width}x${height}x4`,
                rgbaBytes: after,
                rgbaKiB: toKiB(after),
                fileBytes: (pngSizes.get(entry.name) ?? 0) + Buffer.byteLength(`${JSON.stringify(json, null, 2)}\n`),
                pngBytes: pngSizes.get(entry.name) ?? 0,
                playedFrames,
                namedFrames: Object.keys(json.frames).length,
                uniqueFrames: json.meta.uniqueFrames,
            },
            rgbaRatio: Math.round((after / before) * 1000) / 1000,
        }
    })

    return {
        method: "width x height x 4 per loaded texture page (RGBA, empty space included); the SVG spritesheet is rasterized by Phaser at its full 576x1280 size. fileBytes = bytes downloaded (SVG, or PNG + JSON).",
        creatures,
    }
}

async function encodePng(atlas: { rgba: Uint8Array; width: number; height: number }) {
    return sharp(Buffer.from(atlas.rgba), { raw: { width: atlas.width, height: atlas.height, channels: 4 } })
        .png({ compressionLevel: 9, adaptiveFiltering: true })
        .toBuffer()
}

async function decodePng(file: string) {
    const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
    return { data: new Uint8Array(data.buffer, data.byteOffset, data.byteLength), width: info.width, height: info.height }
}

async function check(atlases: BuiltCreatureAtlas[]): Promise<string[]> {
    const problems: string[] = []
    for (const atlas of atlases) {
        const jsonFile = join(PUBLIC_ASSETS, atlas.entry.atlasPath)
        const pngFile = join(PUBLIC_ASSETS, atlas.entry.texturePath)
        if (!existsSync(jsonFile) || !existsSync(pngFile)) {
            problems.push(`${atlas.entry.name}: committed atlas files are missing`)
            continue
        }
        if (readFileSync(jsonFile, "utf8") !== `${JSON.stringify(atlas.json, null, 2)}\n`) problems.push(`${atlas.entry.name}: JSON differs`)
        const committed = await decodePng(pngFile)
        if (committed.width !== atlas.width || committed.height !== atlas.height || Buffer.compare(Buffer.from(committed.data), Buffer.from(atlas.rgba)) !== 0) {
            problems.push(`${atlas.entry.name}: PNG pixels differ`)
        }
    }
    return problems
}

/** Contact sheets: one row per animation and direction, one column per distinct pose. */
async function writeSheets(atlases: BuiltCreatureAtlas[], directory: string) {
    mkdirSync(directory, { recursive: true })
    for (const atlas of atlases) {
        const size = atlas.entry.rig.frameSize
        const rows = new Map<string, RenderedFrame[]>()
        for (const frame of atlas.rendered) {
            const row = frame.name.replace(/_\d+$/, "")
            rows.set(row, [...(rows.get(row) ?? []), frame])
        }
        const columns = Math.max(...[...rows.values()].map((row) => row.length))
        const width = columns * size
        const height = rows.size * size
        const sheet = new Uint8Array(width * height * 4)
        // Checker background shows the transparent area.
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const shade = (Math.floor(x / 8) + Math.floor(y / 8)) % 2 ? 46 : 34
                sheet.set([shade, shade, shade + 10, 255], (y * width + x) * 4)
            }
        }
        ;[...rows.values()].forEach((row, rowIndex) => {
            row.forEach((frame, column) => {
                for (let y = 0; y < size; y++) {
                    for (let x = 0; x < size; x++) {
                        const from = (y * size + x) * 4
                        const alpha = frame.pixels[from + 3] / 255
                        const to = ((rowIndex * size + y) * width + column * size + x) * 4
                        for (let channel = 0; channel < 3; channel++) {
                            sheet[to + channel] = Math.round(frame.pixels[from + channel] * alpha + sheet[to + channel] * (1 - alpha))
                        }
                    }
                }
            })
        })
        const raw = { raw: { width, height, channels: 4 as const } }
        await sharp(Buffer.from(sheet), raw).png().toFile(join(directory, `${atlas.entry.name}-sheet-1x.png`))
        await sharp(Buffer.from(sheet), raw).resize(width * 4, height * 4, { kernel: "nearest" }).png().toFile(join(directory, `${atlas.entry.name}-sheet-4x.png`))
        console.log(`wrote contact sheets for ${atlas.entry.name} in ${directory}`)
    }
}

function argumentValue(flag: string): string | undefined {
    const index = process.argv.indexOf(flag)
    return index >= 0 ? process.argv[index + 1] : undefined
}

async function main() {
    const checkOnly = process.argv.includes("--check")
    const only = argumentValue("--only")
    const sheetDirectory = argumentValue("--sheet")
    const entries = CREATURE_RIGS.filter((entry) => !only || entry.name === only)
    if (entries.length === 0) throw new Error(`No rigged creature named "${only}"`)

    const atlases: BuiltCreatureAtlas[] = []
    for (const entry of entries) atlases.push(await buildCreatureAtlas(entry))

    const pngs = new Map<string, Buffer>()
    for (const atlas of atlases) pngs.set(atlas.entry.name, await encodePng(atlas))
    const report = inventory(atlases, new Map([...pngs].map(([name, png]) => [name, png.length])))
    for (const row of report.creatures) {
        console.log(
            `${row.creature.padEnd(10)} SVG ${row.before.page} (${row.before.rgbaKiB} KiB RGBA)  ->  atlas ${row.after.page} (${row.after.rgbaKiB} KiB RGBA, ${row.after.uniqueFrames} unique of ${row.after.playedFrames} played frames)`
        )
    }

    if (sheetDirectory) await writeSheets(atlases, resolve(sheetDirectory))

    if (checkOnly) {
        const problems = await check(atlases)
        if (problems.length) throw new Error(`Committed creature atlases are out of date (run pnpm atlas:creatures):\n- ${problems.join("\n- ")}`)
        console.log("committed creature atlases match the generator")
        return
    }

    // Images first; the JSON that makes each atlas loadable is written last.
    for (const atlas of atlases) {
        const pngFile = join(PUBLIC_ASSETS, atlas.entry.texturePath)
        mkdirSync(dirname(pngFile), { recursive: true })
        writeFileSync(pngFile, pngs.get(atlas.entry.name)!)
    }
    for (const atlas of atlases) {
        writeFileSync(join(PUBLIC_ASSETS, atlas.entry.atlasPath), `${JSON.stringify(atlas.json, null, 2)}\n`)
    }
    if (!only) {
        mkdirSync(dirname(INVENTORY_PATH), { recursive: true })
        writeFileSync(INVENTORY_PATH, `${JSON.stringify(report, null, 2)}\n`)
        console.log(`wrote ${atlases.length} creature atlas(es) and ${INVENTORY_PATH.replace(`${ROOT}/`, "")}`)
    }
}

main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error)
    process.exit(1)
})

/**
 * Offline exporter of rigged creatures (GRI-35) to a PNG + JSON atlas.
 *
 *   pnpm atlas:creatures                      regenerate every creature atlas and the inventory
 *   pnpm atlas:creatures --only dranho        one creature
 *   pnpm atlas:creatures --check              regenerate in memory and compare with the committed files
 *   pnpm atlas:creatures --sheet <dir>        also write contact sheets (1x and 4x) and portrait sheets for inspection
 *
 * Characters also get their portrait from the same rig (GRI-87, `portraits/<name>-rig.webp`).
 *
 * For every clip, direction and distinct pose: solves the skeleton, composes the frame SVG from
 * the skin parts, rasterizes it with supersampling, adds the 1 px contour, trims, merges identical
 * frames and packs one page. The game only plays the pre-rendered frames. Node 24+ runs this directly.
 */
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import sharp from "sharp"
import { SVG_SPRITESHEET_FRAME_SIZE } from "../src/game/creature/visual/SvgSpritesheetLayout.ts"
import { packAtlas, packingProblems, type PackItem } from "./fire-atlas/pack.ts"
import { blitRgba, cropRgba, frameDedupeKey, trimRect, type Rect } from "./fire-atlas/trim.ts"
import { createPartBoundsCache, renderRigFrame, type RenderedRigFrame } from "./creature-rig/render.ts"
import { buildCreatureAtlasJson, type AtlasClip, type CreatureAtlasJson, type PlacedFrame } from "./creature-rig/atlasJson.ts"
import { atlasFrameName, clipProblems, expandClip, RIG_DIRECTIONS } from "./creature-rig/clips.ts"
import { declaredIds, extractSvgContent } from "./creature-rig/compose.ts"
import { CREATURE_RIGS, RIG_SUPERSAMPLE, type CreatureRigEntry } from "./creature-rig/creatures.ts"
import { borderContact, flipHorizontal, parseHexColor } from "./creature-rig/outline.ts"
import { colors } from "../src/style/colors.ts"
import { decodePortrait, decodeRgba, encodePortraitWebp, PORTRAIT_SIZE, renderRigPortrait, type RenderedPortrait } from "./creature-rig/portrait.ts"
import { legacyPage, PROCEDURAL_ATLAS_BUDGET_BYTES } from "./creature-rig/reference.ts"
import { inventoryLoadTime, readLoadTimes } from "./creature-rig/loadTimes.ts"
import { legacyAttackPlayedFrames } from "../src/game/creature/visual/LegacyAttackSheets.ts"
import { airborneProblems, groundProblems } from "./creature-rig/airborne.ts"
import { mirrorPoint, rootContact, viewForDirection } from "./creature-rig/skeleton.ts"
import type { RigDirection } from "./creature-rig/types.ts"

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..")
/** `CREATURE_ATLAS_PUBLIC_DIR` points the output (and the committed files compared by --check) elsewhere: the exporter tests use a temporary directory. */
const REDIRECTED = Boolean(process.env.CREATURE_ATLAS_PUBLIC_DIR)
const PUBLIC_ASSETS = REDIRECTED ? resolve(process.env.CREATURE_ATLAS_PUBLIC_DIR!) : join(ROOT, "public/assets")
const INVENTORY_PATH = join(ROOT, "docs/evidence/gri-36/inventory.json")
/** Load times measured in the browser by each migration's evidence; the inventory carries them on every regeneration. */
const LOAD_TIMES_PATH = join(ROOT, "docs/evidence/gri-36/load-times.json")
const PADDING = 2
const MAX_PAGE_SIZE = 2048

interface RenderedFrame {
    name: string
    /** Drawing area: the frame, plus `drawMargin` on every side for an overflowing action. */
    pixels: Uint8Array
    size: number
    drawMargin: number
}

interface BuiltCreatureAtlas {
    entry: CreatureRigEntry
    json: CreatureAtlasJson
    rgba: Uint8Array
    width: number
    height: number
    rendered: RenderedFrame[]
    portrait?: RenderedPortrait & { webp: Buffer }
}

function loadDefs(entry: CreatureRigEntry): string {
    const contents = entry.skin.sources.map((source) => {
        const file = join(ROOT, entry.skinDir, source)
        if (!existsSync(file)) throw new Error(`Missing part source ${file}`)
        return extractSvgContent(readFileSync(file, "utf8"))
    })
    const defs = contents.join("\n")
    const ids = declaredIds(defs)
    const missing = [...entry.skin.parts, ...(entry.skin.portrait?.parts ?? [])].filter((part) => !ids.has(part.id)).map((part) => part.id)
    if (missing.length) throw new Error(`${entry.name}: parts without art: ${missing.join(", ")}`)
    return defs
}

async function buildCreatureAtlas(entry: CreatureRigEntry): Promise<BuiltCreatureAtlas> {
    const { rig, skin } = entry
    if (rig.frameSize !== SVG_SPRITESHEET_FRAME_SIZE) throw new Error(`${entry.name}: frames must be ${SVG_SPRITESHEET_FRAME_SIZE}px like the creature body`)

    const problems = clipProblems(skin.clips, entry.poses, entry.timing)
    if (problems.length) throw new Error(`${entry.name}: invalid clips:\n- ${problems.join("\n- ")}`)

    const defs = loadDefs(entry)
    const rendered: RenderedFrame[] = []
    const flightIssues: string[] = []
    const atlasClips: AtlasClip[] = []
    const cache = new Map<string, RenderedRigFrame>()
    const boundsCache = createPartBoundsCache()

    for (const clip of skin.clips) {
        const expanded = expandClip(clip)
        const drawMargin = entry.drawMargins?.[clip.action] ?? 0
        if (drawMargin > rig.frameSize) throw new Error(`${entry.name}: ${clip.action} draw margin ${drawMargin} is larger than the ${rig.frameSize}px frame`)
        for (const direction of RIG_DIRECTIONS) {
            const { view, mirrored } = viewForDirection(direction)
            atlasClips.push({ direction, mirroredFrom: mirrored ? "left" : undefined, clip: expanded, drawMargin })

            for (const [poseIndex, poseName] of expanded.poses.entries()) {
                const contact = rootContact(rig, entry.poses[poseName], direction)
                if (Math.abs(contact.x - entry.feet.x) > 1e-6 || Math.abs(contact.y - entry.feet.y) > 1e-6) {
                    throw new Error(`${entry.name}: ${poseName} (${direction}) moves the ground contact to ${contact.x},${contact.y}`)
                }

                const key = `${poseName}|${view}|${drawMargin}`
                let render = cache.get(key)
                if (!render) {
                    render = await renderRigFrame(rig, skin, defs, entry.poses[poseName], view, RIG_SUPERSAMPLE, rig.frameSize, boundsCache, drawMargin)
                    cache.set(key, render)
                }
                const name = atlasFrameName(clip.action, direction as RigDirection, poseIndex)
                const area = drawMargin ? `${render.size}x${render.size} drawing area (${rig.frameSize}x${rig.frameSize} frame + ${drawMargin}px overflow)` : `${rig.frameSize}x${rig.frameSize} frame`
                if (render.cut) {
                    const parts = render.cutParts.length ? ` (${render.cutParts.join(", ")})` : ""
                    throw new Error(`${entry.name}: ${name} has art outside the ${area}${parts}: it would be cut or lost`)
                }
                // The drawing area is centered on the frame, so mirroring it mirrors the frame too.
                const pixels = mirrored ? flipHorizontal(render.pixels, render.size, render.size) : render.pixels

                if (borderContact(pixels, render.size, render.size)) throw new Error(`${entry.name}: ${name} touches the border of the ${area} (it would be cut)`)
                if (entry.locomotion) {
                    // Feet pivot in drawing-area pixels (the area is the frame plus the margin on every side).
                    const feet = mirrored ? mirrorPoint(entry.feet, rig.frameSize) : entry.feet
                    flightIssues.push(...airborneProblems(name, pixels, render.size, { x: feet.x + drawMargin, y: feet.y + drawMargin }, entry.locomotion))
                } else if (entry.legacy.layout === "procedural") {
                    const problems = groundProblems(name, pixels, render.size, entry.feet)
                    if (problems.length) throw new Error(`${entry.name}: ${problems.join("; ")}`)
                }
                rendered.push({ name, pixels, size: render.size, drawMargin })
            }
        }
    }

    // Nothing is written when a flying creature touches down in any frame.
    if (flightIssues.length) throw new Error(`${entry.name}: frames off the ground rule:\n- ${flightIssues.join("\n- ")}`)

    const frames: { name: string; trim: Rect; hash: string }[] = []
    const unique = new Map<string, { item: PackItem; pixels: Uint8Array }>()
    for (const frame of rendered) {
        const areaTrim = trimRect(frame.pixels, frame.size, frame.size)
        const cropped = cropRgba(frame.pixels, frame.size, areaTrim)
        // Source-frame coordinates: an overflowing frame starts at negative offsets.
        const trim = { ...areaTrim, x: areaTrim.x - frame.drawMargin, y: areaTrim.y - frame.drawMargin }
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
        creature: entry.name,
        formOf: entry.formOf,
        legacy: entry.legacy,
        initialFrame: entry.initialFrame,
        frames: placed,
        clips: atlasClips,
    })
    if (entry.legacyAttack && entry.legacy.attack?.path !== entry.legacyAttack.path) {
        throw new Error(`${entry.name}: the atlas legacy visual must name the legacy attack sheet (meta.legacy.attack)`)
    }

    let portrait: BuiltCreatureAtlas["portrait"]
    if (entry.portraitPath) {
        if (entry.kind !== "character") throw new Error(`${entry.name}: only characters have a portrait (monsters never use CharacterAvatar)`)
        const rendered = await renderRigPortrait(rig, skin, defs, entry.poses, RIG_SUPERSAMPLE)
        portrait = { ...rendered, webp: await encodePortraitWebp(rendered.pixels) }
    }

    return { entry, json, rgba, width: page.width, height: page.height, rendered, portrait }
}

function rgbaBytes(width: number, height: number): number {
    return width * height * 4
}

const toKiB = (bytes: number) => Math.round((bytes / 1024) * 10) / 10

async function measuredLegacyPage(entry: CreatureRigEntry, file?: string) {
    if (entry.legacy.layout === "procedural") return legacyPage("procedural")
    if (entry.legacy.layout === "svg") return legacyPage("svg", undefined, undefined, entry.legacyAttack)
    if (!file || !existsSync(file)) throw new Error(`${entry.name}: legacy sheet ${entry.legacy.path} is missing (it is kept for the reversal)`)
    const metadata = await sharp(file).metadata()
    return legacyPage("lpc", { width: metadata.width ?? 0, height: metadata.height ?? 0 }, entry.legacy.attacks, entry.legacyAttack)
}

/** The legacy class's own attack sheet: a second texture the legacy visual loads (kept for the reversal). */
async function measuredLegacyAttackSheet(entry: CreatureRigEntry) {
    const sheet = entry.legacyAttack
    if (!sheet) return undefined
    const file = join(PUBLIC_ASSETS, sheet.path)
    if (!existsSync(file)) throw new Error(`${entry.name}: legacy attack sheet ${sheet.path} is missing (it is kept for the reversal)`)
    const metadata = await sharp(file).metadata()
    const width = metadata.width ?? 0
    const height = metadata.height ?? 0
    const bytes = rgbaBytes(width, height)
    return {
        visual: sheet.path,
        page: `${width}x${height}x4`,
        rgbaBytes: bytes,
        rgbaKiB: toKiB(bytes),
        fileBytes: statSync(file).size,
        frames: legacyAttackPlayedFrames(sheet),
    }
}

async function inventory(atlases: BuiltCreatureAtlas[], pngSizes: Map<string, number>) {
    const loadTimes = readLoadTimes(LOAD_TIMES_PATH)
    const creatures = []
    for (const { entry, json, width, height } of atlases) {
        const legacyFile = entry.legacy.path && join(PUBLIC_ASSETS, entry.legacy.path)
        const legacyBytes = !legacyFile ? 0 : existsSync(legacyFile) ? statSync(legacyFile).size : null
        const page = await measuredLegacyPage(entry, legacyFile)
        const attackSheet = await measuredLegacyAttackSheet(entry)
        const playedFrames = Object.values(json.animations).reduce((sum, frames) => sum + frames.length, 0)
        // Every texture the legacy visual loads: its page plus the class's own attack sheet.
        const before = rgbaBytes(page.width, page.height) * (page.textures ?? 1) + (attackSheet?.rgbaBytes ?? 0)
        const after = rgbaBytes(width, height)
        const fileBytes = (pngSizes.get(entry.name) ?? 0) + Buffer.byteLength(`${JSON.stringify(json, null, 2)}\n`)
        if (entry.legacy.layout === "procedural" && fileBytes > PROCEDURAL_ATLAS_BUDGET_BYTES) {
            throw new Error(`${entry.texturePath} + ${entry.atlasPath}: ${fileBytes} bytes exceeds ${PROCEDURAL_ATLAS_BUDGET_BYTES}`)
        }
        creatures.push({
            creature: entry.name,
            kind: entry.kind,
            before: {
                visual: entry.legacy.path ?? "procedural",
                ...(page.textures ? { textures: page.textures } : {}),
                layout: entry.legacy.layout,
                page: `${page.width}x${page.height}x4`,
                rgbaBytes: before,
                rgbaKiB: toKiB(before),
                fileBytes: legacyBytes === null ? null : legacyBytes + (attackSheet?.fileBytes ?? 0),
                frames: page.playedFrames + (attackSheet?.frames ?? 0),
                ...(attackSheet ? { attackSheet } : {}),
            },
            after: {
                visual: entry.texturePath,
                page: `${width}x${height}x4`,
                rgbaBytes: after,
                rgbaKiB: toKiB(after),
                fileBytes,
                pngBytes: pngSizes.get(entry.name) ?? 0,
                playedFrames,
                namedFrames: Object.keys(json.frames).length,
                uniqueFrames: json.meta.uniqueFrames,
            },
            rgbaRatio: Math.round((after / before) * 1000) / 1000,
            ...inventoryLoadTime(loadTimes, entry.name),
        })
    }

    return {
        method: "width x height x 4 per loaded texture page (RGBA, empty space included); an SVG spritesheet is rasterized by Phaser at its full 576x1280 size and an LPC PNG is loaded whole. A legacy class attack sheet (before.attackSheet) is a second legacy texture, summed into before.rgbaBytes, fileBytes and frames. fileBytes = bytes downloaded (SVG or PNG, or atlas PNG + JSON). loadTime (when measured) = median browser load of the legacy visual and of the atlas through the game's own definition, copied from load-times.json.",
        creatures,
    }
}

async function encodePng(atlas: { rgba: Uint8Array; width: number; height: number }) {
    return sharp(Buffer.from(atlas.rgba), { raw: { width: atlas.width, height: atlas.height, channels: 4 } })
        .png({ compressionLevel: 9, adaptiveFiltering: true })
        .toBuffer()
}

const decodePng = (file: string) => decodeRgba(file)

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
        problems.push(...(await checkPortrait(atlas)))
    }
    return problems
}

/** The committed rig portrait has the same pixels the generator renders (pixels, not WebP bytes). */
async function checkPortrait(atlas: BuiltCreatureAtlas): Promise<string[]> {
    const { entry, portrait } = atlas
    if (!entry.portraitPath || !portrait) return []
    const file = join(PUBLIC_ASSETS, entry.portraitPath)
    if (!existsSync(file)) return [`${entry.name}: portrait ${entry.portraitPath} is missing`]
    const committed = await decodePortrait(file)
    const same = committed.width === PORTRAIT_SIZE && committed.height === PORTRAIT_SIZE && Buffer.compare(Buffer.from(committed.data), Buffer.from(portrait.pixels)) === 0
    return same ? [] : [`${entry.name}: portrait pixels differ`]
}

/** RGBA image over a checkerboard (opaque), to inspect transparent art. */
function overChecker(pixels: Uint8Array, width: number, height: number, cell = 8): Uint8Array {
    const out = new Uint8Array(width * height * 4)
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const shade = (Math.floor(x / cell) + Math.floor(y / cell)) % 2 ? 46 : 34
            const at = (y * width + x) * 4
            const alpha = pixels[at + 3] / 255
            out[at] = Math.round(pixels[at] * alpha + shade * (1 - alpha))
            out[at + 1] = Math.round(pixels[at + 1] * alpha + shade * (1 - alpha))
            out[at + 2] = Math.round(pixels[at + 2] * alpha + (shade + 10) * (1 - alpha))
            out[at + 3] = 255
        }
    }
    return out
}

/** Background `CharacterAvatar` paints behind the portrait (MUI `primary.main` of the game theme). */
const AVATAR_BACKGROUND = parseHexColor(colors.primary)
/** Sizes `CharacterAvatar` is shown at (shop, bench, tavern, Recount, record history). */
const AVATAR_SIZES = [64, 48, 35, 30, 20] as const
const ROUND_AVATAR_SIZE = 48
const SIZES_GAP = 8

/** A portrait as the avatar shows it: reduced with lanczos over the avatar background, optionally round. */
async function avatarTile(portrait: Buffer, size: number, round: boolean): Promise<Buffer> {
    const reduced = await sharp(portrait).resize(size, size, { kernel: "lanczos3" }).png().toBuffer()
    const background = { ...AVATAR_BACKGROUND, alpha: 1 }
    let tile = sharp({ create: { width: size, height: size, channels: 4, background } }).composite([{ input: reduced }])
    if (round) {
        const circle = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}" fill="#fff"/></svg>`)
        tile = sharp(await tile.png().toBuffer()).composite([{ input: circle, blend: "dest-in" }])
    }
    return tile.png().toBuffer()
}

/**
 * Portrait sheets: `<name>-portrait-4x.png` (the rig portrait, nearest, over a checkerboard) and
 * `<name>-portrait-sizes.png` (legacy portrait on the first row, rig portrait on the second, at every
 * avatar size and in the round avatar of the record history).
 */
async function writePortraitSheets(atlas: BuiltCreatureAtlas, directory: string) {
    const { entry, portrait } = atlas
    if (!portrait) return
    const raw = { raw: { width: PORTRAIT_SIZE, height: PORTRAIT_SIZE, channels: 4 as const } }
    await sharp(Buffer.from(overChecker(portrait.pixels, PORTRAIT_SIZE, PORTRAIT_SIZE)), raw)
        .resize(PORTRAIT_SIZE * 4, PORTRAIT_SIZE * 4, { kernel: "nearest" })
        .png()
        .toFile(join(directory, `${entry.name}-portrait-4x.png`))

    const legacyFile = join(PUBLIC_ASSETS, `portraits/${entry.name}.webp`)
    const rows = [existsSync(legacyFile) ? readFileSync(legacyFile) : undefined, portrait.webp]
    const tiles = [...AVATAR_SIZES.map((size) => ({ size, round: false })), { size: ROUND_AVATAR_SIZE, round: true }]
    const width = tiles.reduce((sum, tile) => sum + tile.size + SIZES_GAP, SIZES_GAP)
    const rowHeight = PORTRAIT_SIZE + SIZES_GAP
    const composites: sharp.OverlayOptions[] = []
    for (const [row, source] of rows.entries()) {
        if (!source) continue
        let left = SIZES_GAP
        for (const tile of tiles) {
            const top = SIZES_GAP + row * rowHeight + Math.round((PORTRAIT_SIZE - tile.size) / 2)
            composites.push({ input: await avatarTile(source, tile.size, tile.round), left, top })
            left += tile.size + SIZES_GAP
        }
    }
    await sharp({ create: { width, height: SIZES_GAP + rows.length * rowHeight, channels: 4, background: { r: 30, g: 30, b: 36, alpha: 1 } } })
        .composite(composites)
        .png()
        .toFile(join(directory, `${entry.name}-portrait-sizes.png`))
    console.log(`wrote portrait sheets for ${entry.name} in ${directory}`)
}

/** Contact sheets: one row per animation and direction, one column per distinct pose. */
async function writeSheets(atlases: BuiltCreatureAtlas[], directory: string) {
    mkdirSync(directory, { recursive: true })
    for (const atlas of atlases) {
        // One cell per frame, large enough for the widest drawing area; frames are centered in it.
        const size = Math.max(atlas.entry.rig.frameSize, ...atlas.rendered.map((frame) => frame.size))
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
                const inset = (size - frame.size) / 2
                for (let y = 0; y < frame.size; y++) {
                    for (let x = 0; x < frame.size; x++) {
                        const from = (y * frame.size + x) * 4
                        const alpha = frame.pixels[from + 3] / 255
                        const to = ((rowIndex * size + inset + y) * width + column * size + inset + x) * 4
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
        await writePortraitSheets(atlas, directory)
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
    const report = await inventory(atlases, new Map([...pngs].map(([name, png]) => [name, png.length])))
    for (const row of report.creatures) {
        console.log(
            `${row.creature.padEnd(10)} ${row.before.layout.toUpperCase()} ${row.before.page} (${row.before.rgbaKiB} KiB RGBA)  ->  atlas ${row.after.page} (${row.after.rgbaKiB} KiB RGBA, ${row.after.uniqueFrames} unique of ${row.after.playedFrames} played frames)`
        )
    }

    for (const { entry, portrait } of atlases) {
        if (portrait) console.log(`${entry.name.padEnd(10)} portrait ${entry.portraitPath}: ${portrait.pose} (front), crop ${portrait.crop.size}px at ${portrait.crop.x},${portrait.crop.y}`)
    }

    if (sheetDirectory) await writeSheets(atlases, resolve(sheetDirectory))

    if (checkOnly) {
        const problems = await check(atlases)
        if (problems.length) throw new Error(`Committed creature atlases or portraits are out of date (run pnpm atlas:creatures):\n- ${problems.join("\n- ")}`)
        console.log("committed creature atlases and portraits match the generator")
        return
    }

    // Images first; the JSON that makes each atlas loadable is written last.
    for (const atlas of atlases) {
        const pngFile = join(PUBLIC_ASSETS, atlas.entry.texturePath)
        mkdirSync(dirname(pngFile), { recursive: true })
        writeFileSync(pngFile, pngs.get(atlas.entry.name)!)
        if (atlas.entry.portraitPath && atlas.portrait) {
            const portraitFile = join(PUBLIC_ASSETS, atlas.entry.portraitPath)
            mkdirSync(dirname(portraitFile), { recursive: true })
            writeFileSync(portraitFile, atlas.portrait.webp)
        }
    }
    for (const atlas of atlases) {
        writeFileSync(join(PUBLIC_ASSETS, atlas.entry.atlasPath), `${JSON.stringify(atlas.json, null, 2)}\n`)
    }
    // The committed inventory measures the committed assets; a redirected export never writes it.
    if (REDIRECTED) {
        console.log(`wrote ${atlases.length} creature atlas(es) in ${PUBLIC_ASSETS} (inventory skipped: CREATURE_ATLAS_PUBLIC_DIR is set)`)
    } else if (!only) {
        mkdirSync(dirname(INVENTORY_PATH), { recursive: true })
        writeFileSync(INVENTORY_PATH, `${JSON.stringify(report, null, 2)}\n`)
        console.log(`wrote ${atlases.length} creature atlas(es) and ${INVENTORY_PATH.replace(`${ROOT}/`, "")}`)
    }
}

main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error)
    process.exit(1)
})

/**
 * Character portrait exported from the rig (GRI-87): the first idle pose in the front view, cropped
 * to head, shoulders and chest, rendered with supersampling and the 1 px contour of the atlas.
 * See docs/creature-rig.md, "Portraits". Pure apart from sharp (buffers in, buffers out).
 */
import sharp from "sharp"
import { composeFrameSvg } from "./compose.ts"
import { applyOutline, outlineMask, parseHexColor } from "./outline.ts"
import { rasterize } from "./render.ts"
import { apply, solveSkeleton } from "./skeleton.ts"
import type { PartDef, Point, PortraitCrop, Pose, PoseLibrary, RigDef, RigView, SkinDef } from "./types.ts"

/** Side of the exported portrait (public/assets/portraits/*.webp). */
export const PORTRAIT_SIZE = 64
export const PORTRAIT_VIEW: RigView = "front"
/** Bone the crop is centered on and the only bone portrait-only parts may follow. */
export const PORTRAIT_HEAD_BONE = "head"
export const PORTRAIT_PELVIS_BONE = "pelvis"
/** Fraction of the distance from the top of the silhouette to the pelvis joint the crop covers. */
export const PORTRAIT_PELVIS_REACH = 0.95

export interface RenderedPortrait {
    /** PORTRAIT_SIZE x PORTRAIT_SIZE RGBA, RGB zeroed wherever alpha is 0 (compared that way after decoding). */
    pixels: Uint8Array
    crop: PortraitCrop
    pose: string
}

/** Pose of the portrait: the skin's own, or the first pose of the idle clip. */
export function portraitPoseName(skin: SkinDef, poses: PoseLibrary): string {
    const name = skin.portrait?.pose ?? skin.clips.find((clip) => clip.action === "idle")?.frames[0]?.pose
    if (!name) throw new Error(`${skin.name}: no portrait pose (no idle clip and no portrait.pose)`)
    if (!poses[name]) throw new Error(`${skin.name}: portrait pose "${name}" is not in the pose library`)
    return name
}

/** Problems of the portrait-only parts: front view, head bone, body or fx layer, unique ids. */
export function portraitPartProblems(skin: SkinDef): string[] {
    const problems: string[] = []
    const skinIds = new Set(skin.parts.map((part) => part.id))
    const seen = new Set<string>()
    for (const part of skin.portrait?.parts ?? []) {
        if (part.view !== PORTRAIT_VIEW) problems.push(`portrait part "${part.id}" must belong to the ${PORTRAIT_VIEW} view`)
        if (part.bone !== PORTRAIT_HEAD_BONE) problems.push(`portrait part "${part.id}" must follow the ${PORTRAIT_HEAD_BONE} bone, not ${part.bone}`)
        if (part.layer === "shadow") problems.push(`portrait part "${part.id}" must be a body or fx part`)
        if (skinIds.has(part.id) || seen.has(part.id)) problems.push(`portrait part "${part.id}" is declared twice`)
        seen.add(part.id)
    }
    return problems
}

/** Where a bone's joint lands for a pose (frame pixels). */
export function posedJoint(rig: RigDef, pose: Pose, view: RigView, bone: string): Point {
    const world = solveSkeleton(rig, pose, view).get(bone)
    if (!world) throw new Error(`Rig "${rig.name}" has no "${bone}" bone, needed by the portrait`)
    return apply(world, { x: 0, y: 0 })
}

/** First row of a raster with a silhouette pixel (alpha >= threshold), or undefined when empty. */
export function silhouetteTop(body: Uint8Array, width: number, height: number, threshold: number): number | undefined {
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            if (body[(y * width + x) * 4 + 3] >= threshold) return y
        }
    }
    return undefined
}

/**
 * Default crop: a square starting 1 px above the top of the silhouette, reaching down to
 * PORTRAIT_PELVIS_REACH of the distance to the pelvis joint, centered on the head joint. Whole pixels.
 */
export function defaultPortraitCrop(top: number, head: Point, pelvis: Point): PortraitCrop {
    const y = top - 1
    const size = Math.round(PORTRAIT_PELVIS_REACH * (pelvis.y - y))
    if (!(size > 0)) throw new Error(`The pelvis joint (y ${pelvis.y}) is not below the top of the silhouette (y ${top})`)
    return { x: Math.round(head.x - size / 2), y, size }
}

function validCrop(crop: PortraitCrop): boolean {
    return [crop.x, crop.y, crop.size].every(Number.isFinite) && crop.size > 0
}

/** Sets RGB to 0 wherever alpha is 0, so the pixels survive a lossless WebP round trip unchanged. */
export function normalizeTransparent(pixels: Uint8Array): Uint8Array {
    for (let offset = 0; offset < pixels.length; offset += 4) {
        if (pixels[offset + 3] === 0) pixels.fill(0, offset, offset + 3)
    }
    return pixels
}

const CORNERS = [
    ["top-left", 0, 0],
    ["top-right", 1, 0],
    ["bottom-left", 0, 1],
    ["bottom-right", 1, 1],
] as const

/** Corners of a square RGBA image that are not fully transparent. */
export function opaqueCorners(pixels: Uint8Array, size: number): string[] {
    return CORNERS.filter(([, cx, cy]) => pixels[(cy * (size - 1) * size + cx * (size - 1)) * 4 + 3] > 0).map(([name]) => name)
}

/** Crop of a portrait: the skin's override or the default one, measured on the posed silhouette. */
export async function portraitCrop(rig: RigDef, skin: SkinDef, defs: string, pose: Pose, supersample: number): Promise<PortraitCrop> {
    const override = skin.portrait?.crop
    if (override) {
        if (!validCrop(override)) throw new Error(`${skin.name}: invalid portrait crop ${JSON.stringify(override)}`)
        return override
    }
    // The silhouette is measured with a one-frame margin, so a pose raised above the frame still counts.
    const margin = rig.frameSize
    const canvas = rig.frameSize + margin * 2
    const body = await rasterize(composeFrameSvg(rig, skin, defs, pose, PORTRAIT_VIEW, { renderSize: canvas * supersample, layers: "body", margin, extraParts: skin.portrait?.parts }), canvas)
    const row = silhouetteTop(body, canvas, canvas, skin.outline.alphaThreshold)
    if (row === undefined) throw new Error(`${skin.name}: the portrait pose has no silhouette in the ${PORTRAIT_VIEW} view`)
    return defaultPortraitCrop(row - margin, posedJoint(rig, pose, PORTRAIT_VIEW, PORTRAIT_HEAD_BONE), posedJoint(rig, pose, PORTRAIT_VIEW, PORTRAIT_PELVIS_BONE))
}

/**
 * Renders the portrait: the crop as viewBox, rasterized at `supersample` and reduced to
 * PORTRAIT_SIZE (lanczos), contour from the body layer, transparent background. Fails when nothing
 * is visible or when a corner is painted (the circular avatar cuts the corners).
 */
export async function renderRigPortrait(rig: RigDef, skin: SkinDef, defs: string, poses: PoseLibrary, supersample: number): Promise<RenderedPortrait> {
    const problems = portraitPartProblems(skin)
    if (problems.length) throw new Error(`${skin.name}: ${problems.join("; ")}`)

    const poseName = portraitPoseName(skin, poses)
    const pose = poses[poseName]
    const crop = await portraitCrop(rig, skin, defs, pose, supersample)
    const extraParts: readonly PartDef[] | undefined = skin.portrait?.parts
    const renderSize = PORTRAIT_SIZE * supersample

    const pixels = await rasterize(composeFrameSvg(rig, skin, defs, pose, PORTRAIT_VIEW, { renderSize, layers: "figure", viewBox: crop, extraParts }), PORTRAIT_SIZE)
    const body = await rasterize(composeFrameSvg(rig, skin, defs, pose, PORTRAIT_VIEW, { renderSize, layers: "body", viewBox: crop, extraParts }), PORTRAIT_SIZE)
    applyOutline(pixels, outlineMask(body, PORTRAIT_SIZE, PORTRAIT_SIZE, skin.outline.alphaThreshold), parseHexColor(skin.outline.color))
    normalizeTransparent(pixels)

    if (!pixels.some((value, index) => index % 4 === 3 && value > 0)) throw new Error(`${skin.name}: the portrait is empty`)
    const corners = opaqueCorners(pixels, PORTRAIT_SIZE)
    if (corners.length) throw new Error(`${skin.name}: the portrait paints its ${corners.join(", ")} corner(s); set portrait.crop or portrait.pose in the skin`)

    return { pixels, crop, pose: poseName }
}

/** Lossless WebP: every visible pixel is kept exactly (the encoder may reuse the RGB of transparent ones). */
export async function encodePortraitWebp(pixels: Uint8Array, size = PORTRAIT_SIZE): Promise<Buffer> {
    return sharp(Buffer.from(pixels), { raw: { width: size, height: size, channels: 4 } })
        .webp({ lossless: true, effort: 6 })
        .toBuffer()
}

/** RGBA pixels of a portrait file or buffer, normalized like `renderRigPortrait` (transparent RGB zeroed). */
export async function decodePortrait(input: string | Buffer): Promise<{ data: Uint8Array; width: number; height: number }> {
    const decoded = await decodeRgba(input)
    return { ...decoded, data: normalizeTransparent(new Uint8Array(decoded.data)) }
}

/** RGBA pixels of an image file or buffer, as the exporter compares them. */
export async function decodeRgba(input: string | Buffer): Promise<{ data: Uint8Array; width: number; height: number }> {
    const { data, info } = await sharp(input).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
    return { data: new Uint8Array(data.buffer, data.byteOffset, data.byteLength), width: info.width, height: info.height }
}

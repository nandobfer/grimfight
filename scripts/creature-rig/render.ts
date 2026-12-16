/** Rasterizes rig frames with sharp: supersampled render, contour and frame-limit check. */
import sharp from "sharp"
import { alphaBounds, cropRgba } from "../fire-atlas/trim.ts"
import { composeFrameSvg, composePartSvg, visibleParts } from "./compose.ts"
import { borderContact, applyOutline, outlineMask, parseHexColor, visibleOutsideFrame } from "./outline.ts"
import { apply, type Matrix } from "./skeleton.ts"
import type { Pose, RigDef, RigView, SkinDef } from "./types.ts"

export interface RenderedRigFrame {
    /** Final frame (frameSize x frameSize RGBA) with the contour. */
    pixels: Uint8Array
    /** Some visible art (or its contour) lies outside the frame and would be cut or lost. */
    cut: boolean
    /** Visible parts whose posed bounds leave the frame, however far (empty when none). */
    cutParts: string[]
}

/** Bounds of a part's art as authored (frame pixels), measured once per part from its own render. */
export type PartBoundsCache = Map<string, { minX: number; minY: number; maxX: number; maxY: number }>

export function createPartBoundsCache(): PartBoundsCache {
    return new Map()
}

/**
 * Rest-pose bounds of a part, strokes and effects included (everything the rasterizer paints).
 * Parts are authored over the rest pose inside the frame; art reaching past the inspection canvas
 * (one frame around the frame) cannot be measured and is rejected.
 */
export async function partRestBounds(rig: RigDef, defs: string, partId: string, supersample: number, cache: PartBoundsCache) {
    const known = cache.get(partId)
    if (known) return known

    const margin = rig.frameSize
    const canvas = rig.frameSize + margin * 2
    const pixels = await rasterize(composePartSvg(rig, defs, partId, canvas * supersample, margin), canvas)
    if (borderContact(pixels, canvas, canvas)) throw new Error(`Part "${partId}" is authored too far outside the frame to be measured`)
    const rect = alphaBounds(pixels, canvas, canvas)
    // Nothing painted: the art is empty or lies entirely past the canvas, so it cannot be bounded.
    if (!rect) throw new Error(`Part "${partId}" has no visible art near the frame (empty, or authored too far outside the frame to be measured)`)
    // Pixel boxes in frame coordinates (a pixel covers [x, x + 1]).
    const bounds = { minX: rect.x - margin, minY: rect.y - margin, maxX: rect.x + rect.width - margin, maxY: rect.y + rect.height - margin }
    cache.set(partId, bounds)
    return bounds
}

/** Axis-aligned box of a rest box after a placement matrix (the four corners, transformed). */
export function transformedBounds(bounds: { minX: number; minY: number; maxX: number; maxY: number }, matrix: Matrix) {
    const corners = [
        apply(matrix, { x: bounds.minX, y: bounds.minY }),
        apply(matrix, { x: bounds.maxX, y: bounds.minY }),
        apply(matrix, { x: bounds.minX, y: bounds.maxY }),
        apply(matrix, { x: bounds.maxX, y: bounds.maxY }),
    ]
    return {
        minX: Math.min(...corners.map((corner) => corner.x)),
        minY: Math.min(...corners.map((corner) => corner.y)),
        maxX: Math.max(...corners.map((corner) => corner.x)),
        maxY: Math.max(...corners.map((corner) => corner.y)),
    }
}

/**
 * Visible parts whose posed bounds leave the frame. Unlike a raster check this has no distance
 * limit: a part moved any distance away is still reported. The box is conservative (rotated
 * boxes grow), so it errs toward rejecting, never toward losing art.
 */
export async function partsOutsideFrame(rig: RigDef, skin: SkinDef, defs: string, pose: Pose, view: RigView, supersample: number, cache: PartBoundsCache) {
    const outside: string[] = []
    for (const { part, matrix } of visibleParts(rig, skin, pose, view)) {
        const rest = await partRestBounds(rig, defs, part.id, supersample, cache)
        const posed = transformedBounds(rest, matrix)
        if (posed.minX < 0 || posed.minY < 0 || posed.maxX > rig.frameSize || posed.maxY > rig.frameSize) outside.push(part.id)
    }
    return outside
}

export async function rasterize(svg: string, size: number): Promise<Uint8Array> {
    const { data, info } = await sharp(Buffer.from(svg))
        .ensureAlpha()
        .resize(size, size, { fit: "fill", kernel: "lanczos3" })
        .raw()
        .toBuffer({ resolveWithObject: true })
    if (info.channels !== 4 || info.width !== size || info.height !== size) {
        throw new Error(`Unexpected raster output ${info.width}x${info.height}x${info.channels}`)
    }
    return new Uint8Array(data.buffer, data.byteOffset, data.byteLength)
}

/**
 * One view of one pose. `cut` is set when any visible part's posed bounds leave the frame (no
 * distance limit) or when the raster, drawn with a `margin` around the frame, has visible pixels
 * outside it (the contour included).
 */
export async function renderRigFrame(
    rig: RigDef,
    skin: SkinDef,
    defs: string,
    pose: Pose,
    view: RigView,
    supersample: number,
    margin = rig.frameSize,
    boundsCache: PartBoundsCache = createPartBoundsCache()
): Promise<RenderedRigFrame> {
    const canvas = rig.frameSize + margin * 2
    const renderSize = canvas * supersample
    const full = await rasterize(composeFrameSvg(rig, skin, defs, pose, view, { renderSize, layers: "all", margin }), canvas)
    const body = await rasterize(composeFrameSvg(rig, skin, defs, pose, view, { renderSize, layers: "body", margin }), canvas)
    applyOutline(full, outlineMask(body, canvas, canvas, skin.outline.alphaThreshold), parseHexColor(skin.outline.color))

    const cutParts = await partsOutsideFrame(rig, skin, defs, pose, view, supersample, boundsCache)
    return {
        pixels: cropRgba(full, canvas, { x: margin, y: margin, width: rig.frameSize, height: rig.frameSize }),
        cut: cutParts.length > 0 || visibleOutsideFrame(full, rig.frameSize, margin),
        cutParts,
    }
}

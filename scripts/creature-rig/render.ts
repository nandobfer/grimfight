/** Rasterizes rig frames with sharp: supersampled render, contour and frame-limit check. */
import sharp from "sharp"
import { alphaBounds, cropRgba } from "../fire-atlas/trim.ts"
import { composeFrameSvg, composePartSvg, formatMatrix, visibleParts } from "./compose.ts"
import { borderContact, applyOutline, outlineMask, parseHexColor, visibleOutsideFrame } from "./outline.ts"
import { apply, type Matrix } from "./skeleton.ts"
import type { Pose, RigDef, RigView, SkinDef } from "./types.ts"

export interface RenderedRigFrame {
    /**
     * Final drawing area with the contour: the frameSize x frameSize frame, plus `drawMargin` pixels
     * on every side when the action may overflow the frame.
     */
    pixels: Uint8Array
    /** Side of `pixels`: frameSize + 2 · drawMargin. */
    size: number
    /** Some visible art (or its contour) lies outside the drawing area and would be cut or lost. */
    cut: boolean
    /** Visible parts that paint outside the drawing area, however far they were moved (empty when none). */
    cutParts: string[]
}

/**
 * Square area a frame may paint, in frame pixels: the frame itself, grown by `drawMargin` on every
 * side for actions allowed to overflow it (an attack swing wider than the creature). The logical
 * frame (origin, feet, Arcade body) stays frameSize x frameSize.
 */
export interface DrawArea {
    min: number
    max: number
}

function drawArea(frameSize: number, drawMargin = 0): DrawArea {
    if (!Number.isInteger(drawMargin) || drawMargin < 0) throw new Error(`Draw margin must be a non-negative integer, got ${drawMargin}`)
    return { min: -drawMargin, max: frameSize + drawMargin }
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

/** Largest inspection canvas (frame pixels per side) used to confirm a crossing part by raster. */
const MAX_CONFIRM_CANVAS = 1024

/**
 * Confirms by raster whether a posed part whose box crosses the edge of the drawing area really
 * paints outside it. The part is drawn alone, at full opacity, on a canvas that covers its whole
 * posed box and the area, so no art can fall outside the inspected area.
 */
export async function partPaintsOutsideFrame(
    rig: RigDef,
    defs: string,
    partId: string,
    matrix: Matrix,
    posed: { minX: number; minY: number; maxX: number; maxY: number },
    supersample: number,
    area: DrawArea = drawArea(rig.frameSize)
): Promise<boolean> {
    const pad = 2
    const left = Math.floor(Math.min(area.min, posed.minX)) - pad
    const top = Math.floor(Math.min(area.min, posed.minY)) - pad
    const right = Math.ceil(Math.max(area.max, posed.maxX)) + pad
    const bottom = Math.ceil(Math.max(area.max, posed.maxY)) + pad
    const width = right - left
    const height = bottom - top
    // A box this large around a crossing part cannot be inspected; reject rather than risk losing art.
    if (width > MAX_CONFIRM_CANVAS || height > MAX_CONFIRM_CANVAS) return true

    const svg = [
        `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width * supersample}" height="${height * supersample}" viewBox="${left} ${top} ${width} ${height}">`,
        `<defs>${defs}</defs>`,
        `<use href="#${partId}" xlink:href="#${partId}" transform="${formatMatrix(matrix)}"/>`,
        `</svg>`,
    ].join("\n")
    const pixels = await rasterize(svg, width, height)
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const frameX = x + left
            const frameY = y + top
            const inside = frameX >= area.min && frameY >= area.min && frameX < area.max && frameY < area.max
            if (!inside && pixels[(y * width + x) * 4 + 3] > 0) return true
        }
    }
    return false
}

/**
 * Visible parts that paint outside the drawing area (the frame, unless the action may overflow it),
 * however far they were moved. The transformed box is a screen: a box entirely outside the area is
 * a lost part; a box crossing the edge is confirmed on the part's own posed raster (a rotated box
 * has transparent corners that must not count).
 */
export async function partsOutsideFrame(
    rig: RigDef,
    skin: SkinDef,
    defs: string,
    pose: Pose,
    view: RigView,
    supersample: number,
    cache: PartBoundsCache,
    area: DrawArea = drawArea(rig.frameSize)
) {
    const outside: string[] = []
    for (const { part, matrix } of visibleParts(rig, skin, pose, view)) {
        const rest = await partRestBounds(rig, defs, part.id, supersample, cache)
        const posed = transformedBounds(rest, matrix)
        const inside = posed.minX >= area.min && posed.minY >= area.min && posed.maxX <= area.max && posed.maxY <= area.max
        if (inside) continue
        const disjoint = posed.maxX <= area.min || posed.maxY <= area.min || posed.minX >= area.max || posed.minY >= area.max
        if (disjoint || (await partPaintsOutsideFrame(rig, defs, part.id, matrix, posed, supersample, area))) outside.push(part.id)
    }
    return outside
}

export async function rasterize(svg: string, size: number, height = size): Promise<Uint8Array> {
    const { data, info } = await sharp(Buffer.from(svg))
        .ensureAlpha()
        .resize(size, height, { fit: "fill", kernel: "lanczos3" })
        .raw()
        .toBuffer({ resolveWithObject: true })
    if (info.channels !== 4 || info.width !== size || info.height !== height) {
        throw new Error(`Unexpected raster output ${info.width}x${info.height}x${info.channels}`)
    }
    return new Uint8Array(data.buffer, data.byteOffset, data.byteLength)
}

/**
 * One view of one pose. `cut` is set when any visible part's posed bounds leave the drawing area
 * (no distance limit) or when the raster, drawn with a `margin` around that area, has visible
 * pixels outside it (the contour included). `drawMargin` (0 = the frame) grows the drawing area of
 * actions allowed to overflow the frame; the frame stays the logical frameSize square at its center.
 */
export async function renderRigFrame(
    rig: RigDef,
    skin: SkinDef,
    defs: string,
    pose: Pose,
    view: RigView,
    supersample: number,
    margin = rig.frameSize,
    boundsCache: PartBoundsCache = createPartBoundsCache(),
    drawMargin = 0
): Promise<RenderedRigFrame> {
    const area = drawArea(rig.frameSize, drawMargin)
    const size = area.max - area.min
    const around = margin + drawMargin
    const canvas = rig.frameSize + around * 2
    const renderSize = canvas * supersample
    const full = await rasterize(composeFrameSvg(rig, skin, defs, pose, view, { renderSize, layers: "all", margin: around }), canvas)
    const body = await rasterize(composeFrameSvg(rig, skin, defs, pose, view, { renderSize, layers: "body", margin: around }), canvas)
    applyOutline(full, outlineMask(body, canvas, canvas, skin.outline.alphaThreshold), parseHexColor(skin.outline.color))

    const cutParts = await partsOutsideFrame(rig, skin, defs, pose, view, supersample, boundsCache, area)
    return {
        pixels: cropRgba(full, canvas, { x: margin, y: margin, width: size, height: size }),
        size,
        cut: cutParts.length > 0 || visibleOutsideFrame(full, size, margin),
        cutParts,
    }
}

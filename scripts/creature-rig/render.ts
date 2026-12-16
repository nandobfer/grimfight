/** Rasterizes rig frames with sharp: supersampled render, contour and frame-limit check. */
import sharp from "sharp"
import { cropRgba } from "../fire-atlas/trim.ts"
import { composeFrameSvg } from "./compose.ts"
import { applyOutline, outlineMask, parseHexColor, visibleOutsideFrame } from "./outline.ts"
import type { Pose, RigDef, RigView, SkinDef } from "./types.ts"

export interface RenderedRigFrame {
    /** Final frame (frameSize x frameSize RGBA) with the contour. */
    pixels: Uint8Array
    /** Some visible art (or its contour) lies outside the frame and would be cut or lost. */
    cut: boolean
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
 * One view of one pose. The canvas extends one whole frame (`margin`, default frameSize) beyond
 * every side so parts posed outside the frame are still rendered and reported as `cut`, instead
 * of disappearing from a frame-sized raster before any check runs.
 */
export async function renderRigFrame(
    rig: RigDef,
    skin: SkinDef,
    defs: string,
    pose: Pose,
    view: RigView,
    supersample: number,
    margin = rig.frameSize
): Promise<RenderedRigFrame> {
    const canvas = rig.frameSize + margin * 2
    const renderSize = canvas * supersample
    const full = await rasterize(composeFrameSvg(rig, skin, defs, pose, view, { renderSize, layers: "all", margin }), canvas)
    const body = await rasterize(composeFrameSvg(rig, skin, defs, pose, view, { renderSize, layers: "body", margin }), canvas)
    applyOutline(full, outlineMask(body, canvas, canvas, skin.outline.alphaThreshold), parseHexColor(skin.outline.color))

    return {
        pixels: cropRgba(full, canvas, { x: margin, y: margin, width: rig.frameSize, height: rig.frameSize }),
        cut: visibleOutsideFrame(full, rig.frameSize, margin),
    }
}

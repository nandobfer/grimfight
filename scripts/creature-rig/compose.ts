/** Builds the SVG of one rig frame: skin parts placed by the solved skeleton. Pure (strings in, string out). */
import { partMatrix, solveSkeleton, type Matrix } from "./skeleton.ts"
import type { PartDef, PortraitCrop, Pose, RigDef, RigView, SkinDef } from "./types.ts"

/** Inner content of an SVG document (definitions and groups), without the XML prolog and root element. */
export function extractSvgContent(svg: string): string {
    const open = /<svg\b[^>]*>/i.exec(svg)
    const close = svg.lastIndexOf("</svg>")
    if (!open || close < 0) throw new Error("Part source is not an <svg> document")
    return svg.slice(open.index + open[0].length, close).trim()
}

/** Every `id` declared in a part source. */
export function declaredIds(content: string): Set<string> {
    return new Set([...content.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]))
}

function formatNumber(value: number): string {
    const rounded = Math.round(value * 10000) / 10000
    return Object.is(rounded, -0) ? "0" : String(rounded)
}

export function formatMatrix(matrix: Matrix): string {
    return `matrix(${matrix.map(formatNumber).join(" ")})`
}

/** `all`: shadow, effects and body; `figure`: effects and body (no shadow); `body`: the silhouette only. */
export type ComposeLayers = "all" | "figure" | "body"

export interface ComposeOptions {
    /** Rendered pixel size of the whole canvas (frame plus margins): supersampling factor × canvas size. */
    renderSize: number
    layers: ComposeLayers
    /**
     * Frame-pixel margin drawn around the frame on every side (default 0). Rendering with a margin
     * keeps art placed outside the frame visible, so the exporter can reject it instead of losing it.
     */
    margin?: number
    /** Square area (frame pixels) drawn instead of the frame and its margin: the portrait crop. */
    viewBox?: PortraitCrop
    /** Parts outside the skin's draw order (portrait-only parts), drawn last, over everything. */
    extraParts?: readonly PartDef[]
}

function layerIncluded(layers: ComposeLayers, part: PartDef): boolean {
    if (layers === "body") return part.layer === "body"
    if (layers === "figure") return part.layer !== "shadow"
    return true
}

function partById(skin: SkinDef): Map<string, PartDef> {
    const parts = new Map<string, PartDef>()
    for (const part of skin.parts) {
        if (parts.has(part.id)) throw new Error(`Skin "${skin.name}" declares part "${part.id}" twice`)
        parts.set(part.id, part)
    }
    return parts
}

/** Opacity of a part for a pose: 1, or its effect intensity clamped to [0, 1] (0 = not drawn). */
export function partOpacity(part: PartDef, pose: Pose): number {
    if (!part.effect) return 1
    return Math.min(1, Math.max(0, pose.effects?.[part.effect] ?? 0))
}

/** Parts a pose draws in a view (opacity > 0), in draw order, each with its placement matrix. */
export function visibleParts(rig: RigDef, skin: SkinDef, pose: Pose, view: RigView): { part: PartDef; matrix: Matrix }[] {
    const parts = partById(skin)
    const world = solveSkeleton(rig, pose, view)
    const result: { part: PartDef; matrix: Matrix }[] = []
    for (const id of skin.drawOrder[view]) {
        const part = parts.get(id)
        if (!part || part.view !== view || partOpacity(part, pose) <= 0) continue
        result.push({ part, matrix: partMatrix(rig, world, view, part.bone) })
    }
    return result
}

/** SVG of one part alone, as authored (rest pose, full opacity), on a canvas with `margin` around the frame. */
export function composePartSvg(rig: RigDef, defs: string, partId: string, renderSize: number, margin: number): string {
    const size = rig.frameSize + margin * 2
    return [
        `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${renderSize}" height="${renderSize}" viewBox="${-margin} ${-margin} ${size} ${size}">`,
        `<defs>${defs}</defs>`,
        `<use href="#${partId}" xlink:href="#${partId}"/>`,
        `</svg>`,
    ].join("\n")
}

/** `<use>` of one part with its bone matrix and effect opacity, or undefined when the pose hides it. */
function partUse(rig: RigDef, world: Map<string, Matrix>, view: RigView, part: PartDef, pose: Pose): string | undefined {
    const opacity = partOpacity(part, pose)
    if (opacity <= 0) return undefined
    const transform = formatMatrix(partMatrix(rig, world, view, part.bone))
    const alpha = opacity < 1 ? ` opacity="${formatNumber(opacity)}"` : ""
    return `<use href="#${part.id}" xlink:href="#${part.id}" transform="${transform}"${alpha}/>`
}

/**
 * SVG of one frame in one view. `layers: "body"` keeps only the silhouette parts (used to find
 * the outline); `"all"` draws shadow, effects and body in the view's draw order.
 */
export function composeFrameSvg(rig: RigDef, skin: SkinDef, defs: string, pose: Pose, view: RigView, options: ComposeOptions): string {
    const parts = partById(skin)
    const world = solveSkeleton(rig, pose, view)
    const uses: string[] = []

    for (const id of skin.drawOrder[view]) {
        const part = parts.get(id)
        if (!part) throw new Error(`Draw order of ${view} references unknown part "${id}"`)
        if (part.view !== view) throw new Error(`Part "${id}" belongs to the ${part.view} view, not ${view}`)
        if (!layerIncluded(options.layers, part)) continue
        const use = partUse(rig, world, view, part, pose)
        if (use) uses.push(use)
    }
    for (const part of options.extraParts ?? []) {
        if (parts.has(part.id)) throw new Error(`Extra part "${part.id}" is already a part of skin "${skin.name}"`)
        if (part.view !== view) throw new Error(`Part "${part.id}" belongs to the ${part.view} view, not ${view}`)
        if (!layerIncluded(options.layers, part)) continue
        const use = partUse(rig, world, view, part, pose)
        if (use) uses.push(use)
    }

    const margin = options.margin ?? 0
    const size = rig.frameSize + margin * 2
    const box = options.viewBox
        ? `${formatNumber(options.viewBox.x)} ${formatNumber(options.viewBox.y)} ${formatNumber(options.viewBox.size)} ${formatNumber(options.viewBox.size)}`
        : `${-margin} ${-margin} ${size} ${size}`
    return [
        `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${options.renderSize}" height="${options.renderSize}" viewBox="${box}">`,
        `<defs>${defs}</defs>`,
        ...uses,
        `</svg>`,
    ].join("\n")
}

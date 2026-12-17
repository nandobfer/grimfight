/**
 * Ground rules of a rendered creature frame (GRI-59). Pure: RGBA pixels of a full square frame in,
 * rows and problems out. The exporter checks every frame with these functions before writing an atlas,
 * and the atlas tests measure the committed frames with the same ones.
 *
 * A walking creature stands on its feet line. A flying creature keeps its shadow on the feet pivot (so
 * position, depth and hitbox stay where every other creature has them) while its whole body stays at
 * least `minClearance` pixels above that line in every frame.
 */
import type { Point } from "./types.ts"

/** Alpha from which a pixel is body (the translucent ground shadow stays below it). */
export const OPAQUE_ALPHA = 128
/** Tolerance, in pixels, of the feet line and of the shadow center. */
export const GROUND_TOLERANCE = 1

/** How a creature moves: on its feet (the default) or always in the air. */
export interface FlyingLocomotion {
    kind: "flying"
    /** Pixels between the feet line and the lowest body row, in every frame. */
    minClearance: number
}

/** Lowest row with a body pixel (alpha >= OPAQUE_ALPHA), or undefined for an empty frame. */
export function lowestOpaqueRow(pixels: Uint8Array, size: number): number | undefined {
    for (let y = size - 1; y >= 0; y--) {
        for (let x = 0; x < size; x++) if (pixels[(y * size + x) * 4 + 3] >= OPAQUE_ALPHA) return y
    }
    return undefined
}

/** Leftmost and rightmost shadow pixels (0 < alpha < OPAQUE_ALPHA) of a row, or undefined. */
export function shadowSpan(pixels: Uint8Array, size: number, row: number): { left: number; right: number } | undefined {
    let left = -1
    let right = -1
    for (let x = 0; x < size; x++) {
        const alpha = pixels[(row * size + x) * 4 + 3]
        if (alpha > 0 && alpha < OPAQUE_ALPHA) {
            if (left < 0) left = x
            right = x
        }
    }
    return left < 0 ? undefined : { left, right }
}

/** Problems of a walking creature's frame: no body pixel below its feet line. */
export function groundProblems(frame: string, pixels: Uint8Array, size: number, feet: Point): string[] {
    const lowest = lowestOpaqueRow(pixels, size)
    if (lowest === undefined || lowest <= feet.y + GROUND_TOLERANCE) return []
    return [`${frame}: the body reaches row ${lowest}, ${lowest - feet.y - GROUND_TOLERANCE}px below the feet line (row ${feet.y})`]
}

/**
 * Problems of a flying creature's frame: the lowest body row must stay `minClearance` above the feet
 * line, and the shadow must lie on the feet row, centered on the feet pivot.
 */
export function airborneProblems(frame: string, pixels: Uint8Array, size: number, feet: Point, locomotion: FlyingLocomotion): string[] {
    const problems: string[] = []
    const highestAllowed = feet.y - locomotion.minClearance
    const lowest = lowestOpaqueRow(pixels, size)
    if (lowest !== undefined && lowest > highestAllowed) {
        problems.push(`${frame}: the body reaches row ${lowest}, ${lowest - highestAllowed}px too low to fly (it must stay ${locomotion.minClearance}px above the feet line, row ${feet.y})`)
    }
    const row = Math.round(feet.y)
    const span = shadowSpan(pixels, size, row)
    if (!span) problems.push(`${frame}: no shadow on the feet row ${row}`)
    else {
        const center = (span.left + span.right + 1) / 2
        if (Math.abs(center - feet.x) > GROUND_TOLERANCE) problems.push(`${frame}: the shadow is centered on x ${center}, not on the feet pivot x ${feet.x}`)
    }
    return problems
}

/** Ground problems of one frame for a creature's locomotion. */
export function locomotionProblems(frame: string, pixels: Uint8Array, size: number, feet: Point, locomotion: FlyingLocomotion | undefined): string[] {
    return locomotion ? airborneProblems(frame, pixels, size, feet, locomotion) : groundProblems(frame, pixels, size, feet)
}

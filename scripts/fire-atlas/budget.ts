/** RGBA budget of the fire atlases: width × height × 4 per page, empty space included. */
import { BYTES_PER_RGBA_PIXEL, estimateTextureBytes } from "../../src/game/systems/Performance/PerformanceMetrics.ts"

export const MIB = 1024 * 1024

/** Acceptance limit for the three loaded fire sequences together (exclusive). */
export const FIRE_TEXTURE_BUDGET_BYTES = 30 * MIB

export interface PageSize {
    width: number
    height: number
}

/** Bytes of the given pages, each counted once with its whole area. */
export function pagesRgbaBytes(pages: Iterable<PageSize>): number {
    const metric = estimateTextureBytes(pages)
    return metric.status === "unavailable" ? 0 : metric.value
}

/** Bytes of a sequence loaded as one texture per frame. */
export function framesRgbaBytes(frameCount: number, frame: PageSize): number {
    return frameCount * frame.width * frame.height * BYTES_PER_RGBA_PIXEL
}

export function withinFireBudget(bytes: number): boolean {
    return bytes < FIRE_TEXTURE_BUDGET_BYTES
}

export const toMiB = (bytes: number) => Math.round((bytes / MIB) * 100) / 100

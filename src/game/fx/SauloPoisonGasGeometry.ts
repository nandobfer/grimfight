import { SAULO_GAS_RADIUS } from "../creature/classes/SauloPoisonGas.ts"

/** Ground layer: above the arena floor (-2) and atmosphere (-1.8), below every creature row (0). */
export const SAULO_POISON_GAS_DEPTH = -1.5

/** Transparent frame margin around the authored gas circle; keeps the atlas unclipped. */
export const SAULO_GAS_ATLAS_MARGIN = 6
export const SAULO_GAS_ATLAS_SPAN = SAULO_GAS_RADIUS * 2 + SAULO_GAS_ATLAS_MARGIN * 2

const TAU = Math.PI * 2

export function gasFrontPlacement(angle: number, y: number,
    grid: { top: number; cellH: number; rows: number }) {
    // The bottom of the inclusive field can reach past the emitter's own row.
    const lastRow = Math.floor((y + SAULO_GAS_RADIUS - grid.top) / grid.cellH)
    return {
        depth: Math.max(0, Math.min(grid.rows - 1, lastRow)) + .5,
        offsetX: 4 * Math.sin(angle),
        offsetY: 5 + 1.5 * Math.cos(angle),
        width: 1.175 + .075 * Math.cos(angle),
        height: 1.1 + .1 * Math.sin(angle * 3),
        flip: angle > Math.PI,
        alpha: .875 + .075 * Math.cos(angle * 2),
    }
}

export interface SauloGasCircle {
    x: number
    y: number
}

/** A logical cloud owned by the combat flow; the FX only reads its position and age. */
export interface SauloGasCloud extends SauloGasCircle {
    age: number
    alive: boolean
}

export interface SauloGasAtlasMeta {
    logical: { w: number; h: number }
    resolution: number
}

/**
 * Atlas scale for the gas sprite. The authored frame is always the same world square and the
 * gameplay radius is the source of truth, so trimmed frame rectangles never resize the cloud.
 */
export function gasAtlasScale(meta: SauloGasAtlasMeta, radius = SAULO_GAS_RADIUS): number {
    return (radius / SAULO_GAS_RADIUS) / meta.resolution
}

/** Frame of the sampled clip for a cloud's logical age. Dissipation ends at the expiration. */
export function gasFrameIndex(ageMs: number, durationMs: number, frameCount: number): number {
    if (frameCount <= 0 || !(durationMs > 0)) return 0
    const progress = Math.max(0, Math.min(1, ageMs / durationMs))
    return Math.min(frameCount - 1, Math.floor(progress * frameCount))
}

/** Deterministic orientation from emission order and position; never consumes gameplay RNG. */
export function gasVisualRotation(sequence: number, x: number, y: number): number {
    const raw = sequence * 2.399963229728653 + x * 0.0173 + y * 0.0211
    return ((raw % TAU) + TAU) % TAU
}

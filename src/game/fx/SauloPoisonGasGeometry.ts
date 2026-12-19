import { SAULO_GAS_RADIUS } from "../creature/classes/SauloPoisonGas.ts"

/** Ground layer: above the arena floor (-2) and atmosphere (-1.8), below every creature row (0). */
export const SAULO_POISON_GAS_DEPTH = -1.5
export const SAULO_POISON_GAS_OUTLINE_DEPTH = -1.45

/** Transparent frame margin around the authored gas circle; keeps the atlas unclipped. */
export const SAULO_GAS_ATLAS_MARGIN = 6
export const SAULO_GAS_ATLAS_SPAN = SAULO_GAS_RADIUS * 2 + SAULO_GAS_ATLAS_MARGIN * 2

const TAU = Math.PI * 2
const EPSILON = 1e-6

export interface SauloGasCircle {
    x: number
    y: number
}

/** A logical cloud owned by the combat flow; the FX only reads its position and age. */
export interface SauloGasCloud extends SauloGasCircle {
    age: number
    alive: boolean
}

export interface SauloGasArc extends SauloGasCircle {
    radius: number
    start: number
    end: number
}

export interface SauloGasAtlasMeta {
    logical: { w: number; h: number }
    resolution: number
}

/** Minimal Graphics surface used by the contaminated border, without Phaser. */
export interface SauloGasOutlineGraphics {
    clear(): unknown
    lineStyle(width: number, color: number, alpha?: number): unknown
    beginPath(): unknown
    moveTo(x: number, y: number): unknown
    lineTo(x: number, y: number): unknown
    strokePath(): unknown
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

/**
 * External arcs of the union of equal circles. Coincident centers are drawn once, tangent
 * circles keep both whole perimeters, and covered interior arcs are omitted. Angles grow
 * clockwise in screen space, matching Phaser Graphics.
 */
export function gasUnionOutline(circles: readonly SauloGasCircle[], radius = SAULO_GAS_RADIUS): SauloGasArc[] {
    if (!(radius > 0)) return []
    const unique: SauloGasCircle[] = []
    for (const circle of circles) {
        if (!Number.isFinite(circle.x) || !Number.isFinite(circle.y)) continue
        if (unique.some((other) => Math.hypot(other.x - circle.x, other.y - circle.y) <= EPSILON)) continue
        unique.push(circle)
    }

    const arcs: SauloGasArc[] = []
    for (let index = 0; index < unique.length; index++) {
        const circle = unique[index]
        const covered: [number, number][] = []
        for (let otherIndex = 0; otherIndex < unique.length; otherIndex++) {
            if (otherIndex === index) continue
            const other = unique[otherIndex]
            const dx = other.x - circle.x
            const dy = other.y - circle.y
            const distance = Math.hypot(dx, dy)
            if (distance >= radius * 2 - EPSILON) continue
            const direction = normalize(dx, dy)
            const half = Math.acos(Math.max(-1, Math.min(1, distance / (radius * 2))))
            const start = direction - half
            const end = direction + half
            const normalizedStart = normalizeAngle(start)
            const normalizedEnd = normalizeAngle(end)
            if (normalizedStart <= normalizedEnd) {
                covered.push([normalizedStart, normalizedEnd])
            } else {
                covered.push([normalizedStart, TAU], [0, normalizedEnd])
            }
        }

        const visible = visibleIntervals(covered)
        for (const [start, end] of visible) {
            if (end - start > EPSILON) arcs.push({ x: circle.x, y: circle.y, radius, start, end })
        }
    }
    return arcs
}

// Phaser WebGL subdivides every Graphics.arc into 100 segments on every render.
// Record vertices once, with chords deviating at most a quarter pixel from the circle.
const MAX_CHORD_ERROR = 0.25

function strokeArc(graphics: SauloGasOutlineGraphics, arc: SauloGasArc, start: number, end: number, maxAngle: number) {
    const segments = Math.ceil((end - start) / maxAngle)
    graphics.beginPath()
    graphics.moveTo(arc.x + Math.cos(start) * arc.radius, arc.y + Math.sin(start) * arc.radius)
    for (let i = 1; i <= segments; i++) {
        const angle = i === segments ? end : start + (end - start) * i / segments
        graphics.lineTo(arc.x + Math.cos(angle) * arc.radius, arc.y + Math.sin(angle) * arc.radius)
    }
    graphics.strokePath()
}

/**
 * Repaints the contaminated border of one emitter: a continuous dark stroke plus broken acid
 * dashes, both along the exposed arcs only. `detail` scales the decorative dashes (presets may
 * lower it) without changing the active boundary.
 */
export function drawGasOutline(
    graphics: SauloGasOutlineGraphics,
    arcs: readonly SauloGasArc[],
    detail = 1
): void {
    graphics.clear()
    if (arcs.length === 0) return
    const radius = arcs[0].radius
    const maxAngle = 2 * Math.acos(1 - Math.min(MAX_CHORD_ERROR / radius, 0.25))

    const safeDetail = Math.max(0.25, Math.min(2, Number.isFinite(detail) ? detail : 1))
    graphics.lineStyle(Math.max(1.5, radius * 0.09), 0x062c30, 0.56)
    for (const arc of arcs) {
        strokeArc(graphics, arc, arc.start, arc.end, maxAngle)
    }

    graphics.lineStyle(Math.max(1, radius * 0.05), 0xbaff70, 0.8)
    const dashLength = radius * 0.24
    for (const arc of arcs) {
        const length = (arc.end - arc.start) * arc.radius
        const count = Math.max(1, Math.round((length / (dashLength * 1.65)) * safeDetail))
        const phase = (((arc.x * 0.037 + arc.y * 0.061) % 1) + 1) % 1
        for (let index = 0; index < count; index++) {
            const startFraction = (index + 0.18 + phase * 0.35) / count
            const endFraction = (index + 0.64 + phase * 0.2) / count
            if (endFraction > 1) continue
            strokeArc(
                graphics,
                arc,
                arc.start + (arc.end - arc.start) * startFraction,
                arc.start + (arc.end - arc.start) * endFraction,
                maxAngle
            )
        }
    }
}

function visibleIntervals(covered: [number, number][]): [number, number][] {
    if (covered.length === 0) return [[0, TAU]]
    covered.sort((a, b) => a[0] - b[0] || a[1] - b[1])
    const merged: [number, number][] = []
    for (const [start, end] of covered) {
        const last = merged[merged.length - 1]
        if (!last || start > last[1] + EPSILON) {
            merged.push([start, end])
        } else if (end > last[1]) {
            last[1] = end
        }
    }
    const visible: [number, number][] = []
    let cursor = 0
    for (const [start, end] of merged) {
        if (start > cursor + EPSILON) visible.push([cursor, start])
        cursor = Math.max(cursor, end)
    }
    if (cursor < TAU - EPSILON) visible.push([cursor, TAU])
    return visible
}

function normalize(dx: number, dy: number): number {
    return normalizeAngle(Math.atan2(dy, dx))
}

function normalizeAngle(angle: number): number {
    const wrapped = angle % TAU
    return wrapped < 0 ? wrapped + TAU : wrapped
}

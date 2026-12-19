import { describe, expect, it } from "vitest"
import { SAULO_GAS_CLOUD_DURATION_MS, SAULO_GAS_RADIUS } from "../../src/game/creature/classes/SauloPoisonGas"
import {
    SAULO_GAS_ATLAS_SPAN,
    SAULO_POISON_GAS_DEPTH,
    SAULO_POISON_GAS_OUTLINE_DEPTH,
    drawGasOutline,
    gasAtlasScale,
    gasFrameIndex,
    gasUnionOutline,
    gasVisualRotation,
    type SauloGasArc,
} from "../../src/game/fx/SauloPoisonGasGeometry"

const radius = SAULO_GAS_RADIUS

class RecordingGraphics {
    clearCalls = 0
    lineStyles: [number, number, number | undefined][] = []
    paths: [number, number][][] = []
    clear() {
        this.clearCalls++
        this.paths = []
    }
    lineStyle(width: number, color: number, alpha?: number) {
        this.lineStyles.push([width, color, alpha])
    }
    beginPath() {}
    moveTo(x: number, y: number) {
        this.paths.push([[x, y]])
    }
    lineTo(x: number, y: number) {
        this.paths.at(-1)!.push([x, y])
    }
    strokePath() {}
}

const length = (arcs: SauloGasArc[]) => arcs.reduce((sum, arc) => sum + (arc.end - arc.start) * arc.radius, 0)

describe("Saulo poison gas union outline", () => {
    it("draws an isolated cloud as the full circle of the gameplay radius", () => {
        const arcs = gasUnionOutline([{ x: 120, y: -40 }], radius)
        expect(arcs).toHaveLength(1)
        expect(arcs[0].x).toBe(120)
        expect(arcs[0].y).toBe(-40)
        expect(arcs[0].radius).toBe(radius)
        expect(arcs[0].start).toBe(0)
        expect(arcs[0].end).toBeCloseTo(2 * Math.PI)
        expect(length(arcs)).toBeCloseTo(2 * Math.PI * radius)
    })

    it("omits the covered interior arcs and keeps the outer perimeter of two overlapping clouds", () => {
        const arcs = gasUnionOutline([{ x: 0, y: 0 }, { x: radius, y: 0 }], radius)
        const half = Math.PI / 3
        expect(arcs).toHaveLength(3)
        const first = arcs.filter(arc => arc.x === 0 && arc.y === 0)
        expect(first).toHaveLength(1)
        expect(first[0].start).toBeCloseTo(half)
        expect(first[0].end).toBeCloseTo(2 * Math.PI - half)
        const second = arcs.filter(arc => arc.x === radius && arc.y === 0)
        expect(second).toHaveLength(2)
        expect(second[0].start).toBeCloseTo(0)
        expect(second[0].end).toBeCloseTo(2 * half)
        expect(second[1].start).toBeCloseTo(2 * Math.PI - 2 * half)
        expect(second[1].end).toBeCloseTo(2 * Math.PI)
        expect(arcs.every(arc => arc.radius === radius)).toBe(true)
        expect(length(arcs)).toBeCloseTo(2 * radius * (2 * Math.PI - 2 * half))
    })

    it("draws coincident centers once instead of duplicating the border", () => {
        const arcs = gasUnionOutline([{ x: 10, y: 20 }, { x: 10, y: 20 }, { x: 10 + 1e-9, y: 20 }], radius)
        expect(arcs).toHaveLength(1)
        expect(length(arcs)).toBeCloseTo(2 * Math.PI * radius)
    })

    it("keeps both complete perimeters when circles are tangent or separated", () => {
        const tangent = gasUnionOutline([{ x: 0, y: 0 }, { x: radius * 2, y: 0 }], radius)
        expect(tangent).toHaveLength(2)
        expect(tangent.map(arc => [arc.x, arc.end - arc.start])).toEqual([
            [0, 2 * Math.PI],
            [radius * 2, 2 * Math.PI],
        ])
        const separated = gasUnionOutline([{ x: 0, y: 0 }, { x: radius * 2 + 30, y: 0 }], radius)
        expect(separated).toHaveLength(2)
        expect(separated.every(arc => arc.radius === radius)).toBe(true)
        // No arc bridges the free gap between isolated clouds.
        expect(separated.every(arc => arc.x === 0 || arc.x === radius * 2 + 30)).toBe(true)
    })

    it("leaves no exposed arc for a circle fully covered by its neighbours", () => {
        const neighbors = Array.from({ length: 6 }, (_, index) => ({
            x: Math.cos((index * Math.PI) / 3) * radius,
            y: Math.sin((index * Math.PI) / 3) * radius,
        }))
        const arcs = gasUnionOutline([{ x: 0, y: 0 }, ...neighbors], radius)
        expect(arcs.some(arc => arc.x === 0 && arc.y === 0)).toBe(false)
        expect(arcs.length).toBeGreaterThan(0)
    })

    it("repaints the same exposed arcs with a dark border and fewer decorative dashes at lower detail", () => {
        const circles = [{ x: 10, y: 10 }, { x: 10 + radius * 0.8, y: 10 }]
        const full = new RecordingGraphics()
        const arcs = gasUnionOutline(circles, radius)
        drawGasOutline(full, arcs, 1)
        expect(full.clearCalls).toBe(1)
        expect(full.lineStyles).toHaveLength(2)
        expect(full.paths.length).toBeGreaterThan(arcs.length)
        const continuous = full.paths.slice(0, arcs.length)
        arcs.forEach(({ x, y, start, end }, index) => {
            const path = continuous[index]
            expect(path[0]).toEqual([x + radius * Math.cos(start), y + radius * Math.sin(start)])
            expect(path.at(-1)).toEqual([x + radius * Math.cos(end), y + radius * Math.sin(end)])
        })
        for (const path of full.paths) {
            const boundary = (x: number, y: number) => Math.min(...circles.map(c => Math.hypot(x - c.x, y - c.y)))
            for (const [i, [x, y]] of path.entries()) {
                expect(boundary(x, y)).toBeCloseTo(radius)
                if (i === 0) continue
                const [px, py] = path[i - 1]
                expect(boundary((x + px) / 2, (y + py) / 2)).toBeGreaterThanOrEqual(radius - 0.25)
            }
        }

        const reduced = new RecordingGraphics()
        drawGasOutline(reduced, arcs, 0.3)
        expect(reduced.paths.length).toBeLessThan(full.paths.length)
        expect(reduced.paths.slice(0, arcs.length)).toEqual(continuous)
    })

    it('bounds WebGL line counts by arc length, including short decorative strokes', () => {
        const g = new RecordingGraphics()
        drawGasOutline(g, gasUnionOutline([{x: 0, y: 0}]))
        const [circle, ...dashes] = g.paths
        expect(circle.length - 1).toBeLessThanOrEqual(Math.ceil(2 * Math.PI * radius / 8))
        expect(dashes.length).toBeGreaterThan(0)
        for (const dash of dashes) expect(dash.length).toBe(2)
    })

    it("clears without drawing when there are no clouds", () => {
        const empty = new RecordingGraphics()
        drawGasOutline(empty, [])
        expect(empty.clearCalls).toBe(1)
        expect(empty.paths).toEqual([])
        expect(empty.lineStyles).toEqual([])
    })
})

describe("Saulo poison gas visual geometry", () => {
    it("derives the frame from the logical age and clamps at expiration", () => {
        const frames = 20
        expect(gasFrameIndex(0, SAULO_GAS_CLOUD_DURATION_MS, frames)).toBe(0)
        expect(gasFrameIndex(-10, SAULO_GAS_CLOUD_DURATION_MS, frames)).toBe(0)
        expect(gasFrameIndex(SAULO_GAS_CLOUD_DURATION_MS - 0.001, SAULO_GAS_CLOUD_DURATION_MS, frames)).toBe(frames - 1)
        expect(gasFrameIndex(SAULO_GAS_CLOUD_DURATION_MS, SAULO_GAS_CLOUD_DURATION_MS, frames)).toBe(frames - 1)
        expect(gasFrameIndex(SAULO_GAS_CLOUD_DURATION_MS * 2, SAULO_GAS_CLOUD_DURATION_MS, frames)).toBe(frames - 1)
        const halfway = gasFrameIndex(SAULO_GAS_CLOUD_DURATION_MS / 2, SAULO_GAS_CLOUD_DURATION_MS, frames)
        expect(halfway).toBe(Math.floor(frames / 2))
        expect(gasFrameIndex(100, 0, frames)).toBe(0)
    })

    it("scales from atlas resolution, not from a trimmed frame width", () => {
        expect(gasAtlasScale({ logical: { w: SAULO_GAS_ATLAS_SPAN, h: SAULO_GAS_ATLAS_SPAN }, resolution: 1 })).toBe(1)
        expect(gasAtlasScale({ logical: { w: SAULO_GAS_ATLAS_SPAN, h: SAULO_GAS_ATLAS_SPAN }, resolution: 2 })).toBeCloseTo(0.5)
        expect(gasAtlasScale({ logical: { w: 20, h: 12 }, resolution: 2 })).toBeCloseTo(0.5)
        expect(SAULO_GAS_ATLAS_SPAN).toBeGreaterThanOrEqual(SAULO_GAS_RADIUS * 2)
    })

    it("keeps the visual orientation deterministic and inside one turn", () => {
        const a = gasVisualRotation(3, 100, 80)
        const b = gasVisualRotation(3, 100, 80)
        const c = gasVisualRotation(4, 100, 80)
        expect(a).toBe(b)
        expect(a).not.toBe(c)
        for (const value of [a, c, gasVisualRotation(0, -10, -30)]) {
            expect(Number.isFinite(value)).toBe(true)
            expect(value).toBeGreaterThanOrEqual(0)
            expect(value).toBeLessThan(2 * Math.PI)
        }
    })

    it("keeps the gas above the arena floor and atmosphere and below every combatant row", () => {
        expect(SAULO_POISON_GAS_DEPTH).toBeGreaterThan(-1.8)
        expect(SAULO_POISON_GAS_DEPTH).toBeLessThan(0)
        expect(SAULO_POISON_GAS_OUTLINE_DEPTH).toBeGreaterThan(SAULO_POISON_GAS_DEPTH)
        expect(SAULO_POISON_GAS_OUTLINE_DEPTH).toBeLessThan(0)
    })
})

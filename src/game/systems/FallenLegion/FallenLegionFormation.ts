import { Battlefield, radius } from "./FallenLegionCollision"
import { legion, type LegionFrame } from "./FallenLegionRules"
import type { Point } from "../Adventure/AdventureTypes"
export type Rank = Point & { weight: number; index: number }
const footprint = radius(6)
export class Formation {
    readonly slots: Rank[] = []
    readonly dx: number
    readonly dy: number
    constructor(
        readonly field: Battlefield,
        readonly frame: LegionFrame,
    ) {
        const { angle, x, y, count } = frame
        this.dx = Math.cos(angle)
        this.dy = Math.sin(angle)
        // Only the available ground limits depth. Compress excess ranks after reaching an obstacle.
        for (let row = 0; this.slots.length < count; row++) {
            const center = this.forward({ x, y }, 6 - row * 26)
            if (!field.contains(center) || field.sweep(frame, center, footprint).t < 1) {
                if (!row) continue
                break
            }
            const before = this.slots.length
            for (let col = 1; col <= 4; col++)
                for (const side of [-1, 1]) {
                    if (this.slots.length >= count) break
                    const d = side * (24 * col - (row % 2) * 6),
                        p = { x: center.x - this.dy * d, y: center.y + this.dx * d }
                    if (field.sweep(center, p, footprint).t === 1 && field.sweep(frame, p, footprint).t === 1)
                        this.slots.push({ ...p, weight: 1, index: this.slots.length })
                }
            if (this.slots.length === before) this.slots.push({ ...center, index: this.slots.length, weight: 1 })
        }
        if (!this.slots.length) this.slots.push({ x, y, index: 0, weight: 1 })
        const spare = count - this.slots.length
        for (const slot of this.slots)
            slot.weight += Math.floor(spare / this.slots.length) + Number(slot.index < spare % this.slots.length)
    }
    forward(p: Point, d: number) {
        return { x: p.x + this.dx * d, y: p.y + this.dy * d }
    }
    tip(p: Point, d: number, r = legion.radius) {
        return this.field.sweep(p, this.forward(p, d), radius(r))
    }
    at(p: Rank, time: number) {
        return this.tip(p, (legion.distance * time) / legion.advance, 6)
    }
}

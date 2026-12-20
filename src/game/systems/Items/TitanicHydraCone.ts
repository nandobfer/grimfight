import type { Direction } from "../../creature/components/CreatureFacing"

type Point = { x: number; y: number }
const facingAngle: Record<Direction, number> = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 }
const EPSILON = 1e-8

/** Snapshot at impact, shared by the hit test and the fading sector. */
export class TitanicHydraCone {
    static readonly inset = 16
    readonly radius = 80 * Math.SQRT2
    readonly halfAngle = Math.PI / 4
    readonly x: number
    readonly y: number
    readonly angle: number
    private readonly dx: number
    private readonly dy: number

    constructor(holder: Point & { facing?: Direction }, victim: Point) {
        const x = victim.x - holder.x
        const y = victim.y - holder.y
        const distance = Math.hypot(x, y)
        this.angle = distance ? Math.atan2(y, x) : facingAngle[holder.facing ?? "right"]
        this.dx = Math.cos(this.angle)
        this.dy = Math.sin(this.angle)
        const inset = Math.min(distance, TitanicHydraCone.inset)
        this.x = victim.x - inset * this.dx
        this.y = victim.y - inset * this.dy
    }

    contains(point: Point): boolean {
        const x = point.x - this.x
        const y = point.y - this.y
        const distance = Math.hypot(x, y)
        return distance <= this.radius + EPSILON && x * this.dx + y * this.dy >= distance * Math.cos(this.halfAngle) - EPSILON
    }
}

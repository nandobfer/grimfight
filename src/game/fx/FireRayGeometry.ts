type Point = { x: number; y: number }

// The strip has a 64 px core and clear gutters on both ends. Overlap only internal joins.
export const RAY_CORE = 64
const JOIN = 1

export class FireRayGeometry {
    x = 0
    y = 0
    endX = 0
    endY = 0
    angle = 0
    length = 0
    count = 0

    update(from: Point, to: Point, fraction: number) {
        this.x = from.x
        this.y = from.y - 18
        const dx = to.x - from.x,
            dy = to.y - from.y
        this.angle = Math.atan2(dy, dx)
        this.endX = this.x + fraction * dx
        this.endY = this.y + fraction * dy
        this.length = Math.hypot(dx, dy) * fraction
        this.count = Math.ceil(this.length / RAY_CORE)
    }

    start(i: number) {
        return i * RAY_CORE - (i ? JOIN : 0)
    }

    end(i: number) {
        return Math.min(this.length, (i + 1) * RAY_CORE)
    }
}

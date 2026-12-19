import { quadraticPoint, writeQuadraticPath } from "../creature/classes/DranhoChannelFx"

type Point = { x: number; y: number }

/** Every strand shares two fixed endpoints; only the control point oscillates. */
export class VitalDrainGeometry {
    readonly points: number[] = []
    readonly point = { x: 0, y: 0 }
    private cx = 0
    private cy = 0

    update(victim: Point, caster: Point, time: number, strand = 0) {
        const start = victim.y - 16,
            end = caster.y - 18
        const dx = caster.x - victim.x,
            dy = end - start
        const distance = Math.hypot(dx, dy)
        const bend = (strand * 14 + Math.sin(time * 0.006 + strand * 2) * 6) * Math.min(0.008, 1 / Math.max(1, distance))
        this.cx = (victim.x + caster.x) / 2 - dy * bend
        this.cy = (start + end) / 2 + dx * bend - Math.min(14, distance * 0.1)
        writeQuadraticPath(this.points, victim.x, start, this.cx, this.cy, caster.x, end, 16)
    }

    sample(t: number) {
        const p = this.points,
            last = p.length - 2
        quadraticPoint(p[0], p[1], this.cx, this.cy, p[last], p[last + 1], t, this.point)
        return Math.atan2((1 - t) * (this.cy - p[1]) + t * (p[last + 1] - this.cy), (1 - t) * (this.cx - p[0]) + t * (p[last] - this.cx))
    }
}

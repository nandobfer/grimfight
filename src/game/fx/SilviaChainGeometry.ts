import { getSilviaChainPoint, type SilviaPoint } from "../creature/classes/SilviaChains"

// The painted oval spans 14 world pixels. Adjacent rims overlap by five.
export const LINK_PITCH = 9
const STEPS = 32
const MAX_LINKS = 144 // exceeds the arena diagonal including both bends

/** Distance table along the visible part of the combat Bézier, indexed from the hand. */
export class SilviaChainGeometry {
    private readonly x = new Float64Array(STEPS + 1)
    private readonly y = new Float64Array(STEPS + 1)
    private readonly distance = new Float64Array(STEPS + 1)
    length = 0
    count = 0
    // Reusable output of sample().
    px = 0
    py = 0
    angle = 0

    update(start: SilviaPoint, end: SilviaPoint, progress: number, offset: number) {
        // A quadratic is determined by its endpoints and midpoint. Evaluate the
        // intermediate samples in place, with the exact combat head at the end.
        const head = getSilviaChainPoint(start, end, progress, offset)
        const mid = getSilviaChainPoint(start, end, progress / 2, offset)
        const bendX = 4 * mid.x - 2 * (start.x + head.x)
        const bendY = 4 * mid.y - 2 * (start.y + head.y)
        this.x[0] = start.x
        this.y[0] = start.y
        for (let i = 1; i <= STEPS; i++) {
            const t = i / STEPS,
                u = 1 - t
            this.x[i] = start.x * u + head.x * t + bendX * t * u
            this.y[i] = start.y * u + head.y * t + bendY * t * u
            this.distance[i] = this.distance[i - 1] + Math.hypot(this.x[i] - this.x[i - 1], this.y[i] - this.y[i - 1])
        }
        this.length = this.distance[STEPS]
        this.count = Math.min(MAX_LINKS, Math.floor(this.length / LINK_PITCH))
    }

    sample(distance: number) {
        const d = Math.min(this.length, Math.max(0, distance))
        let lo = 0,
            hi = STEPS
        while (hi - lo > 1) {
            const mid = (lo + hi) >> 1
            if (this.distance[mid] < d) lo = mid
            else hi = mid
        }
        const t = (d - this.distance[lo]) / (this.distance[hi] - this.distance[lo] || 1)
        const dx = this.x[hi] - this.x[lo],
            dy = this.y[hi] - this.y[lo]
        this.px = this.x[lo] + dx * t
        this.py = this.y[lo] + dy * t
        this.angle = Math.atan2(dy, dx)
    }
}

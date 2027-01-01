import { entryFraction, type Obstacles } from "../AdventureGeometry"
import type { Point, Rect } from "../AdventureTypes"

type Step = Point & { sequence: number }
export class AdventurePrediction {
    private steps: Step[] = []
    private locked = false
    get blocked() {
        return this.locked
    }
    set blocked(value: boolean) {
        if (value) this.reset()
        this.locked = value
    }
    push(step: Step) {
        if (this.locked) return
        this.steps.push(step)
        if (this.steps.length > 60) this.steps.shift()
    }
    reset() {
        this.steps.length = 0
    }
    reconcile(origin: Point, actual: Point, ack: number, body: Rect, walls: Obstacles) {
        while (this.steps.length && this.steps[0].sequence <= ack) this.steps.shift()
        const p = { x: origin.x, y: origin.y },
            ox = body.x - actual.x,
            oy = body.y - actual.y
        function safe(to: Point) {
            const a = { x: p.x + ox + 0.01, y: p.y + oy + 0.01 },
                b = { x: to.x + ox + 0.01, y: to.y + oy + 0.01 }
            const nearby =
                "nearby" in walls
                    ? walls.nearby(
                          { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y) },
                          { x: Math.max(a.x, b.x) + body.width, y: Math.max(a.y, b.y) + body.height },
                      )
                    : walls
            return !nearby.some((w) => entryFraction(a, b, w, body.width - 0.02, body.height - 0.02) !== Infinity)
        }
        for (const step of this.steps) {
            if (safe({ x: p.x + step.x, y: p.y })) p.x += step.x
            if (safe({ x: p.x, y: p.y + step.y })) p.y += step.y
        }
        if (Math.hypot(p.x - actual.x, p.y - actual.y) < 28 && safe(actual)) {
            p.x += (actual.x - p.x) * 0.65
            p.y += (actual.y - p.y) * 0.65
        }
        return p
    }
}
// Ordered events have a monotonic high-water mark per attempt.
export class Sequence {
    latest = 0
    accept(n: number) {
        if (!Number.isSafeInteger(n) || n <= this.latest) return false
        this.latest = n
        return true
    }
}

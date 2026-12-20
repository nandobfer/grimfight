import { unit } from "./AdventureProjection"
import type { Point } from "./AdventureTypes"

export type Stick = "move" | "aim"
type Press = { id: number; target: HTMLElement; vector: Point; bounds: Pick<DOMRect, "left" | "top" | "width" | "height"> }
const deadZone = 0.16

export class AdventureTouchInput {
    private presses = new Map<Stick, Press>()
    bounds(stick: Stick) {
        return this.presses.get(stick)?.bounds
    }
    vector(stick: Stick) {
        return this.presses.get(stick)?.vector
    }
    start(stick: Stick, id: number, target: HTMLElement, bounds: Press["bounds"] = target.getBoundingClientRect()) {
        if (this.presses.has(stick) || [...this.presses.values()].some((p) => p.id === id)) return false
        target.setPointerCapture(id)
        this.presses.set(stick, { id, target, bounds, vector: { x: 0, y: 0 } })
        return true
    }
    update(stick: Stick, id: number, x: number, y: number) {
        const press = this.presses.get(stick)
        if (!press || press.id !== id) return
        const rect = press.bounds
        const radius = Math.max(1, rect.width / 2)
        const dx = x - rect.left - radius,
            dy = y - rect.top - rect.height / 2
        const length = Math.hypot(dx, dy)
        press.vector = length < radius * deadZone ? { x: 0, y: 0 } : unit(dx, dy)
    }
    end(stick: Stick, id: number) {
        const press = this.presses.get(stick)
        if (!press || press.id !== id) return
        this.presses.delete(stick)
        if (press.target.hasPointerCapture(id)) press.target.releasePointerCapture(id)
    }
    clear() {
        for (const [stick, p] of this.presses) this.end(stick, p.id)
    }
}

import { unit } from "./AdventureProjection"
import type { Point } from "./AdventureTypes"

export type Stick = "move" | "aim"
type Press = { id: number; target: HTMLElement; vector: Point }
const deadZone = 0.16

export class AdventureTouchInput {
    private presses = new Map<Stick, Press>()
    vector(stick: Stick) {
        return this.presses.get(stick)?.vector
    }
    start(stick: Stick, id: number, target: HTMLElement) {
        if (this.presses.has(stick) || [...this.presses.values()].some((p) => p.id === id)) return false
        target.setPointerCapture(id)
        this.presses.set(stick, { id, target, vector: { x: 0, y: 0 } })
        return true
    }
    update(stick: Stick, id: number, x: number, y: number) {
        const press = this.presses.get(stick)
        if (!press || press.id !== id) return
        const rect = press.target.getBoundingClientRect()
        const radius = Math.max(1, rect.width / 2)
        const dx = x - rect.left - radius,
            dy = y - rect.top - rect.height / 2
        const length = Math.hypot(dx, dy)
        press.vector = length < radius * deadZone ? { x: 0, y: 0 } : unit(dx, dy)
        const offset = Math.min(length, radius * 0.63)
        press.target.style.setProperty("--knob", `translate(${press.vector.x * offset}px,${press.vector.y * offset}px)`)
    }
    end(stick: Stick, id: number) {
        const press = this.presses.get(stick)
        if (!press || press.id !== id) return
        this.presses.delete(stick)
        press.target.style.removeProperty("--knob")
        if (press.target.hasPointerCapture(id)) press.target.releasePointerCapture(id)
    }
    clear() {
        for (const [stick, p] of this.presses) this.end(stick, p.id)
    }
}

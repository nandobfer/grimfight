import { inside, obstructed } from "./AdventureGeometry"
import type { Point, Rect } from "./AdventureTypes"

export interface Interactive {
    id: number
    bounds: Rect
    label: string
    available(): boolean
    activate(): void
}
export const reach = 96
export class AdventureInteraction {
    visible?: (hero: Point, bounds: Rect) => boolean
    hovered?: Interactive
    near?: Interactive
    constructor(
        private elements: Interactive[],
        private walls: readonly Rect[],
    ) {}
    resolve(hero: Point, cursor?: Point, action?: "key" | Point) {
        this.hovered = this.near = undefined
        let distance = Infinity
        const pointer = typeof action === "object" ? action : cursor
        for (const item of this.elements) {
            if (!item.available()) continue
            const b = item.bounds
            if (this.visible && !this.visible(hero, b)) continue
            const hover = pointer && inside(pointer, b)
            if (hover) this.hovered = item
            const at = { x: Math.max(b.x, Math.min(hero.x, b.x + b.width)), y: Math.max(b.y, Math.min(hero.y, b.y + b.height)) }
            const d = Math.hypot(at.x - hero.x, at.y - hero.y)
            if (d > reach || this.walls.some((w) => w !== b && obstructed(hero, at, w))) continue
            if (hover || d < distance || (d === distance && item.id < (this.near?.id ?? Infinity))) {
                this.near = item
                distance = hover ? -1 : d
            }
        }
        if (action && this.near && (action === "key" || this.hovered === this.near)) {
            this.near.activate()
            this.near = this.hovered = undefined
        }
    }
}

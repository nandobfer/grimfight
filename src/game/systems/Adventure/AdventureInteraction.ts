import { inside, obstructed } from "./AdventureGeometry"
import type { Point, Rect } from "./AdventureTypes"

export interface Interactive {
    id: number
    bounds: Rect
    label: string
    available(): boolean
    activate(actor: Point): void
}
export const reach = 96
export class AdventureInteraction {
    visible?: (hero: Point, bounds: Rect) => boolean
    hovered?: Interactive
    near?: Interactive
    constructor(
        readonly elements: Interactive[],
        private walls: readonly Rect[],
    ) {}
    private distance(hero:Point,item:Interactive){
        const b=item.bounds
        const at={x:Math.max(b.x,Math.min(hero.x,b.x+b.width)),y:Math.max(b.y,Math.min(hero.y,b.y+b.height))}
        const d=Math.hypot(at.x-hero.x,at.y-hero.y)
        return d>reach||this.walls.some(w=>w!==b&&obstructed(hero,at,w))?Infinity:d
    }
    eligible(hero: Point, item: Interactive) {
        return item.available() && (!this.visible||this.visible(hero,item.bounds)) && this.distance(hero,item)<=reach
    }
    resolve(hero: Point, cursor?: Point, action?: "key" | Point, activate?: (target:Interactive)=>void) {
        this.hovered = this.near = undefined
        let distance = Infinity
        const pointer = typeof action === "object" ? action : cursor
        for (const item of this.elements) {
            if (!item.available()) continue
            const b = item.bounds
            if (this.visible && !this.visible(hero, b)) continue
            const hover = pointer && inside(pointer, b)
            if (hover) this.hovered = item
            const d=this.distance(hero,item)
            if (d > reach) continue
            if (hover || d < distance || (d === distance && item.id < (this.near?.id ?? Infinity))) {
                this.near = item
                distance = hover ? -1 : d
            }
        }
        if (action && this.near && (action === "key" || this.hovered === this.near)) {
            if(activate)activate(this.near)
            else this.near.activate(hero)
            this.near = this.hovered = undefined
        }
    }
}

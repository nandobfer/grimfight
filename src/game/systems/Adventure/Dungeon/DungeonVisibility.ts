import { clearLine, entryFraction } from "../AdventureGeometry"
import { training, type Point, type Rect } from "../AdventureTypes"
import { tile } from "./DungeonGenerator"
import type { DungeonGeometry } from "./DungeonGeometry"
import { distance } from "./DungeonNavigation"

export class DungeonVisibility {
    readonly visible: Uint8Array
    readonly exposedFace: Uint8Array
    readonly explored: Uint8Array
    readonly changes: number[] = []
    private current: number[] = []
    private source = { x: -Infinity, y: -Infinity }
    private geometry = -1
    revision = 0
    constructor(readonly geo: DungeonGeometry) {
        this.visible = new Uint8Array(geo.map.cells.length)
        this.exposedFace = new Uint8Array(this.visible.length)
        this.explored = new Uint8Array(this.visible.length)
    }
    sees(a: Point, b: Point) {
        return distance(a, b) <= training.sight && clearLine(a, b, this.geo)
    }
    door(a: Point, r: Rect) {
        const at = { x: Math.max(r.x, Math.min(a.x, r.x + r.width)), y: Math.max(r.y, Math.min(a.y, r.y + r.height)) }
        return (
            distance(a, at) <= training.sight && this.geo.nearby(a, at).every((w) => w === r || entryFraction(a, at, w) === Infinity)
        )
    }
    update(hero: Point) {
        const { geo, source, visible, current, changes } = this
        if (this.geometry === geo.revision && hero.x === source.x && hero.y === source.y) return
        source.x = hero.x
        source.y = hero.y
        this.geometry = geo.revision
        this.revision++
        for (const k of current) visible[k] = this.exposedFace[k] = 0
        current.length = 0
        const { width, height } = geo.map,
            r = training.sight
        const p = { x: 0, y: 0 }
        for (let y = Math.max(0, Math.floor((hero.y - r) / tile)); y < height && y * tile <= hero.y + r; y++)
            for (let x = Math.max(0, Math.floor((hero.x - r) / tile)); x < width && x * tile <= hero.x + r; x++) {
                p.x = (x + 0.5) * tile
                p.y = (y + 0.5) * tile
                if (distance(hero, p) > r) continue
                // Reveal the first solid cell itself, never the cell beyond its face.
                let seen = true
                let solid = false
                for (const w of geo.nearby(hero, p)) {
                    if (p.x > w.x && p.x < w.x + w.width && p.y > w.y && p.y < w.y + w.height) {
                        const hit = entryFraction(hero, p, w)
                        if (
                            Math.floor((hero.x + (p.x - hero.x) * (hit + 0.00001)) / tile) === x &&
                            Math.floor((hero.y + (p.y - hero.y) * (hit + 0.00001)) / tile) === y
                        ) {
                            solid = true
                            continue
                        }
                    }
                    if (entryFraction(hero, p, w) !== Infinity) {
                        seen = false
                        break
                    }
                }
                if (!seen) continue
                const k = y * width + x
                visible[k] = 1
                this.exposedFace[k] = Number(solid)
                current.push(k)
                if (!this.explored[k]) {
                    this.explored[k] = 1
                    changes.push(k)
                }
            }
    }
}

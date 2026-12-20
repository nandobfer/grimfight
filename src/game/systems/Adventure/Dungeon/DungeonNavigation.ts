import type { BodyExtents } from "../../Movement/ArenaBounds"
import { entryFraction } from "../AdventureGeometry"
import type { Point } from "../AdventureTypes"
import { tile, world } from "./DungeonGenerator"
import type { DungeonGeometry } from "./DungeonGeometry"

export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

export class DungeonNavigation {
    private queue: Int32Array
    private parent: Int32Array
    private offsets: number[]
    private centers: Point[]
    constructor(readonly geo: DungeonGeometry) {
        const { width, cells } = geo.map
        this.queue = new Int32Array(cells.length)
        this.parent = new Int32Array(cells.length)
        this.offsets = [1, -1, width, -width]
        this.centers = Array.from(cells, (_, i) => world({ x: i % width, y: Math.floor(i / width) }))
    }
    cell(p: Point) {
        return Math.floor(p.y / tile) * this.geo.map.width + Math.floor(p.x / tile)
    }
    private inside(p: Point) {
        return p.x >= 0 && p.y >= 0 && p.x < this.geo.floor.width && p.y < this.geo.floor.height
    }
    clear(a: Point, b: Point, e: BodyExtents) {
        // Sweep the entire footprint; touching parallel wall faces is legal in Arcade.
        const from = { x: a.x - e.left + 0.001, y: a.y - e.top + 0.001 },
            to = { x: b.x - e.left + 0.001, y: b.y - e.top + 0.001 }
        const walls = this.geo.nearby(
            { x: Math.min(from.x, to.x), y: Math.min(from.y, to.y) },
            { x: Math.max(a.x, b.x) + e.right, y: Math.max(a.y, b.y) + e.bottom },
        )
        for (const w of walls)
            if (entryFraction(from, to, w, e.left + e.right - 0.002, e.top + e.bottom - 0.002) !== Infinity) return false
        return true
    }
    route(a: Point, b: Point, e: BodyExtents, limit = Infinity) {
        const start = this.cell(a),
            goal = this.cell(b),
            { queue, parent, centers } = this
        if (!this.inside(a) || !this.inside(b) || !this.geo.map.cells[start])
            return { path: [], reached: false, revision: this.geo.revision }
        parent.fill(-1)
        parent[start] = queue[0] = start
        let best = start,
            closest = distance(centers[start], b),
            end = 1,
            depth = 0,
            boundary = 1
        for (let i = 0; i < end && parent[goal] === -1; i++) {
            if (i === boundary) {
                depth++
                boundary = end
            }
            if (depth >= limit) break
            const at = queue[i]
            for (const off of this.offsets) {
                const k = at + off
                if (parent[k] !== -1 || !this.geo.map.cells[k] || !this.clear(at === start ? a : centers[at], centers[k], e)) continue
                parent[k] = at
                queue[end++] = k
                const d = distance(centers[k], b)
                if (d < closest) {
                    best = k
                    closest = d
                }
            }
        }
        const connected = parent[goal] !== -1
        const path: Point[] = []
        for (let k = connected ? goal : best; k !== start; k = parent[k]) path.push(centers[k])
        path.reverse()
        const last = path[path.length - 1] ?? a
        const reached = connected && this.clear(last, b, e)
        if (reached && distance(last, b) > 1) path.push({ x: b.x, y: b.y })
        return { path, reached, revision: this.geo.revision }
    }
}

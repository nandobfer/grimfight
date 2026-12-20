import type { Point, Rect } from "../AdventureTypes"
import type { DungeonGeometry } from "./DungeonGeometry"
import { tile } from "./DungeonGenerator"
import { fogSize } from "./DungeonSurfaceMask"
const pixel = tile / fogSize
export class DungeonOcclusion {
    private blockers = new Set<Rect>()
    private scan: Int32Array
    readonly keys: number[] = []
    readonly floorView: Int32Array
    readonly face: Int32Array
    x = NaN
    y = NaN
    radius = 0
    generation = 0
    private revision = -1
    constructor(readonly geo: DungeonGeometry) {
        this.scan = new Int32Array(geo.map.width)
        this.floorView = new Int32Array(geo.map.cells.length * fogSize)
        this.face = new Int32Array(this.floorView.length)
    }
    // Intersect a horizontal row of sight rays with the closed slabs used by clearLine.
    // A wall projects one continuous shadow interval on that row, even across tile boundaries.
    update(hero: Point, radius: number) {
        const { width, height, cells } = this.geo.map
        const { scan, floorView, blockers } = this
        if (hero.x === this.x && hero.y === this.y && this.revision === this.geo.revision && radius === this.radius) return
        this.x = hero.x
        this.y = hero.y
        this.radius = radius
        this.revision = this.geo.revision
        this.generation++
        for (const k of this.keys) {
            floorView.fill(0, k * fogSize, (k + 1) * fogSize)
            this.face.fill(0, k * fogSize, (k + 1) * fogSize)
        }
        this.keys.length = 0
        const from = { x: hero.x - radius, y: hero.y - radius }
        const to = { x: hero.x + radius, y: hero.y + radius }
        blockers.clear()
        for (const w of this.geo.nearby(from, to)) blockers.add(w)
        const left = Math.max(0, Math.floor(from.x / tile)),
            right = Math.min(width, Math.ceil(to.x / tile))
        const top = Math.max(0, Math.floor(from.y / tile)),
            bottom = Math.min(height, Math.ceil(to.y / tile))
        for (let y = top; y < bottom; y++) {
            for (let row = 0; row < fogSize; row++) {
                const dy = y * tile + (row + 0.5) * pixel - hero.y
                if (Math.abs(dy) > radius) continue
                const span = Math.sqrt(radius * radius - dy * dy)
                scan.fill(-1, left, right)
                this.cover(left, right, -Infinity, hero.x - span)
                this.cover(left, right, hero.x + span, Infinity)
                for (const w of blockers) {
                    const low = w.y - hero.y,
                        high = low + w.height
                    if (low > Math.max(0, dy) || high < Math.min(0, dy)) continue
                    const near = dy > 0 ? Math.max(0, low / dy) : dy < 0 ? Math.max(0, high / dy) : 0
                    const far = dy > 0 ? Math.min(1, high / dy) : dy < 0 ? Math.min(1, low / dy) : 1
                    if (!far) continue
                    const a = w.x - hero.x,
                        b = a + w.width
                    this.cover(left, right, hero.x + a / (a < 0 ? near : far), hero.x + b / (b > 0 ? near : far))
                }
                for (let x = left; x < right; x++) {
                    const k = y * width + x
                    if (cells[k]) floorView[k * fogSize + row] |= scan[x]
                }
            }
        }
        // Project the visible samples immediately outside each solid edge onto its
        // front bevel. Never extend a ray into another solid tile or the rear lip.
        const depth = 26
        for (let y = top; y < bottom; y++)
            for (let x = left; x < right; x++) {
                const k = y * width + x,
                    base = k * fogSize
                this.keys.push(k)
                if (cells[k] && !this.geo.closedDoorAt(k)) continue
                const north = y > 0 && hero.y < y * tile ? floorView[base - width * fogSize - 1 + fogSize] : 0
                const south = y + 1 < height && hero.y > (y + 1) * tile ? floorView[base + width * fogSize] : 0
                for (let row = 0; row < fogSize; row++) {
                    const i = base + row
                    let bits = (row < depth ? north : 0) | (row >= fogSize - depth ? south : 0)
                    if (x && hero.x < x * tile && floorView[i - fogSize] < 0) bits |= -1 >>> (fogSize - depth)
                    if (x + 1 < width && hero.x > (x + 1) * tile && floorView[i + fogSize] & 1) bits |= -1 << (fogSize - depth)
                    if (!bits) continue
                    const dy = y * tile + (row + 0.5) * pixel - hero.y
                    if (Math.abs(dy) >= radius) continue
                    const span = Math.sqrt(radius * radius - dy * dy)
                    const a = Math.max(0, Math.ceil((hero.x - span) / pixel - 0.5) - x * fogSize)
                    const b = Math.min(31, Math.floor((hero.x + span) / pixel - 0.5) - x * fogSize)
                    if (a <= b) this.face[i] = bits & (-1 << a) & (-1 >>> (31 - b))
                }
            }
    }
    private cover(left: number, right: number, start: number, end: number) {
        const a = Math.max(left * fogSize, Math.ceil(start / pixel - 0.5))
        const b = Math.min(right * fogSize - 1, Math.floor(end / pixel - 0.5))
        if (a > b) return
        const first = a >>> 5,
            last = b >>> 5
        const mask = -1 << (a & 31),
            tail = -1 >>> (31 - (b & 31))
        if (first === last) this.scan[first] &= ~(mask & tail)
        else {
            this.scan[first] &= ~mask
            this.scan.fill(0, first + 1, last)
            this.scan[last] &= ~tail
        }
    }
}

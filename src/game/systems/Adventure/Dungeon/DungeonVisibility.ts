import { clearLine, entryFraction } from "../AdventureGeometry"
import { training, type Point, type Rect } from "../AdventureTypes"
import { tile } from "./DungeonGenerator"
import type { DungeonGeometry } from "./DungeonGeometry"
import { distance } from "./DungeonNavigation"

// One signed word per row of a tile, one bit per fog texel.
export const fogSize = 32
const pixel = tile / fogSize

export class DungeonVisibility {
    readonly visible: Uint8Array
    readonly exposedFace: Uint8Array
    readonly explored: Uint8Array
    readonly changes: number[] = []
    readonly floorView: Int32Array
    readonly floorMemory: Int32Array
    private blockers = new Set<Rect>()
    private scan: Int32Array
    private floors: number[] = []
    get visibleFloors() {
        return this.floors
    }
    private current: number[] = []
    private source = { x: -Infinity, y: -Infinity }
    private geometry = -1
    revision = 0
    constructor(readonly geo: DungeonGeometry, private readonly recordExploration = true) {
        this.visible = new Uint8Array(geo.map.cells.length)
        this.exposedFace = new Uint8Array(this.visible.length)
        this.explored = new Uint8Array(this.visible.length)
        this.floorView = new Int32Array(this.visible.length * fogSize)
        this.floorMemory = new Int32Array(this.floorView.length)
        this.scan = new Int32Array(geo.map.width)
    }
    clearMemory() {
        // Invalidate cached minimap cells even if the new snapshot omits them.
        for (let i = 0; i < this.explored.length; i++) if (this.explored[i]) this.changes.push(i)
        this.explored.fill(0)
        this.floorMemory.fill(0)
        this.revision++
    }
    sees(a: Point, b: Point) {
        return distance(a, b) <= training.sight && clearLine(a, b, this.geo)
    }
    door(a: Point, r: Rect) {
        const at = { x: Math.max(r.x, Math.min(a.x, r.x + r.width)), y: Math.max(r.y, Math.min(a.y, r.y + r.height)) }
        return distance(a, at) <= training.sight && this.geo.nearby(a, at).every((w) => w === r || entryFraction(a, at, w) === Infinity)
    }
    // D6 (19/12/2026): OR current masks before updating shared memory. A stationary
    // camera still needs a new revision when a distant ally moves or dies.
    private partyKey = ""
    update(hero: Point, party?: readonly Point[]) {
        const { geo, source, visible, current } = this
        const key = party?.map((p) => `${p.x},${p.y}`).join(";") ?? ""
        if (this.geometry === geo.revision && hero.x === source.x && hero.y === source.y && key === this.partyKey) return
        this.partyKey = key
        source.x = hero.x
        source.y = hero.y
        this.geometry = geo.revision
        this.revision++
        for (const k of current) visible[k] = this.exposedFace[k] = 0
        current.length = 0
        for (const k of this.floors) this.floorView.fill(0, k * fogSize, (k + 1) * fogSize)
        this.floors.length = 0
        if (party) for (const p of party) this.observe(p)
        else this.observe(hero)
    }
    private observe(hero: Point) {
        const { geo, visible, current, changes } = this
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
                this.exposedFace[k] |= Number(solid)
                if (this.recordExploration && solid && geo.map.cells[k]) this.floorMemory.fill(-1, k * fogSize, (k + 1) * fogSize)
                current.push(k)
                if (this.recordExploration && solid && !this.explored[k]) {
                    this.explored[k] = 1
                    changes.push(k)
                }
            }
        this.discoverFloor(hero, r)
    }

    // Intersect a horizontal row of sight rays with the closed slabs used by clearLine.
    // A wall projects one continuous shadow interval on that row, even across tile boundaries.
    private discoverFloor(hero: Point, radius: number) {
        const { width, height, cells } = this.geo.map
        const { scan, floorView, floorMemory, floors, blockers } = this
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
            for (let x = left; x < right; x++) {
                const k = y * width + x
                if (!cells[k]) continue
                let seen = 0,
                    added = 0
                for (let i = k * fogSize; i < (k + 1) * fogSize; i++) {
                    seen |= floorView[i]
                    if (!this.recordExploration) continue
                    added |= floorView[i] & ~floorMemory[i]
                    floorMemory[i] |= floorView[i]
                }
                if (seen) floors.push(k)
                if (added) {
                    this.explored[k] = 1
                    this.changes.push(k)
                }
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

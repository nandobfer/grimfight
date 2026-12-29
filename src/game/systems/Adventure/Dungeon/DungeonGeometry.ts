import { AdventureInteraction } from "../AdventureInteraction"
import type { Point, Rect } from "../AdventureTypes"
import { tile, type DungeonLayout, type Door } from "./DungeonGenerator"

export const openingMs = 300
export class DungeonDoor {
    onOpen?:()=>void
    elapsed = -1
    constructor(readonly bounds: Door) {}
    get id() {
        return this.bounds.id
    }
    get label() {
        return this.bounds.gate ? "Enfrentar o chefe" : "Abrir porta"
    }
    get verb(): 'Enfrentar' | 'Abrir' {
        return this.bounds.gate ? 'Enfrentar' : 'Abrir'
    }
    get open() {
        return this.elapsed >= openingMs
    }
    get frame() {
        return (
            (this.bounds.gate ? "gate" : "door") +
            Math.max(0, Math.floor((this.elapsed * 5) / openingMs)) +
            (this.bounds.width === tile ? "v" : "")
        )
    }
    available() {
        return this.elapsed < 0
    }
    activate() {
        if(!this.available())return
        this.elapsed = 0
        this.onOpen?.()
    }
}

export class DungeonGeometry {
    revision = 0
    readonly walls: Rect[] = []
    readonly doors: DungeonDoor[]
    private readonly doorTiles = new Map<number, DungeonDoor>()
    closedDoorAt(index: number) {
        const door = this.doorTiles.get(index)
        return door?.open ? undefined : door
    }
    readonly interaction: AdventureInteraction
    readonly floor: Rect
    private buckets = new Map<number, Rect[]>()
    private scratch: Rect[] = []
    constructor(readonly map: DungeonLayout) {
        this.floor = { x: 0, y: 0, width: map.width * tile, height: map.height * tile }
        for (let y = 0; y < map.height; y++)
            for (let x = 0; x < map.width;) {
                if (map.free(x, y)) {
                    x++
                    continue
                }
                const start = x
                while (x < map.width && !map.free(x, y)) x++
                this.walls.push({ x: start * tile, y: y * tile, width: (x - start) * tile, height: tile })
            }
        this.doors = map.doors.map((b) => new DungeonDoor(b))
        for (const door of this.doors) {
            const r = door.bounds
            for (let y = r.y; y < r.y + r.height; y += tile)
                for (let x = r.x; x < r.x + r.width; x += tile) this.doorTiles.set((y / tile) * map.width + x / tile, door)
        }
        this.walls.push(...map.doors)
        this.interaction = new AdventureInteraction([...this.doors], this.walls)
        this.index()
    }
    private index() {
        this.buckets.clear()
        for (const r of this.walls)
            this.visit(r, { x: r.x + r.width, y: r.y + r.height }, (key) => {
                const list = this.buckets.get(key) ?? []
                list.push(r)
                this.buckets.set(key, list)
            })
    }
    private visit(a: Point, b: Point, fn: (key: number) => void) {
        const size = tile * 4
        for (let j = Math.floor(Math.min(a.y, b.y) / size); j <= Math.max(a.y, b.y) / size; j++)
            for (let i = Math.floor(Math.min(a.x, b.x) / size); i <= Math.max(a.x, b.x) / size; i++) fn(j * 256 + i)
    }
    // Borrowed for one synchronous LOS or sweep query only.
    nearby(a: Point, b: Point) {
        this.scratch.length = 0
        this.visit(a, b, (key) => {
            const list = this.buckets.get(key)
            if (list) this.scratch.push(...list)
        })
        return this.scratch
    }
    restoreBody?: (r: Rect) => void
    close(d: DungeonDoor) {
        if (!d.open || d.bounds.gate) return
        d.elapsed = -1
        this.walls.push(d.bounds)
        this.index()
        this.revision++
        this.restoreBody?.(d.bounds)
    }
    applyDoors(elapsed: readonly number[], release: (r: Rect) => void, live=false) {
        this.doors.forEach((d, i) => {
            const n = elapsed[i]
            if (n === -1 && d.open) this.close(d)
            if (!d.open && Number.isFinite(n) && n >= 0) {
                if(live)d.activate()
                this.advance(d, n, release)
            }
        })
    }
    private advance(d: DungeonDoor, elapsed: number, release: (r: Rect) => void) {
        d.elapsed = Math.min(openingMs, Math.max(d.elapsed, elapsed))
        if (!d.open) return
        this.walls.splice(this.walls.indexOf(d.bounds), 1)
        this.index()
        this.revision++
        release(d.bounds)
    }
    tick(delta: number, release: (r: Rect) => void) {
        for (const d of this.doors)
            if (!d.available() && !d.open) {
                this.advance(d, d.elapsed + delta, release)
            }
    }
}

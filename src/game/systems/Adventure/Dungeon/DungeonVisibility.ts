import { clearLine, entryFraction } from "../AdventureGeometry"
import { training, type Point, type Rect } from "../AdventureTypes"
import { tile } from "./DungeonGenerator"
import type { DungeonGeometry } from "./DungeonGeometry"
import { distance } from "./DungeonNavigation"

// One signed word per row of a tile, one bit per fog texel.
import { DungeonOcclusion } from "./DungeonOcclusion"
import { fogSize, mergeSurface,packSurface } from "./DungeonSurfaceMask"
export { fogSize }

export class DungeonVisibility {
    readonly visible: Uint8Array
    readonly exposedFace: Uint8Array
    readonly explored: Uint8Array
    readonly changes: number[] = []
    readonly floorView: Int32Array
    readonly floorMemory: Int32Array
    readonly faceView: Int32Array
    readonly faceMemory: Int32Array
    readonly sources = new Map<Point, DungeonOcclusion>()
    private faces: number[] = []
    private floors: number[] = []
    get visibleFloors() {
        return this.floors
    }
    private current: number[] = []
    private source = { x: -Infinity, y: -Infinity }
    private geometry = -1
    revision = 0
    constructor(
        readonly geo: DungeonGeometry,
        private readonly recordExploration = true,
    ) {
        this.visible = new Uint8Array(geo.map.cells.length)
        this.exposedFace = new Uint8Array(this.visible.length)
        this.explored = new Uint8Array(this.visible.length)
        this.floorView = new Int32Array(this.visible.length * fogSize)
        this.floorMemory = new Int32Array(this.floorView.length)
        this.faceView = new Int32Array(this.floorView.length)
        this.faceMemory = new Int32Array(this.floorView.length)
    }
    clearMemory() {
        this.packed.clear()
        // Invalidate cached minimap cells even if the new snapshot omits them.
        for (let i = 0; i < this.explored.length; i++) if (this.explored[i]) this.changes.push(i)
        this.explored.fill(0)
        this.floorMemory.fill(0)
        this.faceMemory.fill(0)
        this.geometry = -1
        this.revision++
    }
    private readonly packed=new Map<number,number[]>()
    snapshot(){
        for(let k=0;k<this.explored.length;k++)if(this.explored[k]&&!this.packed.has(k))
            this.packed.set(k,packSurface(k,this.floorMemory,this.faceMemory))
        return [...this.packed.values()]
    }
    resume(rows:number[][]){
        this.clearMemory()
        for(const row of rows){
            const k=row[0]
            this.explored[k]=1
            let index=0
            for(let i=1;i<row.length;i+=2)for(let n=0;n<row[i];n++,index++){
                const dest=index<fogSize?this.floorMemory:this.faceMemory
                dest[k*fogSize+index%fogSize]=row[i+1]
            }
            this.changes.push(k)
        }
    }
    sees(a: Point, b: Point, surface = false) {
        // A surface may be the first obstruction, but only at the exact end of the ray.
        return distance(a, b) <= training.sight &&
            (surface ? this.geo.nearby(a, b).every(w => entryFraction(a, b, w) >= 1) : clearLine(a, b, this.geo))
    }
    door(a: Point, r: Rect) {
        const at = { x: Math.max(r.x, Math.min(a.x, r.x + r.width)), y: Math.max(r.y, Math.min(a.y, r.y + r.height)) }
        return (
            distance(a, at) <= training.sight && this.geo.nearby(a, at).every((w) => w === r || entryFraction(a, at, w) === Infinity)
        )
    }
    // D6 (19/12/2026): OR current masks before updating shared memory. A stationary
    // camera still needs a new revision when a distant ally moves or dies.
    private partyKey = ""
    update(hero: Point, party?: readonly Point[]) {
        const { geo, source, visible, current } = this
        const key = party?.map((p) => `${p.x},${p.y}`).join(";") ?? "solo"
        if (
            this.geometry === geo.revision &&
            hero.x === source.x &&
            hero.y === source.y &&
            key === this.partyKey &&
            (party ? party.every((p) => this.sources.has(p)) : this.sources.has(hero))
        )
            return
        this.partyKey = key
        source.x = hero.x
        source.y = hero.y
        this.geometry = geo.revision
        this.revision++
        for (const p of this.sources.keys()) if (party ? !party.includes(p) : hero !== p) this.sources.delete(p)
        for (const k of this.faces) {
            this.faceView.fill(0, k * fogSize, (k + 1) * fogSize)
            this.exposedFace[k] = 0
        }
        this.faces.length = 0
        for (const k of current) visible[k] = 0
        current.length = 0
        for (const k of this.floors) this.floorView.fill(0, k * fogSize, (k + 1) * fogSize)
        this.floors.length = 0
        if (party) for (const p of party) this.observe(p)
        else this.observe(hero)
    }
    private observe(hero: Point) {
        const { geo, visible, current } = this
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

                for (const w of geo.nearby(hero, p)) {
                    if (p.x > w.x && p.x < w.x + w.width && p.y > w.y && p.y < w.y + w.height) {
                        const hit = entryFraction(hero, p, w)
                        if (
                            Math.floor((hero.x + (p.x - hero.x) * (hit + 0.00001)) / tile) === x &&
                            Math.floor((hero.y + (p.y - hero.y) * (hit + 0.00001)) / tile) === y
                        ) {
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
                current.push(k)
            }
        let source = this.sources.get(hero)
        if (!source) this.sources.set(hero, (source = new DungeonOcclusion(geo)))
        source.update(hero, r)
        for (const k of source.keys) {
            const floor = mergeSurface(k, source.floorView, this.floorView, this.recordExploration ? this.floorMemory : undefined)
            const face = mergeSurface(k, source.face, this.faceView, this.recordExploration ? this.faceMemory : undefined)
            if (floor & 1) this.floors.push(k)
            if (face & 1) {
                this.faces.push(k)
                this.exposedFace[k] = 1
            }
            if ((floor | face) & 2) {
                this.packed.delete(k)
                this.explored[k] = 1
                this.changes.push(k)
            }
        }
    }
}

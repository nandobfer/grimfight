/**
 * Uniform spatial hash for proximity queries (Phaser-free).
 *
 * Items are bucketed by the position they had when inserted; queries visit every
 * cell touched by the query circle (widened by a caller margin for items that may
 * have moved since the last rebuild) and filter candidates with their live position
 * using squared distances. Buckets and the key list are reused across rebuilds, so a
 * steady-state rebuild + query cycle allocates nothing.
 */

export interface SpatialPoint {
    x: number
    y: number
}

export interface SpatialHashStats {
    /** Rebuilds (clear + inserts) since the stats were created. */
    rebuilds: number
    /** Queries answered. */
    queries: number
    /** Items read from visited buckets (each one is a distance check). */
    candidates: number
    /** Items returned by queries. */
    matches: number
    /** Bucket arrays created (only when a cell is touched for the first time). */
    bucketsCreated: number
}

/** Cell coordinates are offset so negative positions still produce positive keys. */
const KEY_OFFSET = 1 << 15
const KEY_STRIDE = 1 << 16

export function spatialCellKey(cx: number, cy: number): number {
    return (cx + KEY_OFFSET) * KEY_STRIDE + (cy + KEY_OFFSET)
}

export class SpatialHash<T extends SpatialPoint> {
    readonly cellSize: number
    readonly stats: SpatialHashStats = { rebuilds: 0, queries: 0, candidates: 0, matches: 0, bucketsCreated: 0 }

    private readonly buckets = new Map<number, T[]>()
    /** Keys of the buckets that hold items since the last clear. */
    private readonly usedKeys: number[] = []
    private itemCount = 0
    private largestRadius = 0

    constructor(cellSize: number) {
        if (!Number.isFinite(cellSize) || cellSize <= 0) throw new Error(`invalid cell size: ${cellSize}`)
        this.cellSize = cellSize
    }

    get size(): number {
        return this.itemCount
    }

    /** Largest radius passed to `insert` since the last clear. */
    get maxRadius(): number {
        return this.largestRadius
    }

    /** Number of bucket arrays kept for reuse (grows only with newly touched cells). */
    get bucketPoolSize(): number {
        return this.buckets.size
    }

    clear(): void {
        for (let index = 0; index < this.usedKeys.length; index++) {
            const bucket = this.buckets.get(this.usedKeys[index])
            if (bucket) bucket.length = 0
        }
        this.usedKeys.length = 0
        this.itemCount = 0
        this.largestRadius = 0
    }

    /** Clear and insert every item yielded by `forEach`. */
    rebuild(forEach: (insert: (item: T, radius?: number) => void) => void): void {
        this.clear()
        forEach(this.insertItem)
        this.stats.rebuilds += 1
    }

    insert(item: T, radius = 0): void {
        const cx = Math.floor(item.x / this.cellSize)
        const cy = Math.floor(item.y / this.cellSize)
        const key = spatialCellKey(cx, cy)

        let bucket = this.buckets.get(key)
        if (!bucket) {
            bucket = []
            this.buckets.set(key, bucket)
            this.stats.bucketsCreated += 1
        }
        if (bucket.length === 0) this.usedKeys.push(key)
        bucket.push(item)

        this.itemCount += 1
        if (radius > this.largestRadius) this.largestRadius = radius
    }

    private readonly insertItem = (item: T, radius?: number) => this.insert(item, radius)

    /**
     * Writes into `out` (cleared first) every item whose live center is within
     * `radius` of (x, y). `margin` widens only the visited cells, for items that
     * moved after being inserted. `accept` filters candidates before the distance test.
     */
    queryCircle(x: number, y: number, radius: number, out: T[], margin = 0, accept?: (item: T) => boolean): T[] {
        out.length = 0
        this.stats.queries += 1
        if (this.itemCount === 0) return out

        const reach = radius + margin
        const minCx = Math.floor((x - reach) / this.cellSize)
        const maxCx = Math.floor((x + reach) / this.cellSize)
        const minCy = Math.floor((y - reach) / this.cellSize)
        const maxCy = Math.floor((y + reach) / this.cellSize)
        const radiusSq = radius * radius

        for (let cx = minCx; cx <= maxCx; cx++) {
            for (let cy = minCy; cy <= maxCy; cy++) {
                const bucket = this.buckets.get(spatialCellKey(cx, cy))
                if (!bucket || bucket.length === 0) continue

                for (let index = 0; index < bucket.length; index++) {
                    const item = bucket[index]
                    this.stats.candidates += 1
                    if (accept && !accept(item)) continue
                    const dx = item.x - x
                    const dy = item.y - y
                    if (dx * dx + dy * dy <= radiusSq) {
                        out.push(item)
                        this.stats.matches += 1
                    }
                }
            }
        }

        return out
    }
}

import { describe, expect, it } from "vitest"
import { SpatialHash } from "../../src/game/tools/SpatialHash"
import { RNG } from "../../src/game/tools/RNG"

interface Point {
    id: number
    x: number
    y: number
}

const CELL = 64

function bruteForce(points: Point[], x: number, y: number, radius: number) {
    return points.filter((point) => (point.x - x) ** 2 + (point.y - y) ** 2 <= radius * radius).map((point) => point.id).sort((a, b) => a - b)
}

function ids(found: Point[]) {
    return found.map((point) => point.id).sort((a, b) => a - b)
}

function rebuildWith(hash: SpatialHash<Point>, points: Point[]) {
    hash.rebuild((insert) => {
        for (const point of points) insert(point)
    })
}

describe("SpatialHash", () => {
    it("returns exactly the points a brute-force scan finds, across cells and negative coordinates", () => {
        const rng = new RNG(1234)
        const hash = new SpatialHash<Point>(CELL)
        const out: Point[] = []

        for (let round = 0; round < 25; round++) {
            const points: Point[] = Array.from({ length: 80 }, (_, id) => ({ id, x: (rng.next() - 0.3) * 900, y: (rng.next() - 0.3) * 600 }))
            rebuildWith(hash, points)

            for (let query = 0; query < 30; query++) {
                const x = (rng.next() - 0.3) * 900
                const y = (rng.next() - 0.3) * 600
                const radius = rng.next() * 250
                expect(ids(hash.queryCircle(x, y, radius, out))).toEqual(bruteForce(points, x, y, radius))
            }
        }
    })

    it("finds neighbors right across a cell border", () => {
        const hash = new SpatialHash<Point>(CELL)
        const a = { id: 1, x: CELL - 0.1, y: 10 }
        const b = { id: 2, x: CELL + 0.1, y: 10 }
        rebuildWith(hash, [a, b])

        expect(ids(hash.queryCircle(a.x, a.y, 1, []))).toEqual([1, 2])
        expect(ids(hash.queryCircle(-0.1, -0.1, 1, []))).toEqual([])
    })

    it("rebuilding drops every point of the previous build", () => {
        const hash = new SpatialHash<Point>(CELL)
        rebuildWith(hash, [{ id: 1, x: 10, y: 10 }])
        rebuildWith(hash, [{ id: 2, x: 500, y: 500 }])

        expect(hash.queryCircle(10, 10, 50, [])).toEqual([])
        expect(ids(hash.queryCircle(500, 500, 1, []))).toEqual([2])
        expect(hash.size).toBe(1)

        hash.clear()
        expect(hash.size).toBe(0)
        expect(hash.queryCircle(500, 500, 1, [])).toEqual([])
    })

    it("reuses the output array and its buckets once every cell has been touched", () => {
        const hash = new SpatialHash<Point>(CELL)
        const points = Array.from({ length: 40 }, (_, id) => ({ id, x: (id % 8) * 50, y: Math.floor(id / 8) * 50 }))
        const out: Point[] = [{ id: -1, x: 0, y: 0 }]

        rebuildWith(hash, points)
        const pool = hash.bucketPoolSize
        const created = hash.stats.bucketsCreated

        for (let round = 0; round < 10; round++) {
            rebuildWith(hash, points)
            expect(hash.queryCircle(100, 100, 120, out)).toBe(out)
        }

        expect(out.some((point) => point.id === -1)).toBe(false)
        expect(hash.bucketPoolSize).toBe(pool)
        expect(hash.stats.bucketsCreated).toBe(created)
    })

    it("counts every candidate it examines and every match it returns", () => {
        const hash = new SpatialHash<Point>(CELL)
        const points = [
            { id: 1, x: 10, y: 10 },
            { id: 2, x: 20, y: 10 },
            { id: 3, x: 1000, y: 1000 },
        ]
        rebuildWith(hash, points)
        const before = { ...hash.stats }

        const found = hash.queryCircle(15, 10, 6, [])

        expect(hash.stats.queries - before.queries).toBe(1)
        expect(hash.stats.candidates - before.candidates).toBe(2)
        expect(hash.stats.matches - before.matches).toBe(found.length)
        expect(hash.stats.rebuilds).toBe(1)
    })

    it("filters by live position and only reaches moved points within the margin", () => {
        const hash = new SpatialHash<Point>(CELL)
        const moving = { id: 1, x: 10, y: 10 }
        rebuildWith(hash, [moving])
        moving.x = 140

        // bucketed at its old cell: the margin decides whether that cell is visited
        expect(hash.queryCircle(200, 10, 70, [], 0)).toEqual([])
        expect(ids(hash.queryCircle(200, 10, 70, [], 140))).toEqual([1])
        // live position is far from the old spot
        expect(hash.queryCircle(10, 10, 20, [], 200)).toEqual([])
    })

    it("tracks the largest inserted radius and skips rejected candidates", () => {
        const hash = new SpatialHash<Point & { skip?: boolean }>(CELL)
        hash.insert({ id: 1, x: 0, y: 0 }, 12)
        hash.insert({ id: 2, x: 5, y: 0, skip: true }, 30)
        expect(hash.maxRadius).toBe(30)
        expect(hash.queryCircle(0, 0, 10, [], 0, (point) => !point.skip).map((point) => point.id)).toEqual([1])
    })
})

import type { Point, Rect } from "./AdventureTypes"
import { humanLimit } from './Party/PartyLimits'

export function entryPosition(entry: Point, slot: number, tile: number): Point {
    if (!Number.isInteger(slot) || slot < 1 || slot > humanLimit) throw Error('Assento inválido')
    return { x: entry.x + (slot === 2 ? -tile : slot === 3 ? tile : 0), y: entry.y + (slot === 4 ? tile : 0) }
}

export function inside(p: Point, r: Rect) {
    return p.x >= r.x && p.x <= r.x + r.width && p.y >= r.y && p.y <= r.y + r.height
}

// Clip the segment against both closed slabs. A single corner contact blocks sight.
export function entryFraction(a: Point, b: Point, wall: Rect, width = 0, height = 0) {
    let enter = 0,
        exit = 1
    for (const axis of axes) {
        const delta = b[axis] - a[axis]
        const high = wall[axis] - a[axis] + (axis === "x" ? wall.width : wall.height),
            low = wall[axis] - a[axis] - (axis === "x" ? width : height)
        if (!delta) {
            if (low > 0 || high < 0) return Infinity
        } else {
            enter = Math.max(enter, Math.min(low / delta, high / delta))
            exit = Math.min(exit, Math.max(low / delta, high / delta))
        }
        if (enter > exit) return Infinity
    }
    return enter
}
const axes = ["x", "y"] as const

export function obstructed(a: Point, b: Point, wall: Rect) {
    return entryFraction(a, b, wall) !== Infinity
}

export type Obstacles = readonly Rect[] | { nearby(a: Point, b: Point): readonly Rect[] }
export function clearLine(a: Point, b: Point, walls: Obstacles) {
    return !("nearby" in walls ? walls.nearby(a, b) : walls).some((w) => obstructed(a, b, w))
}

export function freeSpawn(body: Rect, bounds: Rect, walls: readonly Rect[]) {
    return (
        inside(body, bounds) &&
        inside({ x: body.x + body.width, y: body.y + body.height }, bounds) &&
        !walls.some(
            (w) => body.x < w.x + w.width && body.x + body.width > w.x && body.y < w.y + w.height && body.y + body.height > w.y,
        )
    )
}

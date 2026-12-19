import type { Point, Rect } from "./AdventureTypes"

export function inside(p: Point, r: Rect) {
    return p.x >= r.x && p.x <= r.x + r.width && p.y >= r.y && p.y <= r.y + r.height
}

// Clip the segment against both closed slabs. A single corner contact blocks sight.
export function obstructed(a: Point, b: Point, wall: Rect) {
    let enter = 0,
        exit = 1
    for (const axis of axes) {
        const delta = b[axis] - a[axis]
        const low = wall[axis] - a[axis],
            high = low + (axis === "x" ? wall.width : wall.height)
        if (!delta) {
            if (low > 0 || high < 0) return false
        } else {
            enter = Math.max(enter, Math.min(low / delta, high / delta))
            exit = Math.min(exit, Math.max(low / delta, high / delta))
        }
        if (enter > exit) return false
    }
    return true
}
const axes = ["x", "y"] as const

export function clearLine(a: Point, b: Point, walls: readonly Rect[]) {
    return !walls.some((w) => obstructed(a, b, w))
}

export function freeSpawn(body: Rect, bounds: Rect, walls: readonly Rect[]) {
    return (
        inside(body, bounds) &&
        inside({ x: body.x + body.width, y: body.y + body.height }, bounds) &&
        !walls.some((w) => body.x < w.x + w.width && body.x + body.width > w.x && body.y < w.y + w.height && body.y + body.height > w.y)
    )
}

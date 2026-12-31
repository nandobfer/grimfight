import type { Point, Rect } from "../Adventure/AdventureTypes"

type Health = { health: number; maxHealth: number }
export function lowestHealthRatioTarget<T extends Health>(units: readonly T[], eligible: (unit: T) => boolean) {
    let best: T | undefined
    for (const u of units) {
        if (u.health > 0 && u.maxHealth > 0 && (!best || u.health * best.maxHealth < best.health * u.maxHealth) && eligible(u))
            best = u
    }
    return best
}

export function lifeTideSpawnPoint(r: Rect, roll: number, margin: number): Point {
    const { x, y, width: w, height: h } = r
    const d = roll * 2 * (w + h)
    if (d < w) return { x: x + d, y: y - margin }
    if (d < w + h) return { x: x + w + margin, y: y + d - w }
    if (d < 2 * w + h) return { x: x + 2 * w + h - d, y: y + h + margin }
    return { x: x - margin, y: y + 2 * (w + h) - d }
}

export const lifeTideNextSide = (done: number) => done % 2 === 0

export function advanceLifeTide(p: Point, to: Point, speed: number, ms: number, minimumLeft: number) {
    const dx = to.x - p.x,
        dy = to.y - p.y,
        d = Math.hypot(dx, dy)
    const portion = ms / Math.max(ms, minimumLeft, (1000 * d) / speed)
    return { x: p.x + dx * portion, y: p.y + dy * portion, angle: Math.atan2(dy, dx), arrived: portion >= 1 }
}

export function lifeTidePushDestination(p: Point, angle: number, length: number, free: (p: Point) => boolean) {
    let last: Point | undefined
    for (let i = 1; i <= length; i++) {
        const next = { x: p.x + Math.cos(angle) * i, y: p.y + Math.sin(angle) * i }
        if (!free(next)) break
        last = next
    }
    return last
}

export type Region = Rect & { cells?: number[] }
export function cellAt(p: Point, size: number, width: number) {
    return Math.floor(p.x / size) + Math.floor(p.y / size) * width
}
export function contains(r: Rect, p: Point) {
    return p.x >= r.x && p.x < r.x + r.width && p.y >= r.y && p.y < r.y + r.height
}

/** Room boundaries stop the flood even through open doors. */
export function lifeTideRegion(
    p: Point,
    rooms: readonly { area: Rect }[],
    size: number,
    width: number,
    reach: number,
    open: (x: number, y: number) => boolean,
): Region {
    const start = { x: Math.floor(p.x / size), y: Math.floor(p.y / size) }
    const room = rooms.find((r) => contains(r.area, start))
    if (room) {
        const { x, y, width, height } = room.area
        return { x: x * size, y: y * size, width: width * size, height: height * size }
    }
    const queue = [start],
        seen = new Set([cellAt(p, size, width)])
    let left = start.x,
        right = left,
        top = start.y,
        bottom = top
    for (const c of queue)
        for (const [dx, dy] of [
            [0, 1],
            [0, -1],
            [-1, 0],
            [1, 0],
        ]) {
            const x = c.x + dx,
                y = c.y + dy,
                key = x + y * width
            if (
                seen.has(key) ||
                Math.hypot(x - start.x, y - start.y) * size > reach ||
                !open(x, y) ||
                rooms.some((r) => contains(r.area, { x, y }))
            )
                continue
            seen.add(key)
            queue.push({ x, y })
            left = Math.min(left, x)
            right = Math.max(right, x)
            top = Math.min(top, y)
            bottom = Math.max(bottom, y)
        }
    return { x: left * size, y: top * size, width: (right - left + 1) * size, height: (bottom - top + 1) * size, cells: [...seen] }
}

import type { Creature } from "../../creature/Creature"
import { bodyExtentsOf, type BodyExtents, type ArenaBounds } from "../Movement/ArenaBounds"
import { entryFraction, type Obstacles } from "../Adventure/AdventureGeometry"
import type { Point, Rect } from "../Adventure/AdventureTypes"
import type { DungeonGeometry } from "../Adventure/Dungeon/DungeonGeometry"

export const radius = (r: number) => ({ left: r, right: r, top: r, bottom: r })
export function bounds(u: Creature) {
    const e = bodyExtentsOf(u)
    return Number.isFinite(e.left + e.top + e.right + e.bottom) ? e : radius(12)
}
export function touches(a: Point, b: Point, u: Creature, r: number) {
    const e = bounds(u)
    return (
        entryFraction(a, b, {
            x: u.x - e.left - r,
            y: u.y - e.top - r,
            width: e.left + e.right + 2 * r,
            height: e.top + e.bottom + 2 * r,
        }) <= 1
    )
}
export class Battlefield {
    constructor(
        readonly arena?: ArenaBounds,
        readonly walls?: Obstacles,
    ) {}
    static of(u: Creature) {
        return new Battlefield(u.control ? undefined : u.scene.arenaBounds, u.control?.obstacles)
    }
    contains(p: Point) {
        const floor = (this.walls as DungeonGeometry | undefined)?.floor
        return !floor || (p.x >= floor.x && p.y >= floor.y && p.x < floor.x + floor.width && p.y < floor.y + floor.height)
    }
    sweep(a: Point, b: Point, e: BodyExtents) {
        const dx = b.x - a.x,
            dy = b.y - a.y
        let t = 1,
            solid = false
        const clip = (f: number, wall: boolean) => {
            if (f >= 0 && f <= t) {
                solid = wall || (f === t && solid)
                t = f
            }
        }
        const box = this.arena
        if (box) {
            if (dx) clip(((dx > 0 ? box.right - e.right : box.left + e.left) - a.x) / dx, true)
            if (dy) clip(((dy > 0 ? box.bottom - e.bottom : box.top + e.top) - a.y) / dy, true)
        }
        const walls = this.walls
        if (walls) {
            const from = { x: a.x - e.left, y: a.y - e.top },
                to = { x: b.x - e.left, y: b.y - e.top },
                w = e.left + e.right,
                h = e.top + e.bottom
            const near =
                "nearby" in walls
                    ? walls.nearby(
                          { x: Math.min(from.x, to.x), y: Math.min(from.y, to.y) },
                          { x: Math.max(from.x, to.x) + w, y: Math.max(from.y, to.y) + h },
                      )
                    : walls
            for (const r of near) {
                // Sliding along, or leaving, a face is not a collision.
                if (
                    (from.x + w <= r.x && dx <= 0) ||
                    (from.x >= r.x + r.width && dx >= 0) ||
                    (from.y + h <= r.y && dy <= 0) ||
                    (from.y >= r.y + r.height && dy >= 0)
                )
                    continue
                const f = entryFraction(from, to, r, w, h)
                if (f <= t) clip(f, this.solid(r, from.x + dx * f, w, dx))
            }
        }
        return { x: a.x + dx * t, y: a.y + dy * t, solid, t }
    }
    private solid(r: Rect, left: number, width: number, dx: number) {
        const map = (this.walls as DungeonGeometry)?.map
        if ("id" in r) return false
        if (!map || !map.channels) return true
        const tile = r.height
        // At first contact include a corner exactly on a seam only on the leading edge.
        // A parallel or receding edge cannot enter the adjacent cell.
        const row = Math.floor(r.y / tile)
        const right = left + width
        const start = r.x / tile, end = (r.x + r.width) / tile - 1
        const first = Math.max(start, Math.min(end, dx < 0 ? Math.ceil(left / tile) - 1 : Math.floor(left / tile)))
        const last = Math.min(end, Math.max(start, dx > 0 ? Math.floor(right / tile) : Math.ceil(right / tile) - 1))
        for (let col = first; col <= last; col++) {
            if (!map.channels.has(row * map.width + col)) return true
        }
        return false
    }
}

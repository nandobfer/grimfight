import type { Creature } from "../../../creature/Creature"
import type { Point } from "../AdventureTypes"
import { tile } from "../Dungeon/DungeonGenerator"
import { calculateSniperGridDistance } from "../../Traits/formulas/SniperTraitFormulas"

export function dungeonCell(p: Point) {
    return { col: Math.floor(p.x / tile), row: Math.floor(p.y / tile) }
}
export function adjacent(a: Point, b: Point) {
    return calculateSniperGridDistance(dungeonCell(a), dungeonCell(b)) <= 1
}
export function canReach(u: Creature, t: Creature) {
    return !u.control || (u.control.local?.(t) !== false && Math.hypot(t.x - u.x, t.y - u.y) <= u.calculateAttackRange())
}
export function accessiblePoint(a: Point, b: Point, clear: (a: Point, b: Point) => boolean) {
    if (clear(a, b)) return b
    let lo = 0,
        hi = 1
    const point = (k: number) => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k })
    for (let i = 0; i < 12; i++) {
        const mid = (lo + hi) / 2
        if (clear(a, point(mid))) lo = mid
        else hi = mid
    }
    return point(lo)
}

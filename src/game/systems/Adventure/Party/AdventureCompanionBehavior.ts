import type { BodyExtents } from "../../Movement/ArenaBounds"
import type { Point } from "../AdventureTypes"
import { tile } from "../Dungeon/DungeonGenerator"
import { distance, type DungeonNavigation } from "../Dungeon/DungeonNavigation"

export function chooseLeader<T extends Point>(
    unit: Point,
    original: T | undefined,
    current: T | undefined,
    live: T[],
    nav: DungeonNavigation,
    e: BodyExtents,
) {
    if (current && live.includes(current)) {
        if (original && current !== original && live.includes(original) && distance(original, unit) < tile * 3 && nav.clear(unit, original, e))
            return original
        return current
    }
    let best = Infinity,
        result: T | undefined
    for (const leader of live) {
        const route = nav.route(unit, leader, e)
        if (!route.reached) continue
        let total = 0,
            from = unit
        for (const point of route.path) {
            total += distance(from, point)
            from = point
        }
        if (total < best) {
            best = total
            result = leader
        }
    }
    return result
}

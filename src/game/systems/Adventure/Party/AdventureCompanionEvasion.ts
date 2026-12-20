import type { BodyExtents } from "../../Movement/ArenaBounds"
import type { Point } from "../AdventureTypes"
import { distance, type DungeonNavigation } from "../Dungeon/DungeonNavigation"
import { clearance, exits, hit, type Strike } from "../Expedition/AdventureStrike"

const margin = 8
const reactionStep = 1000 / 60
const routeLimit = 4

export function escapeRoute(s: Strike, from: Point, speed: number, nav: DungeonNavigation, body: BodyExtents) {
    const budget = speed * Math.max(0, s.remaining - reactionStep) / 1000
    const blocked: Point[] = []
    let best: Point[] = [], shortest = Infinity
    for (const gap of [margin, 0.5]) {
        const options = exits(s, from, gap).sort((a, b) => distance(from, a) - distance(from, b))
        for (const q of options) {
            const d = distance(from, q)
            if (d >= shortest) break
            if (nav.clear(from, q, body)) {
                shortest = d
                best = [q]
                break
            }
            if (blocked.length < routeLimit && nav.clear(q, q, body)) blocked.push(q)
        }
        if (shortest <= budget) return best
    }
    // Only search the local grid when straight exits fail the deadline.
    for (const q of blocked) {
        if (distance(from, q) >= shortest) continue
        const route = nav.route(from, q, body, 5)
        if (!route.reached) continue
        let d = 0, prev = from
        for (const step of route.path) {
            d += distance(prev, step)
            prev = step
        }
        if (d < shortest) {
            best = route.path
            shortest = d
        }
    }
    if (best.length && (shortest <= budget || clearance(s, best[0]) > clearance(s, from))) return best
    // No complete route: take a legal step that improves clearance, even in a pocket.
    best = []
    let progress = clearance(s, from)
    for (let i = 0; i < 16; i++) {
        const a = i * Math.PI / 8
        for (const d of [32, 16, 4]) {
            const q = { x: from.x + d * Math.cos(a), y: from.y + d * Math.sin(a) }
            const value = clearance(s, q)
            if (value > progress && nav.clear(from, q, body)) {
                progress = value
                best = [q]
            }
        }
    }
    return best
}

export class AdventureCompanionEvasion {
    private path: Point[] = []
    private revision = -1
    private speed = 0
    private check = 0
    private lastDistance = Infinity

    constructor(readonly strike: Strike) {}

    next(p: Point, speed: number, nav: DungeonNavigation, body: BodyExtents, now: number) {
        const s = this.strike
        const inside = hit(s, p)
        let target = this.path[0]
        if (target && distance(p, target) < 3 && (!inside || this.path.length > 1 || hit(s, target))) {
            this.path.shift()
            target = this.path[0]
            if (!target) this.revision = -1
        }
        if (!inside) {
            // Finish the last few pixels of clearance, never turn back into a warning.
            if (target && this.path.length === 1 && clearance(s, p) < margin && nav.clear(p, target, body)) return target
            this.path = []
            return
        }
        if (speed <= 0) return
        const d = target ? distance(p, target) : Infinity
        const stalled = now >= this.check && d >= this.lastDistance - 1
        if (this.revision !== nav.geo.revision || Math.abs(this.speed - speed) > 1 || stalled ||
            (target && !nav.clear(p, target, body))) {
            this.path = escapeRoute(s, p, speed, nav, body)
            this.revision = nav.geo.revision
            this.speed = speed
            this.check = now + 120
            this.lastDistance = this.path.length ? distance(p, this.path[0]) : Infinity
        } else if (now >= this.check) {
            this.lastDistance = d
            this.check = now + 120
        }
        return this.path[0]
    }
}

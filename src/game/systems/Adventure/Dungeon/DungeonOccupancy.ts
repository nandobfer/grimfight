import type { Creature } from "../../../creature/Creature"
import type { Point } from "../AdventureTypes"
import { distance } from "./DungeonNavigation"

export class DungeonOccupancy {
    private neighbors: Creature[] = []
    private checkpoint = { x: 0, y: 0 }
    private checkAt = 0
    failures = 0
    stalled(p: Point, now: number) {
        if (now < this.checkAt) return false
        this.checkAt = now + 650
        this.failures = distance(p, this.checkpoint) < 8 ? this.failures + 1 : 0
        this.checkpoint.x = p.x
        this.checkpoint.y = p.y
        return this.failures > 0
    }
    steer(u: Creature, goal: Point) {
        const d = distance(u, goal) || 1
        let x = (goal.x - u.x) / d,
            y = (goal.y - u.y) / d
        for (const other of u.scene.combatProximity.queryAvoidanceNeighbors(u.x, u.y, this.neighbors)) {
            if (other === u || other.team !== u.team) continue
            const gap = distance(u, other)
            if (gap >= 45) continue
            const dx = u.x - other.x,
                dy = u.y - other.y
            // Yield briefly in single file. Ties break by stable spawn id.
            if (!this.failures && dx * x + dy * y < -gap * 0.85 && (other.moving || u.id > other.id)) return u
            const push = (45 - gap) / 30 / (gap || 1)
            x += gap ? dx * push : u.id > other.id ? 1 : -1
            y += dy * push
        }
        return { x: u.x + x * 16, y: u.y + y * 16 }
    }
}

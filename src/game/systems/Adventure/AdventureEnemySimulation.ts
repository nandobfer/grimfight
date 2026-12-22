import { training, type Point } from "./AdventureTypes"
import { tile } from "./Dungeon/DungeonGenerator"
import { distance } from "./Dungeon/DungeonNavigation"
import type { AdventureEnemy } from "./AdventureEnemy"

export class AdventureEnemySimulation {
    onSplit?: (clone: AdventureEnemy['actor']) => void
    readonly agents: AdventureEnemy[] = []
    band: "near" | "middle" | "far" = "far"
    update(hero: Point, party?: readonly Point[]) {
        let nearest = Infinity
        for (const a of this.agents)
            if (a.actor.active) {
                if (party) for (const p of party) nearest = Math.min(nearest, distance(a.actor, p) / tile)
                else nearest = Math.min(nearest, distance(a.actor, hero) / tile)
            }
        const previous = this.band
        if (nearest <= training.near) this.band = "near"
        else if (nearest >= training.far) this.band = "far"
        else if (previous !== "far") this.band = "middle"
        if (previous !== this.band) for (const a of this.agents) a.invalidate()
    }
}

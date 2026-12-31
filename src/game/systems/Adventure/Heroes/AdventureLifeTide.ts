import type { Creature } from "../../../creature/Creature"
import type { DungeonLayout } from "../Dungeon/DungeonGenerator"
import { training, type Point } from "../AdventureTypes"
import { contains, cellAt, lifeTideRegion, type Region } from "../../LifeTide/LifeTideRules"

export class AdventureLifeTide {
    constructor(
        private map: DungeonLayout,
        private size: number,
        private engaged: (target: Creature, tracked: boolean) => boolean,
    ) {}
    region(p: Point) {
        const { map, size } = this
        return lifeTideRegion(p, map.rooms, size, map.width, training.detection, (x, y) => map.free(x, y))
    }
    eligible(owner: Creature, target: Creature, zone: Region, offensive: boolean, from?: Point, tracked = false) {
        if (!contains(zone, target) || (zone.cells && !zone.cells.includes(cellAt(target, this.size, this.map.width)))) return false
        if (offensive && !this.engaged(target, tracked)) return false
        const c = owner.control
        if (!c) return false
        if (!from) return owner === target || c.local?.(target) !== false
        // A margem externa da primeira entrada pode atravessar a borda da sala.
        return !contains(zone, from) || c.clearLine(from, target)
    }
}

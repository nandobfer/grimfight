import { dungeons } from "./DungeonThemeRegistry"
import { economy } from "../Economy/AdventureEconomyBalance"
import { stream } from "../Economy/AdventureLoot"
import { type DungeonLayout, type Config, world, tile } from "./DungeonGenerator"

function candidates(map: DungeonLayout,c:Config) {
    const start = map.room("entrada").id
    return map.rooms.flatMap((room) => {
        if (room.role !== "sala") return []
        const links = map.links.filter((l) => l.a === room.id || l.b === room.id)
        if (links.length !== 1) return []
        const link = links[0],
            neighbor = map.rooms[link.a === room.id ? link.b : link.a]
        if (neighbor.id === start) return []
        const dx = Math.sign(room.x - neighbor.x),
            dy = Math.sign(room.y - neighbor.y)
        // Inward axis and its perpendicular. Every room has a clear central 5x5.
        const at = (depth: number, side: number) => world({ x: room.x + depth * dx - side * dy, y: room.y + depth * dy + side * dx })
        for (let x = -2; x <= 2; x++) for (let y = -2; y <= 2; y++) if (!map.free(room.x + x, room.y + y)) return []
        const guards = [0, -1, 1].map((side) => ({
            name: dungeons[c.theme].family[side?0:1],
            origin: at(side ? -1 : 1, side),
            patrol: side ? [at(0, side), at(-1, 0)] : [at(1, -1), at(0, 0)],
            leash: tile * (side ? 2.6 : 1.25),
        }))
        return [{ room: room.id, entry: neighbor.id, door: link.door?.id, dx, dy, chest: at(1, 1), guards }]
    })
}
export type Treasure = ReturnType<typeof candidates>[number]
export function reserveTreasure(map: DungeonLayout, c: Config) {
    const rng = stream(c, "treasure")
    if (rng.next() >= economy.treasureChance[c.size]) return map
    const all = candidates(map,c),
        doors = all.filter((t) => t.door !== undefined)
    if (all.length) {
        map.treasure = rng.pick(doors.length ? doors : all)
        map.rooms[map.treasure.room].role = "tesouro"
    }
    return map
}

import { type Config, type DungeonLayout, world } from "./DungeonGenerator"
import { economy } from "../Economy/AdventureEconomyBalance"
import { stream } from "../Economy/AdventureLoot"

export function economyLayout(map: DungeonLayout, c: Config) {
    const start = map.room("entrada").id,
        end = map.room("recrutamento").id
    const parent = new Map([[start, -1]]),
        queue = [start],
        distance = map.distances(true)
    for (const id of queue) {
        if (id === end) break
        for (const { a, b } of map.links) {
            if (a !== id && b !== id) continue
            const n = a === id ? b : a
            if (!parent.has(n)) {
                parent.set(n, id)
                queue.push(n)
            }
        }
    }
    const route = new Set<number>()
    for (let i = end; i !== -1; i = parent.get(i)!) route.add(i)
    const rooms:typeof map.rooms = [],
        rng = stream(c, "layout")
    const pool = map.rooms.filter((r) => (r.role === "sala" || r.role === "loja") && distance[r.y * map.width + r.x] >= 0)
    while (rooms.length < economy.commonChests[c.size]) {
        const main = rooms.every((r) => !route.has(r.id)),
            side = rooms.every((r) => route.has(r.id))
        const choices = pool.filter((r) => (main ? route.has(r.id) : side ? !route.has(r.id) : true))
        const room = rng.pick(choices.length ? choices : pool)
        rooms.push(room)
        pool.splice(pool.indexOf(room), 1)
    }
    const shop = map.room("loja")
    if(map.treasure) rooms.push(map.rooms[map.treasure.room])
    return {
        shop: world({ x: shop.x, y: shop.y - 1 }),
        chests: rooms.map((r) => ({
            ...(r.role==='tesouro'?map.treasure!.chest:world({ x: r.x + (rng.int(2) ? 1 : -1), y: r.y + 1 })),
            id: `chest:${r.id}`,
            main: route.has(r.id),
            source: r.role === "tesouro" ? ("treasure" as const) : ("chest" as const),
        })),
    }
}

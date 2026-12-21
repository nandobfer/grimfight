import { dungeons } from "./DungeonThemeRegistry"
import type { MonsterDefinition } from "../../../creature/monsters/MonsterDefinition"
import { RNG } from "../../../tools/RNG"
import { type Config, type DungeonLayout, world, tile } from "./DungeonGenerator"

export const densities = { small: [3, 4], medium: [6, 8], large: [10, 13] }
export const budgets = [
    [1, 2],
    [2, 3.5],
    [3, 4.5],
]

type Definition = Pick<MonsterDefinition, "name" | "challengeRating">

export function encounters(map: DungeonLayout, config: Config, definitions: readonly Definition[]) {
    const rng = new RNG(config.seed ^ Math.imul(config.floor, 7919) ^ map.width)
    const species = dungeons[config.theme].family
    const pool = species.map((name) => definitions.find((d) => d.name === name)!)
    const reference = pool[0].challengeRating
    const combinations: { names: string[]; cost: number }[] = []
    function combine(start: number, names: string[], cost: number) {
        if (names.length) combinations.push({ names, cost })
        if (names.length === 3) return
        for (let i = start; i < pool.length; i++) {
            const d = pool[i]
            combine(i === 1 ? i + 1 : i, [...names, d.name], cost + d.challengeRating / reference)
        }
    }
    combine(0, [], 0)
    const distances = map.distances()
    const rooms = map.rooms
        .filter((r) => r.role === "sala")
        .sort((a, b) => distances[a.y * map.width + a.x] - distances[b.y * map.width + b.x])
    const [min, max] = densities[config.size]
    const count = min + rng.int(max - min + 1)
    // Stratify by navigable depth so short branches and the far end both get encounters.
    const groups = Array.from({ length: count }, (_, i) => {
        const first = Math.floor((i * rooms.length) / count)
        const room = rooms[first + (i ? rng.int(Math.floor(((i + 1) * rooms.length) / count) - first) : 0)]
        const zone = Math.floor((3 * i) / count)
        const [low, high] = budgets[zone]
        const choices = combinations.filter(
            (c) =>
                c.cost >= low &&
                c.cost <= high &&
                (i !== 0 || (c.names.length === 1 && c.names[0] === species[0])) &&
                (i !== Math.ceil(count / 3) || c.names.includes(species[1])),
        )
        if (!choices.length && config.theme !== "dark-dungeon") {
            const candidates = combinations.filter((c) => i !== Math.ceil(count / 3) || c.names.includes(species[1]))
            choices.push(candidates.sort((a, b) => Math.abs(a.cost - low) - Math.abs(b.cost - low))[0])
        }
        const roll = rng.int(choices.length)
        if (config.floor > 1) choices.sort((a, b) => a.cost - b.cost)
        const composition = choices[Math.min(choices.length - 1, roll + Math.floor(Math.log2(config.floor)))]
        const members = composition.names.map((name, index) => {
            const origin = world({ x: room.x + [0, -1, 1][index], y: room.y })
            const patrol = []
            for (let y = room.area.y + 1; y < room.area.y + room.area.height - 1; y++)
                for (let x = room.area.x + 1; x < room.area.x + room.area.width - 1; x++) {
                    const p = world({ x, y })
                    const distance = Math.abs(p.x - origin.x) + Math.abs(p.y - origin.y)
                    if (map.cells[y * map.width + x] && distance > 0 && distance <= 4 * tile) patrol.push(p)
                }
            return { name, origin, patrol, seed: rng.int(0x7fffffff), id: `${room.id}:${index}` }
        })
        return { room: room.id, zone, cost: composition.cost, members }
    })
    if (map.treasure) {
        const { room, guards } = map.treasure
        const members = guards.map((g, i) => ({ ...g, id: `${room}:${i}`, seed: rng.int(0x7fffffff) }))
        groups.push({ room, zone: 2, members, cost: 2 + pool[1].challengeRating / reference })
    }
    return groups
}
export type Spawn = ReturnType<typeof encounters>[number]["members"][number] & { leash?: number }

import { RNG } from "../../../tools/RNG"
import { tile, type DungeonLayout } from "./DungeonGenerator"

export function material(map: DungeonLayout, x: number, y: number, stones: number) {
    const rng = new RNG(map.art ^ Math.imul(x, 65537) ^ Math.imul(y, 137))
    const sides = [map.free(x, y - 1), map.free(x + 1, y), map.free(x, y + 1), map.free(x - 1, y)]
    if (!map.free(x, y)) {
        const mask = sides.reduce((m, v, i) => m | (Number(v) << i), 0)
        return { sides, mask }
    }
    const stone = "stone" + rng.int(stones)
    const wear = rng.next() < 0.31
    const crack = rng.next() < 0.12 ? "crack" + rng.int(4) : undefined
    const role = map.rooms.find((r) => r.x === x && r.y === y)?.role
    const dust =
        sides.includes(false) && rng.next() < 0.12
            ? { x: x * tile, y: y * tile, w: 44, h: 74, frame: "dust", phase: rng.int(16) }
            : undefined
    return { sides, stone, wear, crack, role, dust }
}

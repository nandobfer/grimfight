import { RNG } from "../../../tools/RNG"
import type { Config } from "../Dungeon/DungeonGenerator"

/** Independent deterministic stream for one decision of one floor. */
export function stream(c: Config, key: string) {
    let seed = 1
    for (const char of `${c.theme}:${c.size}:${c.floor}:${c.seed}:${key}`) seed = Math.imul(seed ^ char.charCodeAt(0), 16777619)
    return new RNG(seed)
}

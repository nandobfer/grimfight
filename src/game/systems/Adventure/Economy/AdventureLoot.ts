import { RNG } from "../../../tools/RNG"
import type { Config } from "../Dungeon/DungeonGenerator"
import { artifacts } from "./AdventureArtifacts"
import { economy } from "./AdventureEconomyBalance"
import { AdventureHealthPotion } from "./AdventureHealthPotion"

export type Catalog = { components(): string[]; completed(): string[]; artifacts?():string[]; combinationResultFor(a: string, b: string): string | null }
export type Source = "common" | "strong" | "chest" | "treasure"
export function stream(c: Config, key: string) {
    let seed = 1
    for (const char of `${c.theme}:${c.size}:${c.floor}:${c.seed}:${key}`) seed = Math.imul(seed ^ char.charCodeAt(0), 16777619)
    return new RNG(seed)
}
export class AdventureLoot {
    constructor(
        readonly config: Config,
        readonly catalog: Catalog,
    ) {}
    king() {
        const rare = stream(this.config, "king:tier").next() < economy.king.artifactChance
        const pool = rare ? artifacts(this.catalog) : []
        return stream(this.config, "king").pick(pool.length ? pool : this.catalog.completed())
    }
    roll(source: Source, id: string) {
        const rule = economy[source],
            rng = stream(this.config, "loot:" + id)
        const gold = 'goldChance' in rule && stream(this.config,'gold-chance:'+id).next()>=rule.goldChance ? 0 : rule.min + stream(this.config, "gold:" + id).int(rule.max - rule.min + 1)
        const keys: string[] = [],
            draw = rng.next()
        if ("count" in rule) for (let i = 0; i < rule.count; i++) keys.push(rng.pick(this.catalog.components()))
        else if (draw >= rule.complete && draw < rule.complete + rule.component) keys.push(rng.pick(this.catalog.components()))
        if (draw < rule.complete) keys.push(rng.pick(this.catalog.completed()))
        return { gold, keys, potion: stream(this.config, "potion:" + id).next() < economy.potion.chance[source] }
    }
    gloves(id: string) {
        const rng = stream(this.config, "gloves:" + id),
            pool = this.catalog.completed().filter((k) => k !== "thiefsgloves")
        return [0, 1].map((i) => ({ id: `${id}~${i}`, key: pool.splice(rng.int(pool.length), 1)[0] }))
    }
    stock(): { id: string; key: string; price: number; sold: boolean; remaining?: number }[] {
        const rng = stream(this.config, "stock")
        const offers = (["component", "complete"] as const).flatMap((type) =>
            Array.from({ length: economy[type].count }, (_, i) => ({
                id: type + i,
                key: rng.pick(type === "component" ? this.catalog.components() : this.catalog.completed()),
                price: economy[type].price,
                sold: false,
            })),
        )
        return [
            ...offers,
            { id: "potion", key: AdventureHealthPotion.key, price: economy.complete.price, sold: false, remaining: economy.potion.count },
        ]
    }
}

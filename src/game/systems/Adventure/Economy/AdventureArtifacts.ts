import type { Catalog } from "./AdventureLoot"

// New Tower artifacts need an expedition lifecycle review before they can enter saves.
const supported = new Set([
    "trinityforce", "dawncore", "goldcollector", "hullcrusher", "innervatinglocket", "lichbane",
    "ludenstempest", "manazane", "prowlersclaw", "rapidfirecannon", "seekersarmguard", "witsend",
    "talismanofascension", "unendingdespair", "titanichydra", "flickerblade",
])

export function artifacts(catalog: Catalog) {
    return catalog.artifacts?.().filter((k) => supported.has(k)) ?? []
}

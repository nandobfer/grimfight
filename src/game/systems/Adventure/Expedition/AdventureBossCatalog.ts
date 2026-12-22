import type { DungeonTheme } from "../Dungeon/DungeonThemeRegistry"
import { royalStrikes, type BossAttack } from "./AdventureBalance"
import { patterns } from "./SanctuaryAttacks"

export const bossAttackIds = [
    'dragon-bite', 'elder-breath', 'tail-sweep', 'ember-rain',
    "royal-strike",
    "royal-decree",
    "unholy-grave",
    "royal-execution",
    "glacial-hammer",
    "ice-galleries",
    "crystal-prison",
    "winter-sentence",
    "crush",
    "creeping-roots",
    "entangle",
    "forest-wrath",
    "abyss-claw", "hell-charge", "magma", "volcano",
    "death-touch", "seal", "procession", "judgment",
    "solar-blade", "sky-aegis", "light-judgment", "wings",
    "void-jaws", "gravity", "void-waves", "devouring-rift",
] as const
export type BossAttackId = (typeof bossAttackIds)[number]
export type BossRole = "basic" | "special"
export type BossShape = BossAttack["shape"]

export type BossCatalogEntry = {
    readonly id: BossAttackId
    readonly theme: DungeonTheme
    readonly role: BossRole
    readonly shape: BossShape
    /** Genitive epithet used in the boss name, e.g. "da Prisão Cristalina". */
    readonly epithet: string
    readonly attack: BossAttack
}

// The combat values stay in the original patterns; the catalog only adds identity.
const sources: readonly { theme: DungeonTheme; ids: readonly BossAttackId[]; epithets: readonly string[] }[] = [
    {
        theme: "dark-dungeon",
        ids: ["royal-strike", "royal-decree", "unholy-grave", "royal-execution"],
        epithets: ["do Golpe Real", "do Decreto Real", "da Sepultura Profana", "da Execução Real"],
    },
    {
        theme: "frozen-cathedral",
        ids: ["glacial-hammer", "ice-galleries", "crystal-prison", "winter-sentence"],
        epithets: ["do Martelo Glacial", "das Galerias de Gelo", "da Prisão Cristalina", "da Sentença Invernal"],
    },
    {
        theme: "forgotten-forest",
        ids: ["crush", "creeping-roots", "entangle", "forest-wrath"],
        epithets: ["do Esmagamento", "das Raízes Rastejantes", "do Emaranhado", "da Ira da Floresta"],
    },
    { theme: "infernal-throne", ids: ["abyss-claw", "hell-charge", "magma", "volcano"],
      epithets: ["da Garra do Abismo", "da Investida Infernal", "da Erupção Magmática", "da Ira Vulcânica"] },
    { theme: "necropolis", ids: ["death-touch", "seal", "procession", "judgment"],
      epithets: ["do Toque da Morte", "do Selo Funerário", "do Cortejo dos Mortos", "do Julgamento das Almas"] },
    { theme: "celestial-temple", ids: ["solar-blade", "sky-aegis", "light-judgment", "wings"],
      epithets: ["da Lâmina Solar", "da Égide Celestial", "do Juízo da Luz", "das Asas do Julgamento"] },
    { theme: 'dragons-lair', ids: ['dragon-bite', 'elder-breath', 'tail-sweep', 'ember-rain'],
      epithets: ['da Mordida Ancestral', 'do Sopro do Ancião', 'da Varredura Caudal', 'da Chuva de Brasas'] },
    { theme: "abyssal-void", ids: ["void-jaws", "gravity", "void-waves", "devouring-rift"],
      epithets: ["da Mandíbula do Vazio", "do Colapso Gravitacional", "das Ondas do Abismo", "da Ruptura Devoradora"] },
]

export const bossCatalog: readonly BossCatalogEntry[] = sources.flatMap(({ theme, ids, epithets }) => {
    const pattern = theme === "dark-dungeon" ? royalStrikes : patterns[theme]
    return ids.map((id, i): BossCatalogEntry => {
        const attack = pattern[i]
        return { id, theme, role: attack.basic ? "basic" : "special", shape: attack.shape, epithet: epithets[i], attack }
    })
})

const byId = new Map(bossCatalog.map((e) => [e.id, e]))
export const isBossAttackId = (id: unknown): id is BossAttackId => typeof id === "string" && byId.has(id as BossAttackId)
export function bossEntry(id: BossAttackId): BossCatalogEntry {
    const entry = byId.get(id)
    if (!entry) throw Error(`Golpe de chefe desconhecido: ${id}`)
    return entry
}
/** The fixed rotation each theme's original boss used before GRI-226, in its legacy order. */
export const legacyAttacks = (theme: DungeonTheme): BossAttackId[] => [...sources.find((s) => s.theme === theme)!.ids]

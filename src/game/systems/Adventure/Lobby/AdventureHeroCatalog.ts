import { a08 } from "../Heroes/AdventureA08"
import { a09 } from "../Heroes/AdventureA09"
import { a10 } from "../Heroes/AdventureA10"
import type { Pilot } from "../AdventureTypes"
import { characterDisplayName } from "../../../creature/CharacterDisplayName"

/** Short style of each hero, shown next to the attack range. */
export const heroStyles: Record<string, string> = { ...a08, ...a09, ...a10, maximus: "Defesa", laherce: "Arco", megumin: "Magia" }

export type HeroRange = "melee" | "ranged"
export type HeroStyleFilter = "all" | HeroRange | "specialist"
export const styleFilters: { id: HeroStyleFilter; label: string }[] = [
    { id: "all", label: "Todos" },
    { id: "melee", label: "Corpo a corpo" },
    { id: "ranged", label: "À distância" },
    { id: "specialist", label: "Especialistas" },
]
export const rangeLabels: Record<HeroRange, string> = { melee: "Corpo a corpo", ranged: "À distância" }

export type HeroEntry = {
    id: Pilot
    name: string
    range: HeroRange
    specialist: boolean
    styleLabel: string
    abilityName: string
    traits: string[]
}
export type HeroSources = {
    pilots: readonly Pilot[]
    /** Registered profile of the hero's class: the attack range decides melee or ranged. */
    profile: (hero: Pilot) => { abilityName: string; baseAttackRange: number }
    memberships: readonly { name: string; comp: readonly string[] }[]
}
export type HeroFilter = { query: string; style: HeroStyleFilter; trait: string }
export const noFilter: HeroFilter = { query: "", style: "all", trait: "" }

export function heroDisplayName(id: string) {
    return characterDisplayName(id)
}

export function heroRange(baseAttackRange: number): HeroRange {
    return baseAttackRange <= 1 ? "melee" : "ranged"
}

export function heroEntries({ pilots, profile, memberships }: HeroSources): HeroEntry[] {
    return pilots.map((id) => {
        const { abilityName, baseAttackRange } = profile(id)
        const range = heroRange(baseAttackRange)
        const style = heroStyles[id]
        return {
            id,
            name: heroDisplayName(id),
            range,
            specialist: id in a10,
            styleLabel: style ? `${rangeLabels[range]} · ${style}` : rangeLabels[range],
            abilityName,
            traits: memberships.filter((t) => t.comp.includes(id)).map((t) => t.name),
        }
    })
}

/** Lowercase, without accents, for searches typed with or without them. */
export function normalize(text: string) {
    return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim()
}

export function filterHeroes(entries: readonly HeroEntry[], { query, style, trait }: HeroFilter) {
    const words = normalize(query).split(/\s+/).filter(Boolean)
    return entries.filter((e) => {
        if (style === "specialist" ? !e.specialist : style !== "all" && e.range !== style) return false
        if (trait && !e.traits.includes(trait)) return false
        if (!words.length) return true
        const text = normalize([e.name, e.abilityName, e.styleLabel, ...e.traits].join(" "))
        return words.every((w) => text.includes(w))
    })
}

/** Available heroes before the ones reserved by another player; stable within each group. */
export function orderHeroes<T extends { id: string }>(entries: readonly T[], reservedBy: (hero: string) => number | undefined) {
    return [...entries.filter((e) => reservedBy(e.id) === undefined), ...entries.filter((e) => reservedBy(e.id) !== undefined)]
}

export function traitOptions(entries: readonly HeroEntry[]) {
    return [...new Set(entries.flatMap((e) => e.traits))].sort((a, b) => a.localeCompare(b))
}

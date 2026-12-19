import type { Character, CharacterDto } from "./Character"
export type CharacterSelection =
    { source: "board"; character: Character } | { source: "store"; offerId: string } | { source: "bench"; characterId: string } | null
export function groupsOf(copies: CharacterDto[], selected: Map<string, string>) {
    const groups = new Map<string, CharacterDto[]>()
    for (const dto of copies) {
        const list = groups.get(dto.name) ?? []
        list.push(dto)
        groups.set(dto.name, list)
    }
    return Array.from(groups, ([name, list]) => {
        list.sort((a, b) => b.level - a.level)
        const current = list.find((c) => c.id === selected.get(name)) ?? list[0]
        return { name, list, current }
    })
}

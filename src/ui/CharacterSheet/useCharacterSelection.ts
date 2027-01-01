import { useEffect, useState } from "react"
import type { Game } from "../../game/scenes/Game"
import { EventBus } from "../../game/tools/EventBus"
import { groupsOf, type CharacterSelection } from "../../game/creature/character/CharacterSelection"
import type { CharacterDto } from "../../game/creature/character/Character"
import { CharacterRegistry } from "../../game/creature/CharacterRegistry"
import type { Item } from "../../game/systems/Items/Item"

function preview(dto: CharacterDto) {
    const def = CharacterRegistry.definition(dto.name),
        sheet = def.sheet(dto.level)
    if (dto.baseCritDamageMultiplier) sheet.critDamageMultiplier = sheet.baseCritDamageMultiplier = dto.baseCritDamageMultiplier
    return {
        ...sheet,
        id: dto.id,
        shield: 0,
        health: sheet.maxHealth,
        mana: 0,
        items: new Set<Item>(),
        getAbilityDescription: () => def.ctor.describeAbility(sheet),
    }
}
export type Preview = ReturnType<typeof preview>
export function useCharacterSelection(game: Game) {
    const [view, set] = useState<ReturnType<typeof resolve>>()
    const [hidden, hide] = useState(false)
    function resolve(s: CharacterSelection, name?: string) {
        const team = game.playerTeam
        if (!s) return
        if (s.source === "board") return team.contains(s.character) || (s.character.master?.name==="silvano" && team.minions.contains(s.character)) ? { character: s.character } : undefined
        if (s.source === "store") {
            const item = team.store.items.find((i) => i.character.id === s.offerId && !i.sold)
            return item ? { character: preview(item.character) } : undefined
        }
        const group = groupsOf(team.bench.characters, new Map()).find((g) => g.name === name || g.list.some((c) => c.id === s.characterId))
        if (group) return { character: preview(group.list.find((c) => c.id === s.characterId) ?? group.current), copies: group.list }
    }
    useEffect(() => {
        let current: CharacterSelection = null,
            name: string | undefined
        const clearBoard = () => select(null)
        const sync = () => {
            if (!current) return
            const next = resolve(current, name)
            set(next)
            if (!next) current = null
            else if (current.source === "bench") {
                name = next.character.name
                if (current.characterId !== next.character.id) EventBus.emit("select-char", { source: "bench", characterId: next.character.id })
            }
        }
        const select = (s: CharacterSelection) => {
            if (current?.source === "board") current.character.off("destroy", clearBoard)
            current = s
            if (current?.source === "board") current.character.once("destroy", clearBoard)
            name = undefined
            if (s) sync()
            else set(undefined)
        }
        const changes = ["character-store", "characters-change", "character-bench"]
        let alive = true
        const schedule = () =>
            queueMicrotask(() => {
                if (alive) sync()
            })
        for (const type of changes) EventBus.on(type, schedule)
        EventBus.on("select-char", select)
        EventBus.on("preparation-drag", hide)
        return () => {
            alive = false
            if (current?.source === "board") current.character.off("destroy", clearBoard)
            for (const type of changes) EventBus.off(type, schedule)
            EventBus.off("select-char", select)
            EventBus.off("preparation-drag", hide)
        }
    }, [game])
    return { view, hidden }
}

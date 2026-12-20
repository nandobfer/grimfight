import type { Character } from "../../creature/character/Character"
import type { CharacterDefinition } from '../../creature/character/CharacterDefinition'
import { buildCharacterSheet } from '../../creature/character/CharacterSheet'
import { heroFactor } from './Expedition/AdventureBalance'

export function adventureSheet(def: CharacterDefinition, level: number) {
    const base = { ...def.profile }, factor = heroFactor(level)
    base.baseMaxHealth *= factor
    base.baseAttackDamage *= factor
    base.baseAbilityPower *= factor
    return { ...buildCharacterSheet(def.name, base, 1), level }
}
import type { Creature } from "../../creature/Creature"
import { training } from "./AdventureTypes"
import type { Stats, Progress } from "./Economy/AdventureEquipment"

// Resource values travel with the combat frames; only kit and effective attributes
// that cannot be inferred by a spectator belong in the reliable snapshot.
export function characterDetails(u: Creature) {
    return {
        range: u.calculateAttackRange(),
        speed: u.speed * training.speedFactor,
        ability: u.abilityName,
        description: (u as Character).getAbilityDescription(),
        passive: !u.baseMaxMana,
        active: u.casting || (u.name === "maximus" && u.manaLocked),
    }
}
export type Details = ReturnType<typeof characterDetails>
export function characterChanged(last: { stats: Stats; hits: Progress; details: Details } | undefined, u: Creature) {
    if (!last) return true
    const d = last.details
    return (
        (Object.keys(last.stats) as (keyof Stats)[]).some((k) => last.stats[k] !== u[k]) ||
        d.speed !== u.speed * training.speedFactor ||
        d.range !== u.calculateAttackRange() ||
        d.active !== (u.casting || (u.name === "maximus" && u.manaLocked)) ||
        last.hits.arcanist !== (u.adventureCombat?.arcane.bonus ?? 0) ||
        [...u.items].some((i) => last.hits[i.id] !== (i.expedition?.hits ?? 0))
    )
}
export function abilityState(d: Details, mana: number, max: number) {
    return d.passive ? "Passiva" : d.active ? "Ativa" : mana >= max ? "Pronta" : "Carregando"
}

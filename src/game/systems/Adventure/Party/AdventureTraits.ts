import { TraitsRegistry } from "../../Traits/TraitsRegistry"
import { NobleTrait } from "../../Traits/NobleTrait"
import type { Trait } from "../../Traits/Trait"
import type { Character } from "../../../creature/character/Character"
import type { PlayerTeam } from "../../../creature/character/PlayerTeam"
import type { AdventureEquipment } from "../Economy/AdventureEquipment"

export const memberships = TraitsRegistry.entries().map(({ name, entry }) => ({ name, comp: entry.comp }))
export function composition(names: string[]): Trait[] {
    return memberships
        .filter((t) => names.some((n) => t.comp.includes(n)))
        .map(({ name, comp }) => {
            const t = TraitsRegistry.create(name)
            if (t instanceof NobleTrait) {
                // Preserve the pre-XP payout for both heroes and recruits.
                t.reward = (u) => u.scene.floor + (u.id.startsWith("npc:") ? 0 : 1)
                t.description = "Ao abater, Nobres têm {0} de chance de dar ouro ao grupo: o andar atual para companheiros e um a mais para heróis."
            }
            t.activeComp = new Set(names.filter((n) => comp.includes(n)))
            t.getActiveStage()
            return t
        })
}
export function synergies(names: string[]) {
    return composition(names).map((t) => {
        const stage = t.activeStage,
            next = [...t.stages.keys()].find((k) => k > t.activeComp.size)
        const values = t.stages.get(stage || next!)
        const effect =
            t.name === "Colossi" && values
                ? `+${values.healthMultiplier * 100}% de vida e +${values.armor} de armadura`
                : t.description.replace(/\{(\d+)\}/g, (_, k) => values?.descriptionParams?.[k] ?? "")
        return { name: t.name, count: t.activeComp.size, stage, next, effect }
    })
}
export function rebuild(team: PlayerTeam, units: Character[], gear: AdventureEquipment) {
    for (const t of team.activeTraits) for (const u of team.getChildren()) if (t.comp.includes(u.name)) t.removeFrom(u)
    team.activeTraits = composition(units.map((u) => u.name)).filter((t) => t.activeStage)
    for (const u of units) {
        if (!team.activeTraits.some(t => t.name === 'Arcanist' && t.comp.includes(u.name))) u.adventureCombat?.clearArcane()
        gear.rebuild(u)
    }
}

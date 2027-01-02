import type { Character } from "../../creature/character/Character"
import type { CharacterDefinition } from '../../creature/character/CharacterDefinition'
import { buildCharacterSheet } from '../../creature/character/CharacterSheet'
import { heroFactor } from './Expedition/AdventureBalance'
import { formerCharacterText } from '../../creature/CharacterDisplayName'
import { shieldGrant } from "../FallenLegion/FallenLegionRules"
import { requirement, type Experience } from './Expedition/AdventureExperience'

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

export const passiveAbility = (unit: Pick<Creature, "baseMaxMana"> & {name?:string}) => !unit.baseMaxMana || unit.name==='ragnaros'||unit.name==='dranho'

// Current values already follow the Character sheet's rounding in the published view.
export function resourceLabel(current: number, max: number) {
    if (!Number.isFinite(current) || !Number.isFinite(max) || max <= 0) return ""
    const percent = Math.round(Math.min(100, Math.max(0, (current * 100) / max)))
    return `${current}/${max} (${percent}%)`
}

// Resource values travel with the combat frames; only kit and effective attributes
// that cannot be inferred by a spectator belong in the reliable snapshot.
// Ability name and description keep the former character names: older guests render them
// as received, and this version shows them through `localizeCharacterText`.
function abilityActive(u:Creature){
    if(u.name==="remulo"){
        const r=u as import("../../creature/classes/Remulo").Remulo
        return r.devouring||r.memory.busy
    }
    return u.casting || !!u.army?.form.bonus || (u.name==="maximus" && u.manaLocked) ||
        (u.name==="kirido" && u.texture?.key==="kirido_dual") || (u.name==="godric" && u.texture?.key==="godric_fervor")
}

function legionCount(u:Creature){
    if(u.name!=="maximus")return
    const legion=(u as import('../../creature/classes/Maximus').Knight).legion
    return legion?.active?legion.state?.count:undefined
}
// Host-only comparison value. During a cast the description keeps its original grant.
const legionPreview = new WeakMap<Details, number>()
export function characterDetails(u: Creature) {
    const details = {
        ...(u.army?{guard:u.army.view()}:{}),
        range: u.calculateAttackRange(),
        speed: u.speed * training.speedFactor,
        ability: formerCharacterText(u.abilityName),
        description: formerCharacterText((u as Character).getAbilityDescription()),
        ...(u.name === "abel" && { empowered: "empowered" in u && u.empowered === true }),
        ...(u.name==="uriel"?{sizeRatio:u.scale/u.baseScale}:{}),
        ...("destinyRolls" in u ? {destinyRolls:(u as Character).destinyRolls}:{}),
        ...(u.name==="filomena"?{points:(u as Character).abilitySheet().evolution}:{}),
        passive: passiveAbility(u),
        stance: u.stance,
        legionCount:legionCount(u),
        active: abilityActive(u),
    }
    if (u.name === "maximus" && details.legionCount === undefined) legionPreview.set(details, shieldGrant(u))
    return details
}
export type Details = ReturnType<typeof characterDetails>
export function characterChanged(last: { stats: Stats; hits: Progress; details: Details } | undefined, u: Creature) {
    if (!last) return true
    const d = last.details
    return (
        d.guard?.revision!==u.army?.revision || d.guard?.limit!==u.army?.limit ||
        d.legionCount!==legionCount(u)||
        (u.name==="remulo"&&d.description!==formerCharacterText((u as Character).getAbilityDescription()))||
        (u.name === "maximus" && d.legionCount === undefined && !Object.is(legionPreview.get(d), shieldGrant(u))) ||
        ("destinyRolls" in u && d.destinyRolls!==(u as Character).destinyRolls) ||
        (u.name==="filomena" && d.points!==(u as Character).abilitySheet().evolution) ||
        d.stance!==u.stance ||
        (u.name === "abel" && "empowered" in u && d.empowered !== u.empowered) ||
        (u.name==="uriel" && d.sizeRatio!==u.scale/u.baseScale) ||
        (Object.keys(last.stats) as (keyof Stats)[]).some((k) =>
            last.stats[k] !== (k === 'attackSpeed' && u.name === 'reno' ? u.baseAttackSpeed : u[k])) ||
        d.speed !== u.speed * training.speedFactor ||
        d.range !== u.calculateAttackRange() ||
        d.active !== abilityActive(u) ||
        last.hits.arcanist !== (u.adventureCombat?.arcane.bonus ?? 0) ||
        [...u.items].some((i) => last.hits[i.id] !== (i.expedition?.hits ?? 0))
    )
}
/** Experience lines of the Character sheet: heroes read the party bar, a companion reads its own. */
export function experienceInfo(party: Experience, npc?: Experience) {
    if (!npc) {
        const needed = requirement(party.level)
        return { info: `XP: ${party.xp}/${needed} · Faltam ${needed - party.xp}` }
    }
    return { info: `XP: ${npc.xp}/${requirement(npc.level)} · Desde ingresso: ${npc.total}`, rule: "Nível próprio · sobe pela própria barra" }
}
export function abilityState(d: Details, mana: number, max: number) {
    return d.passive ? "Passiva" : d.active ? "Ativa" : mana >= max ? "Pronta" : "Carregando"
}
// Ring around the hero portrait: partial while charging, full when ready or active, absent for passives.
export function abilityRing(d: Pick<Details, "passive" | "active">, mana: number, max: number) {
    const state = abilityState(d as Details, mana, max)
    const progress = state === "Passiva" ? 0 : state === "Carregando" ? Math.min(1, Math.max(0, mana / Math.max(1, max))) : 1
    return { state, progress }
}

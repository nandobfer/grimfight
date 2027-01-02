import type { Creature } from "../../../creature/Creature"
import { activate } from "../../Audio/ArtifactAudio"
import { AdventureCombatState } from "../AdventureCombatState"
import { AdventureCombatProgress } from "./AdventureCombatProgress"
import { CreatureAttributes } from "../../../creature/components/CreatureAttributes"
import { martyrdom } from "../../../creature/classes/AbelFormulas"
import { bolorDamage } from "../../../creature/classes/BolorSpores"
import { CREATURE_PROFILE_KEYS } from "../../../creature/CreatureProfile"
import type { Item } from "../../Items/Item"
import { ItemRegistry } from "../../Items/ItemRegistry"
import { transfer, type Copy } from "./AdventureInventory"
import type { AdventureLoot } from "./AdventureLoot"

export const labels = {
    attackDamage: "Dano de ataque",
    abilityPower: "Poder de habilidade",
    armor: "Armadura",
    attackSpeed: "Ataques/s",
    maxHealth: "Vida máxima",
    maxMana: "Mana máxima",
    manaPerSecond: "Mana/s",
    manaPerAttack: "Mana/ataque",
    manaOnHit: "Mana ao sofrer dano",
    critChance: "Crítico (%)",
    critDamageMultiplier: "Dano crítico (×)",
    lifesteal: "Roubo de vida (%)",
    armorPenetration: "Penetração (fração)",
}
export const statKeys = Object.keys(labels) as (keyof typeof labels)[]
export function stats(u: Creature) {
    return Object.fromEntries(statKeys.map((k) => [k, k==='attackSpeed' && u.name==='reno'?u.baseAttackSpeed:u[k]])) as Record<keyof typeof labels, number>
}
export type Stats = ReturnType<typeof stats>
export type Progress = Record<string, number>
const layer = (k: string) => ["guinsoo", "quicksilver", "strikersflail"].indexOf(k)
function ordered(list: Copy[]) {
    return [...list].sort((a, b) => layer(a.key) - layer(b.key) || a.key.localeCompare(b.key))
}
import type { Character } from "../../../creature/character/Character"
import type { Trait } from "../../Traits/Trait"
function compose(u: Creature, items: Item[], projected?: Trait[],progress?:Progress) {
    u.attributes.calculateStats()
    u.attributes.calculateSpeeds()
    if (projected) {
        for (const t of projected) if (t.comp.includes(u.name)){
            if(['Attacker','Colossi','Druid','Swift'].includes(t.name))t.applyModifier(u as Character)
            if(t.name==='Assassin'){
                const values=t.stages.get(t.activeStage)
                if(values){u.critChance+=values.bonusCritChance;u.critDamageMultiplier+=values.bonusCritDamageMultiplier}
            }
        }
        if(progress?.protection)u.addStatValue('armor',progress.protection)
    } else {
        (u as Character).reapplyTraits?.()
        u.applyAuras?.()
    }
    // Colossi supplies armor for Quicksilver, whose crit feeds Striker's Flail.
    for (const i of items) i.applyModifier(u)
    for (const i of items) i.restoreEquipmentStacks?.(u)
    if(!projected&&u.army)u.army.power=u.abilityPower
    const reborn = projected ? progress?.reborn : u.adventureCombat?.reborn && heroProgress(u).reborn
    if (reborn) u.attributes.setRebirth(reborn)
    u.maxMana = u.name==="luna" && !u.baseMaxMana ? 0 : Math.max(1, u.maxMana)
}
function make(u: Creature, i: Copy, preview: boolean, hits = 0) {
    const item = ItemRegistry.create(i.key, u.scene, true)
    item.id = i.id
    item.expedition = { hits, preview, spent: false, elapsed: 0 }
    if (i.id.includes("~")) item.temporarySource = "thiefsgloves"
    return item
}
import {FilomenaEvolution} from "../../../creature/classes/filomena/FilomenaEvolution"
import {evolution} from "../../../creature/classes/filomena/FilomenaRules"
// Use the same economy snapshot as the current stats, even if the fast frame is ahead.
function silkPoints(u:Creature){
    return "evolution" in u && u.evolution instanceof FilomenaEvolution ? u.evolution.points : 0
}
export function projectStats(u: Creature, list: Copy[], progress: Progress) {
    const sheet = Object.fromEntries(CREATURE_PROFILE_KEYS.map((k) => [k, u[k]])) as unknown as Creature
    const attributes = new CreatureAttributes(sheet)
    Object.defineProperties(sheet, {
        attributes: { value: attributes },
        attackDamage: { get: () => u.name==="bolor" ? bolorDamage(attributes) : attributes.damage.effective },
        abilityPower: { get: () => u.name==="bolor" ? 0 : attributes.power.effective },
    })
    sheet.addStatValue = attributes.addValue.bind(attributes)
    sheet.addStatPercent = attributes.addPercent.bind(attributes)
    sheet.health = 0
    sheet.name = u.name
    sheet.getAdjacentAllies=()=>u.getAdjacentAllies()
    // Artifact projections apply only static stats. Never attach to a live emitter.
    compose(
        sheet,
        ordered(list).map((i) => make(u, i, true, progress[i.id])),
        (u as Character).team?.activeTraits ?? [],
        progress,
    )
    if(u.name==="filomena")FilomenaEvolution.applyTo(sheet,evolution(progress.silkPoints??silkPoints(u)))
    if(progress.blood)sheet.addStatValue('attackDamage',progress.blood)
    sheet.addStatValue("abilityPower", progress.arcanist ?? 0)
    if(sheet.name==='reno')sheet.addStatPercent('attackDamage',100*(sheet.attackSpeed/sheet.baseAttackSpeed-1))
    const projected = stats(sheet)
    if (u.name === "abel") {
        const factor = martyrdom(scaledHealth(u.health, u.maxHealth, sheet.maxHealth), sheet.maxHealth)
        projected.attackDamage *= factor
        projected.abilityPower *= factor
    }
    return projected
}
export function heroProgress(u:Creature):Progress{
    const t=(u as Character).team?.activeTraits?.find(t=>t.name==='Deatheater')
    return {...(u.name==="filomena"?{silkPoints:silkPoints(u)}:{}),
        blood:u.adventureCombat?.blood??0,reborn:t&&u.adventureCombat?.reborn?t.stages.get(t.activeStage)?.statsMultiplier??0:0,
        protection:[...u.team?.auras??[]].reduce((sum,a)=>sum+('protectionArmor' in a?Number(a.protectionArmor):0),0)}
}
export function preview(u: Creature, equipped: Copy[], item: Copy, hits: Progress, gear?: AdventureEquipment) {
    let next: Copy[] | undefined, result: string | undefined
    if (equipped.some((i) => i.id === item.id)) next = equipped.filter((i) => i.id !== item.id)
    else {
        const plan = transfer(ItemRegistry, equipped, item, (r) => (next = r))
        if (plan.kind === "merge") result = plan.resultKey
    }
    if (next && gear && !result) next = [...next, ...gear.temporary(next)]
    return { result, stats: next && projectStats(u, next, hits) }
}

export function scaledHealth(hp: number, previous: number, next: number) {
    if (![hp, previous, next].every(Number.isFinite) || previous <= 0 || next <= 0) return 0
    return Math.max(0, Math.min(1, hp / previous)) * next
}

export class AdventureEquipment {
    private spent: Set<string>
    get consumed(){return [...this.spent]}
    get consumptionCount(){return this.spent.size}
    constructor(
        private loot: AdventureLoot,
        spent: string[] = [],
        private record: (id: string) => void = () => {},
    ) {
        this.spent = new Set(spent)
    }
    temporary(list: Copy[]) {
        return list[0]?.key === "thiefsgloves" ? this.loot.gloves(list[0].id) : []
    }
    sync(u: Creature, list: Copy[], incremental = false) {
        const next = ordered([...list, ...this.temporary(list)]),
            old = [...u.items]
        if (old.length === next.length && old.every((i, n) => i.id === next[n].id)) return
        const items = next.map((i) => {
            const existing = old.find((o) => o.id === i.id)
            if (existing) return existing
            const item = make(u, i, false)
            item.expedition = new AdventureCombatProgress(i.id, this.spent, this.record)
            return item
        })
        for (const i of old) {
            if (!items.includes(i)) u.equipment.detach(i)
        }
        this.rebuild(u, items)
        if (incremental && items.some(i=>i.temporarySource==="thiefsgloves" && !old.includes(i)))
            activate(u,"thiefsgloves")
    }
    rebuild(u: Creature, items = [...u.items]) {
        if(!u.adventureCombat){
            const refresh=()=>this.rebuild(u)
            u.on('isolation-change',refresh)
            u.once('destroy',()=>u.off('isolation-change',refresh))
        }
        u.adventureCombat ??= new AdventureCombatState(u, () => {
            let changed = !!u.adventureCombat?.arcane.period || !!u.adventureCombat?.blood
            if(u.adventureCombat)u.adventureCombat.blood=0
            for (const item of u.items) {
                const state = item.expedition
                if (!state || (!state.hits && !state.elapsed && item.key !== "archangelstaff")) continue
                if(['manazane','unendingdespair','lichbane'].includes(item.key))continue
                state.hits = state.elapsed = 0
                changed = true
            }
            if (changed) this.rebuild(u)
        })
        if(u.name==="luna")u.onPlacementChange()
        const hp = u.health,
            previous = u.maxHealth,
            mana = u.mana,
            shield = u.shield
        const pending = new Map(u.pendingAttackBonuses)
        u.attributes.refresh(() => {
            for (const i of items) if (i.user === u) i.removeFrom(u)
            u.items.clear()
            for (const i of items) {
                u.equipment.attach(i)
            }
            compose(u, items)
            for(const i of items){
                const charge=pending.get(i.scopeKey)
                if(charge)u.pendingAttackBonuses.set(i.scopeKey,charge)
            }
            for(const effect of u.statusEffects)if('rebuildBonus' in effect&&typeof effect.rebuildBonus==='function')effect.rebuildBonus()
            if('rebuildPassive' in u&&typeof u.rebuildPassive==='function')u.rebuildPassive()
            if('rebuildForm' in u&&typeof u.rebuildForm==='function')u.rebuildForm()
            if('rebuildOverdrive' in u&&typeof u.rebuildOverdrive==='function')u.rebuildOverdrive()
            if(u.adventureCombat?.blood)u.addStatValue('attackDamage',u.adventureCombat.blood)
            if('scaleAdFromAs' in u && typeof u.scaleAdFromAs==='function'){
                Object.assign(u,{convertedAttackDamage:0})
                u.scaleAdFromAs()
            }
            u.health = scaledHealth(hp, previous, u.maxHealth)
            u.shield = shield
            u.mana = Math.min(mana, u.maxMana)
            if ("scaleSpeedWithLife" in u && typeof u.scaleSpeedWithLife === "function") {
                Object.assign(u, { bonusAttackSpeed: u.attackSpeed, bonusSpeed: u.speed })
                u.scaleSpeedWithLife()
            }
        })
        u.hud?.showHealth()
        u.hud?.showResource(u.getCurrentResourceValue(), u.getCurrentResourceMax())
        u.hud?.showShield()
        ;(u as Character).bond?.sync(this)
    }
}

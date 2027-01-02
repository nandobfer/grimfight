import type { Creature } from "../../../creature/Creature"
import { Chichi } from "../../../creature/classes/Chichi"
import { Remulo } from "../../../creature/classes/Remulo"
import {replayIds} from "../../../creature/components/AbilityCaster"
import { Necromancer } from "../../../creature/classes/Necromancer"
import { Summon } from "../../Summon"
import type { ActorState } from "../Expedition/AdventureFloorState"
import {WildBeast} from "../../../creature/classes/silvano/WildBeast"
import type {Character} from "../../../creature/character/Character"

export function summonState(u: Creature, ids: Map<Creature, string>, now: number) {
    const master = u.master,
        owner = master && ids.get(master)
    if (!owner) return
    return {
        owner,
        memoryId:master&&replayIds.get(master),
        beast:u instanceof WildBeast?u.snapshot(ids):undefined,
        remaining: master instanceof Chichi ? Math.max(0, master.cloneUntil - now) :
            master instanceof Remulo&&u instanceof Chichi&&"cloneUntil" in master?Math.max(0,Number(master.cloneUntil)-now):undefined,
        baseScale: u.baseScale,
        baseSpeed: u.baseSpeed,
        baseMaxHealth: u.baseMaxHealth,
        baseAttackDamage: u.baseAttackDamage,
        baseAbilityPower: u.baseAbilityPower,
        damage: u.unamplifiedAttackDamage,
        power: u.abilityPower,
        maxHealth: u.maxHealth,
        armor: u.armor,
        speed: u.speed,
        attackSpeed: u.attackSpeed,
    }
}
export function restoreSummon(a: ActorState, units: Map<string, Creature>) {
    const s = a.summon!
    const owner = units.get(s.owner)
    if (!owner) return
    if(s.beast){
        const beast=(owner as Character).bond?.create(s.beast.slot,a,a.name,s.beast.spent)
        if(!beast)return
        beast.id=a.id
        units.set(a.id,beast)
        return
    }
    const u =
        owner instanceof Chichi ? owner.invoke(s.remaining, a) :
        owner instanceof Remulo&&a.name==="chichi"?owner.resumeClone(s.remaining!,a,s.memoryId):
        Summon.summon(a.name, owner, { scale: s.baseScale, speed: s.baseSpeed }, a)
    if (!u) return
    if (owner instanceof Necromancer && !(u instanceof Chichi)) {
        u.baseMaxHealth = s.baseMaxHealth
        u.baseAttackDamage = s.baseAttackDamage
        u.baseAbilityPower = s.baseAbilityPower
        u.refreshStats()
        owner.blessSkeleton(u)
    }
    u.id = a.id
    u.unamplifiedAttackDamage = s.damage
    u.attributes.power.reset(s.power)
    u.maxHealth = s.maxHealth
    u.armor = s.armor
    u.speed = s.speed
    u.attackSpeed = s.attackSpeed
    units.set(a.id, u)
}

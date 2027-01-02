import type { Creature } from "../../../creature/Creature"
import { Chichi } from "../../../creature/classes/Chichi"
import { Remulo } from "../../../creature/classes/Remulo"
import {replayIds} from "../../../creature/components/AbilityCaster"
import { Necromancer } from "../../../creature/classes/Necromancer"
import { Summon } from "../../Summon"
import { Slime } from "../../../creature/monsters/Slime"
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
        summoner:u.shadowSummoner&&ids.get(u.shadowSummoner),
        shadow:u.royalShadow?{id:u.royalShadow.data.id,absorbed:u.royalShadow.absorbed,revived:u.royalShadow.revived,
            pendingReturn:u.royalShadow.absorbed&&!master.army?.form.bonus||undefined}:undefined,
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
    if(s.shadow&&owner.army){
        const data=[...owner.army.guard,...owner.army.candidates].find(d=>d.id===s.shadow?.id)
        if(!data||data.species!==a.name)return
        const b=owner.army.create(data,a,undefined,s.shadow.absorbed?a:undefined)
        b.unit.id=a.id
        b.revived=s.shadow.revived
        b.unit.canBeTargeted=!b.absorbed
        units.set(a.id,b.unit)
        return
    }
    if(s.beast){
        const beast=(owner as Character).bond?.create(s.beast.slot,a,a.name,s.beast.spent)
        if(!beast)return
        beast.id=a.id
        units.set(a.id,beast)
        return
    }
    const master=s.summoner?units.get(s.summoner):owner
    if(!master||s.summoner&&master.royalShadow?.owner!==owner)return
    if(master instanceof Slime && a.name==='slime' && a.brood){
        const half=new Slime(master.scene)
        master.bindHalf(half)
        if(owner.control)owner.scene.events.emit('adventure-summon',half)
        half.id=a.id
        units.set(a.id,half)
        return
    }
    const u =
        owner instanceof Chichi ? owner.invoke(s.remaining, a) :
        owner instanceof Remulo&&a.name==="chichi"?owner.resumeClone(s.remaining!,a,s.memoryId):
        Summon.summon(a.name, master, { scale: s.baseScale, speed: s.baseSpeed }, a)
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

import type { Creature } from "../../creature/Creature"
import type { ResolvedDamage } from "../../creature/components/CreatureDamage"
import type { Cue } from "./AudioCatalog"
import { profile } from "./CombatAudioProfiles"
import { contact, release } from "./CombatAudioResolver"
import type { Weapon } from "./CombatAudioCatalog"
import { hit, type Strike } from "../MonsterAttacks/StrikeGeometry"

import type { MotionSound } from "./PhysicalHeroAudio"
type Manifestation={weapon?:Weapon; specific?:Cue; victim?:Creature; silent?:boolean; consumed?:boolean; occurrence?:object; motion?:MotionSound; orphan?:boolean}
const occurrences=new WeakMap<object,number>()
let serial=0
export function occurrenceId(event:object){
    let id=occurrences.get(event)
    if(!id) occurrences.set(event,id=++serial)
    return id
}
/** Only synchronous dispatch: nested callbacks restore the enclosing manifestation. */
const current=new WeakMap<Creature,Manifestation>()
const periodicHealing=new WeakSet<object>()
export function pulse<T extends object>(plot:T):T{
    periodicHealing.add(plot)
    return plot
}
export function healing(plot?:{source:string}){
    return plot && periodicHealing.has(plot)?"pulse":plot?.source==="Lifesteal"?"drain":"heal"
}
const threatened=new WeakMap<Strike,Set<Creature>>()
export function announce(actor:Creature,strike:Strike,targets:readonly Creature[],specialized=false){
    if(!actor.scene?.audioDirector) return
    const inside=targets.filter(t=>t.active && t.health>0 && !t.isInvulnerable && hit(strike,t))
    threatened.set(strike,new Set(inside))
    if(specialized) return
    const weapon=profile(actor).weapon??"spirit"
    actor.scene.audioDirector.emit(`ready-${weapon}`,actor,actor,false,inside[0])
}
export function resolveWarning(actor:Creature,strike:Strike){
    const inside=threatened.get(strike)
    if(!inside) return
    threatened.delete(strike)
    for(const t of inside) if(t.active && t.health>0 && !t.isInvulnerable && !hit(strike,t))
        actor.scene.audioDirector?.emit("evade",t,actor,false,t)
}
export function during<T>(actor:Creature, event:Manifestation, run:()=>T):T {
    const previous=current.get(actor)
    // Capture validity on entry: a legitimate hit may itself destroy its projectile.
    if(event.motion?.live?.()===false)event.orphan=true
    current.set(actor,event)
    try {return run()} finally {
        if(previous) current.set(actor,previous)
        else current.delete(actor)
    }
}
export function attackFrame(actor:Creature, victim:Creature, animation:string, land:()=>void) {
    const {weapon,flight}=profile(actor,animation)
    if(weapon) actor.scene.audioDirector?.emit(`ready-${weapon}`,actor,actor,false,victim)
    return ()=>{
        if(weapon && !flight && actor.active && !actor.frozen && !actor.attackLocked && actor.health>0 && actor.target===victim)
            actor.scene.audioDirector?.emit(release(weapon),actor,actor,false,victim)
        return during(actor,{weapon,victim},land)
    }
}
export function confirm(actor:Creature,victim:Creature,r:ResolvedDamage,crit:boolean,basic:boolean,source:string,hitFxType:ResolvedDamage["type"]){
    const ctx=current.get(actor)
    if(ctx?.consumed && ctx.victim===victim && !basic) return
    const direct=ctx && (!ctx.victim || victim===ctx.victim) && !ctx.consumed
    if(direct && ctx.orphan){
        ctx.consumed=true
        actor.scene?.audioDirector?.skillMetric("orphan")
        return
    }
    if(direct && ctx.silent) return
    if(actor.name==="megumin" && source===actor.abilityName) return
    const defense=r.type==="block" || r.absorbed>0
    if(!basic && !defense && !direct && hitFxType!=="fire") return
    if(direct && ctx.victim) ctx.consumed=true
    const w=(direct && ctx.weapon) || profile(actor).weapon || "spirit"
    const specific=hitFxType==="fire"?"fireHit":direct?ctx.specific:undefined
    const cue=contact(w,profile(victim).surface,crit,r,specific)
    victim.scene.audioDirector?.emit(cue,victim,actor,false,victim,ctx?.occurrence?occurrenceId(ctx.occurrence):undefined)
}

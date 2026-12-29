import { AdventureHealthPotion } from "../Adventure/Economy/AdventureHealthPotion"
import { confirmRecovery } from "./ArtifactAudio"
import { isGear } from "./ArtifactAudioCatalog"
import { preparation14 } from "./InfernoNecropolisAudio"
import { heroHeal } from "./HeroAbilityAudio"
import { reaction, signature } from "./BestiaryAudio"
import type { Creature } from "../../creature/Creature"
import type { ResolvedDamage } from "../../creature/components/CreatureDamage"
import type { Cue } from "./AudioCatalog"
import { profile } from "./CombatAudioProfiles"
import { contact, release, impact } from "./CombatAudioResolver"
import type { Weapon } from "./CombatAudioCatalog"
import { hit, type Strike } from "../MonsterAttacks/StrikeGeometry"

import type { MotionSound } from "./PhysicalHeroAudio"
type Manifestation={weapon?:Weapon; specific?:Cue; victim?:Creature; silent?:boolean; defensesOnly?:boolean; consumed?:boolean; occurrence?:object; motion?:MotionSound; orphan?:boolean; point?:{x:number;y:number}}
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
const returns = new WeakMap<Creature,{caster:Creature; id:number; valid:boolean}>()
export function drainReturn(unit: Creature, damage: number, caster:Creature, id:number, valid:boolean) {
    const previous=returns.get(unit)
    returns.set(unit,{caster,id,valid})
    try { unit.heal(damage) } finally {
        if(previous) returns.set(unit,previous)
        else returns.delete(unit)
    }
}
export function pulse<T extends object>(plot:T):T{
    periodicHealing.add(plot)
    return plot
}
const rebirth=new WeakSet<Creature>()
export function rebirthHeal(unit:Creature){
    rebirth.add(unit)
    try { unit.heal(1) } finally { rebirth.delete(unit) }
}
export function confirmHealing(unit: Creature, plot?:{source:string;healer:Creature}){
    if(!plot && AdventureHealthPotion.drinking.has(unit))return
    if(!plot && rebirth.delete(unit))return
    if(plot?.source==="Trait: Holy"){
        unit.scene.audioDirector?.traits?.signal("holyMend",plot.healer,unit)
        return
    }
    if(plot && confirmRecovery(unit,plot)) return
    if(heroHeal(unit,plot))return
    if(plot && plot.healer?.name==="rokmora" && periodicHealing.has(plot)) return
    if(plot && periodicHealing.has(plot) && plot.healer.name==="helyna"){
        const key=plot.source==="Rejuvenation"?"sprout":plot.source==="Regeneração Frenética"?"bearPulse":undefined
        if(key)return unit.scene.audioDirector?.emit(key,unit,plot.healer,false,unit)
    }
    const link=returns.get(unit)
    if(!plot && link) {
        if(link.valid) unit.scene.audioDirector?.emit(link.caster.name==="wraith"?"spectralReturn":"soulReturn",unit,link.caster,false,unit,link.id)
        return
    }
    const cue=healing(plot)
    unit.scene.audioDirector?.emit(cue==="drain" && unit.name==="arthas"?"frostDrain":cue,unit,plot?.healer??unit,false,unit)
}
export function healing(plot?:{source:string}){
    return plot && periodicHealing.has(plot)?"pulse":plot?.source==="Lifesteal"?"drain":"heal"
}
const threatened=new WeakMap<Strike,Set<Creature>>()
export function announce(actor:Creature,strike:Strike,targets:readonly Creature[],specialized=false,bossRotation=false){
    if(!actor.scene?.audioDirector) return
    const inside=targets.filter(t=>t.active && t.health>0 && !t.isInvulnerable && hit(strike,t))
    threatened.set(strike,new Set(inside))
    if(specialized) return
    const preparation=bossRotation?undefined:preparation14(actor.name)
    if(preparation){
        const audio=actor.scene.audioDirector
        const point=strike.points[0]??actor
        const recipients=inside.filter(t=>t.visible && audio.canHear(t,point))
        const victim=recipients.find(t=>t===audio.hero)??recipients[0]
        audio.emit(preparation,point,actor,false,victim,occurrenceId(strike),undefined,recipients)
        return
    }
    if(actor.name==="skeleton_cryomancer") {
        actor.scene.audioDirector.emit("snowWarning",strike.points[0],actor,false,undefined,occurrenceId(strike))
        return
    }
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
            actor.scene.audioDirector?.emit(signature(actor.name)?.attack ?? release(weapon),actor,actor,false,victim)
        return during(actor,{weapon,victim},land)
    }
}
export function confirm(actor:Creature,victim:Creature,r:ResolvedDamage,crit:boolean,basic:boolean,source:string,hitFxType:ResolvedDamage["type"]){
    const ctx=current.get(actor)
    if(ctx?.consumed && ctx.victim===victim && !basic) return
    const direct=ctx && (!ctx.victim || victim===ctx.victim) && !ctx.consumed
    if(direct && ctx.orphan){
        ctx.consumed=true
        actor.scene?.audioDirector?.physicalMetric("orphan")
        return
    }
    if(direct && ctx.silent) return
    if(actor.name==="megumin" && source===actor.abilityName) return
    const defense=r.type==="block" || r.absorbed>0
    if(direct && ctx.defensesOnly && !defense) return
    if(!basic && !defense && !direct && hitFxType!=="fire") return
    if(direct && ctx.victim) ctx.consumed=true
    const w=(direct && ctx.weapon) || profile(actor).weapon || "spirit"
    const specific=(direct?ctx.specific:undefined) ?? (hitFxType==="fire"?"fireHit":undefined)
    const cue=contact(w,profile(victim).surface,crit,r,specific ?? reaction(victim.name,crit))
    const id=ctx?.occurrence?occurrenceId(ctx.occurrence):undefined
    victim.scene.audioDirector?.emit(cue,direct && ctx.point || victim,actor,false,victim,id)
    if(cue==="breach" && direct && specific && isGear(specific))
        victim.scene.audioDirector?.emit(specific,victim,actor,false,victim,id)
    // Cues the adventure score ignores still need the attacker on the impact event.
    return impact(cue)
}

import type {Creature} from "../../creature/Creature"
import type {StatusEffect} from "./StatusEffect"

const active=new WeakMap<Creature,Set<StatusEffect>>()
export function trackSilk(effect:StatusEffect){
    const {user}=effect
    let group=active.get(user)
    if(!group){
        group=new Set()
        active.set(user,group)
    }
    group.add(effect)
}
export function untrackSilk(effect:StatusEffect){
    active.get(effect.user)?.delete(effect)
}
export function expireSilk(user:Creature){
    const effects=active.get(user)
    if(effects)for(const effect of effects)effect.expire()
}

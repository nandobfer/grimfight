import type { Creature } from "../../creature/Creature"
import type { HeroCue } from "./HeroAbilityAudioCatalog"

// Only the exact healing plot is claimed. Nested lifesteal and item heals stay universal.
const confirmations = new WeakMap<object,(unit:Creature)=>void>()
export function healingPlot(healer:Creature, source:string, confirm:(unit:Creature)=>void) {
    const plot={healer,source}
    confirmations.set(plot,confirm)
    return plot
}
export function heroHeal(unit:Creature,plot?:object) {
    const resolve=plot && confirmations.get(plot)
    if(!resolve)return false
    resolve(unit)
    return true
}
export function collective(caster:Creature,key:HeroCue,targets:Creature[]) {
    const audio=caster.scene?.audioDirector
    if(!audio)return
    const visible=targets.filter(t=>audio.canHear(caster,t))
    const recipient=visible.find(t=>t===audio.hero)??visible[0]
    if(recipient)audio.emit(key,recipient,caster,false,recipient,undefined,undefined,visible)
}

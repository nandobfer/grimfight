import type { Creature } from "../../creature/Creature"
import { hit,type Strike } from "../MonsterAttacks/StrikeGeometry"
import { beasts, common13 } from "./FrostForestAudioCatalog"
import type { Cue } from "./AudioCatalog"
import type { AudioDirector } from "./AudioDirector"

type Beast = keyof typeof beasts
export const thematic = new Map((Object.keys(beasts) as Beast[]).map(name=>[name,{
    label:beasts[name], step:`step-${name}`, death:`fall-${name}`, attack:`bite-${name}`,
    reaction:`hurt-${name}`, effects:(common13(name)?[`warn-${name}`,`land-${name}`]:[]) as Cue[],
}] as const))
export const animal = (name:string)=>thematic.get(name as Beast)
export type Binding = {id:number,kind:"root"|"web",remaining:number}
export const bindingByTarget=new WeakMap<Creature,Binding>()

export function speciesSound(actor:Creature,s:Strike,targets:readonly Creature[],phase:"warn"|"land",id:number,
    accepts=(u:Creature)=>u.active && u.health>0 && !u.isInvulnerable){
    const audio=actor.scene?.audioDirector
    if(!common13(actor.name) || !audio)return false
    const hero=audio.hero
    const threatened=(u:Creature)=>hit(s,u) && accepts(u)
    const recipients=hero?targets.filter(threatened):undefined
    const victim=hero && recipients?.includes(hero)?hero:recipients?.[0]??targets.find(threatened)
    const point=phase==="warn" || actor.name==="forest_wolf"?actor:s.points[0]
    audio.emit(`${phase}-${actor.name}`,point,actor,false,victim,id,undefined,recipients)
    return true
}

export function sustain(audio:AudioDirector|undefined,target:Creature,kind:"web"|"root",id:number,valid:()=>boolean){
    const key=`bind:${id}`
    if(!target.active || !target.visible || target.health<=0 || !valid())return audio?.stopPersistent?.(key)
    audio?.layer?.(key,`${kind}-hold`,target,1,undefined,valid)
}

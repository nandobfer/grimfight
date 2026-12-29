import { lairAttack, species16, type LairAttack } from "./DragonsLairCatalog"
import type { Cue } from "./AudioCatalog"
import { royal, type Royal } from "./DungeonAudioCatalog"
import { species14, underworldNames, type UnderworldStrike } from "./InfernoNecropolisCatalog"

export type AnnouncedAttack=Royal|UnderworldStrike|LairAttack
export function announcedAttack(id?:string):id is AnnouncedAttack {
    return royal(id) || lairAttack(id) || (!!id && Object.prototype.hasOwnProperty.call(underworldNames,id))
}
export function nativeSpecies(name:string){
    if(Object.prototype.hasOwnProperty.call(species16,name)) return species16[name as keyof typeof species16]
    return Object.prototype.hasOwnProperty.call(species14,name)?species14[name as keyof typeof species14]:undefined
}
export function rage(name:string){
    if(name==="elder_dragon")return "elderRage"
    if(name==="archdemon")return "demonRage"
    if(name==="lich")return "lichRage"
    if(name==="skeleton_king")return "kingRage"
}
export function preparation14(name:string){
    if(name==="infernal_brute")return "hammerLift"
    if(name==="wraith")return "spectralDraw"
}
// Only instantaneous species actions can travel over the generic combat channel.
export function acceptsSpeciesCue(key:Cue, actor:string, victim:string|undefined, occurrence?:number){
    const target=nativeSpecies(victim??"")
    if(target?.reaction===key)return true
    const species=nativeSpecies(actor)
    if(!species)return false
    if(key===species.attack)return !!victim
    if(key===species.step || key===species.death)return !victim || victim===actor
    if(key==="lichGuard")return actor==="lich" && victim==="skeleton"
    return !!occurrence && (actor==="wraith" || actor==="infernal_brute") &&
        species.effects.some(effect=>key===effect)
}

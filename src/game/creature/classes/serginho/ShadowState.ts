import {CREATURE_PROFILE_KEYS} from '../../CreatureProfile'
import {isSavedItem,itemKey} from '../../../systems/Items/SavedItem'
import {inheritance} from './ShadowRules'
import type {RoyalShadow} from './RoyalGuard'

export function validGuard(value:unknown,species:(name:string)=>boolean,item:(key:string)=>boolean):value is RoyalShadow[]{
    const ids=new Set<string>()
    return Array.isArray(value)&&value.every((s:RoyalShadow)=>{
        if(!s||typeof s.id!=='string'||!s.id||ids.has(s.id))return false
        ids.add(s.id)
        return species(s.species)&&Object.hasOwn(inheritance,s.quality)&&typeof s.boss==='boolean'&&(!s.boss||s.quality==='Soberana')&&
            Number.isSafeInteger(s.order)&&s.order>=0&&typeof s.ability==='string'&&
            [s.hp,s.ad,s.ap,s.strength].every(Number.isFinite)&&s.hp>0&&s.base?.baseMaxHealth>0&&
            CREATURE_PROFILE_KEYS.every(k=>k==='abilityName'||Number.isFinite(s.base[k]))&&
            Array.isArray(s.equipment)&&s.equipment.every(i=>isSavedItem(i)&&item(itemKey(i)))&&
            (!s.position||[s.position.row,s.position.col].every(n=>Number.isSafeInteger(n)&&n>=0))
    })
}

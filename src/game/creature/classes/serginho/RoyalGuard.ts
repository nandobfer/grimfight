import {inheritance,type Quality} from './ShadowRules'
import type {CreatureBaseStats} from '../../CreatureProfile'
import type {BoardCell} from '../../character/BoardPlacement'
import type {SavedItem} from '../../../systems/Items/SavedItem'

export interface RoyalShadow {
    id:string
    species:string
    quality:Quality
    boss:boolean
    order:number
    base:CreatureBaseStats
    equipment:SavedItem[]
    position?:BoardCell
    strength:number
    hp:number
    ad:number
    ap:number
    ability:string
}
export function selectGuard(guard:RoyalShadow[],candidates:RoyalShadow[],limit:number){
    const prior=new Set(guard.map(s=>s.id))
    const winners=[...guard,...candidates].sort((a,b)=>
        b.strength-a.strength || inheritance[b.quality]-inheritance[a.quality] ||
        Number(b.boss)-Number(a.boss) || Number(prior.has(b.id))-Number(prior.has(a.id)) ||
        a.order-b.order || a.id.localeCompare(b.id)
    ).slice(0,limit)
    const vacancies=guard.filter(s=>!winners.includes(s)&&s.position).map(s=>s.position)
    for(const s of winners) s.position??=vacancies.shift()
    return winners
}

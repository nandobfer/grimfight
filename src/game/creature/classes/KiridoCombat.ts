import type {BasicAttackDefense} from '../components/BasicAttackDefense'
export const dualDuration = 5000
export const initialMana = 20
export const auroraAD = .75, auroraAP = .5, reductionPerPoint = 10
export const auroraDamage = (ad:number,ap:number)=>ad*auroraAD+ap*auroraAP
export function instinct(dual:boolean,roll:(faces:number,dice:number)=>number):BasicAttackDefense {
    if(roll(10,1)===10)return {kind:'dodge'}
    return {kind:'parry',percent:roll(4,dual?2:1)*reductionPerPoint}
}

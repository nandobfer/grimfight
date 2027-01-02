import type {BasicAttackDefense} from '../components/BasicAttackDefense'
import type {Creature} from '../Creature'
import {isWithinRange} from '../TargetDistance'
export const auroraFrame=7
export function canStrikeAurora(u:Creature,t:Creature){
    if(!u.active||u.health<=0||!u.attacking||u.frozen||u.attackLocked||!t.canBeTargeted||!u.combat.canLandAttack(t))return false
    const team=u.getEnemyTeam()
    if(!team.contains(t)&&!team.minions?.contains(t))return false
    return u.control ? !!u.control.validFollowUp?.(t) : isWithinRange(u.x,u.y,t.x,t.y,u.calculateAttackRange())
}
export const dualDuration = 5000
export const initialMana = 20
export const auroraAD = .75, auroraAP = .5, reductionPerPoint = 10
export const auroraDamage = (ad:number,ap:number)=>ad*auroraAD+ap*auroraAP
export function instinct(dual:boolean,roll:(faces:number,dice:number)=>number):BasicAttackDefense {
    if(roll(10,1)===10)return {kind:'dodge'}
    return {kind:'parry',percent:roll(4,dual?2:1)*reductionPerPoint}
}

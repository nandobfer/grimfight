export const inheritance = { Comum: .3, Elite: .5, Soberana: 1 }
export type Quality = keyof typeof inheritance
export function quality(face:number,boss=false):Quality|undefined {
    if(face===20)return "Soberana"
    if(!boss && face>=13)return face>=17?"Elite":"Comum"
}
export function chances(n:number){
    const below=(face:number)=>(face/20)**n
    return {success:1-below(12),Comum:below(16)-below(12),Elite:below(19)-below(16),Soberana:1-below(19)}
}
export const capacity=(power:number,base:number)=>base>0?Math.max(0,Math.floor(power/base)):0
export const duration=5000
type Source={attackDamage:number;abilityPower:number;maxHealth:number}
export const contribution={ad:.2,ap:.2,shield:.15,speed:.1}
export function grants(owner:Source,units:readonly Source[]){
    const {ad,ap,shield,speed}=contribution
    return units.reduce((b,u)=>({
        ad:b.ad+u.attackDamage*ad,ap:b.ap+u.abilityPower*ap,
        shield:b.shield+u.maxHealth*shield,speed:b.speed+speed
    }),{ad:owner.attackDamage*ad,ap:owner.abilityPower*ap,shield:owner.maxHealth*shield,speed})
}

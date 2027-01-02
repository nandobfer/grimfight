import type {Creature} from "../../Creature"
import {eligibleVictim,groupOf,vulnerable} from "../LastRites"

export const forms=[
    {key:"filomena",name:"Aranhinha",spell:"Cuspe Venenoso",threshold:0,bonus:0,root:0,web:0},
    {key:"filomena_huntress",name:"Caçadora",spell:"Teia Venenosa",threshold:20,bonus:25,root:1500,web:0},
    {key:"filomena_predator",name:"Predadora",spell:"Ninho da Predadora",threshold:50,bonus:60,root:1500,web:4000},
    {key:"filomena_queen",name:"Rainha Aracne",spell:"Catedral de Seda",threshold:100,bonus:120,root:2000,web:5000},
]
export const share=.25
export function evolution(points:number){
    const index=points>=forms[3].threshold?3:points>=forms[2].threshold?2:points>=forms[1].threshold?1:0
    const extra=Math.max(0,Math.floor((points-forms[3].threshold)/5))
    const label=["I","II","III","IV"][index]+" · "+points+(index===3?` · +${extra}% AP`:`/${forms[index+1].threshold}`)
    return {...forms[index],index,extra,label}
}
export function venom(index:number,power:number){
    const queen=index===3
    return {initial:power*(queen?2.5:1.5),tick:power*(queen?.75:.5),duration:queen?5000:3000}
}
export const radius=128
export function victims(owner:Creature,primary:Creature,index:number){
    const distance=(t:Creature)=>Math.hypot(t.x-primary.x,t.y-primary.y)
    const group=groupOf(primary)
    const others=owner.getEnemyTeam().getChildren(true,true).filter(t=>{
        if(t===primary)return false
        if(index===3)return vulnerable(t)&&(owner.scene.usesBoard!==false || !!group && groupOf(t)===group)
        return eligibleVictim(owner,t)&&distance(t)<=radius
    })
    if(index===2)others.sort((a,b)=>{
        const left=a.control?.encounterId??a.id,right=b.control?.encounterId??b.id
        return distance(a)-distance(b)||(left<right?-1:left>right?1:0)
    })
    return [primary,...(index===2?others.slice(0,3):others)]
}

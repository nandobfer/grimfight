import type {Creature} from "../Creature"

export interface DamageLink {
    distribute(from:Creature,attacker:Creature,amount:number,visited:Set<Creature>):void
}

/** One synchronous damage chain. Deferred reactions retain the flag on their status. */
export class DamageLinks {
    private static readonly links=new WeakMap<Creature,Set<DamageLink>>()
    static derived=false
    static reaction<T>(action:()=>T){
        const previous=this.derived
        this.derived=true
        try{return action()}finally{this.derived=previous}
    }
    static bind(unit:Creature,link:DamageLink){
        const links=this.links.get(unit)??new Set()
        links.add(link)
        this.links.set(unit,links)
    }
    static unbind(unit:Creature,link:DamageLink){
        const links=this.links.get(unit)
        if(links?.delete(link)&&!links.size)this.links.delete(unit)
    }
    static resolve(unit:Creature,attacker:Creature,amount:number){
        const links=this.links.get(unit)
        if(!links||this.derived)return
        const visited=new Set([unit])
        this.reaction(()=>{
            for(const link of [...links])link.distribute(unit,attacker,amount,visited)
        })
    }
}

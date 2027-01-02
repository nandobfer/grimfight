import type {Creature} from "../../../creature/Creature"
import {Filomena} from "../../../creature/classes/Filomena"
import {FilomenaWeb} from "../../../creature/classes/filomena/FilomenaWeb"
import {FilomenaWebFx} from "../../../fx/FilomenaWebFx"
import {evolution} from "../../../creature/classes/filomena/FilomenaRules"

type Thread=[number,number]
export type SilkFrame={owner:number;points:number;members:number[];remaining:number;radial:boolean;pulses:Thread[];origin?:{x:number;y:number}}

/** The same actor projection as the regular frame bounds every reference. */
export class AdventureSilk {
    private readonly pulses=new Map<Creature,[Creature,Creature][]>()
    readonly pulse=(owner:Creature,from:Creature,to:Creature)=>{
        if(!owner.visible||!from.visible||!to.visible)return
        const pending=this.pulses.get(owner)??[]
        pending.push([from,to])
        this.pulses.set(owner,pending)
    }
    capture(actors:Creature[],visible:number[],full:boolean){
        const rows:SilkFrame[]=[]
        const index=(u:Creature)=>visible.find(i=>actors[i]===u)
        for(const owner of visible){
            const u=actors[owner]
            if(!(u instanceof Filomena))continue
            const web=u.web?.members.size?u.web:undefined
            const pulses:Thread[]=[]
            if(!full)for(const [from,to] of this.pulses.get(u)??[]){
                const a=index(from),b=index(to)
                if(a!==undefined&&b!==undefined)pulses.push([a,b])
            }
            rows.push({owner,points:u.evolution.points,remaining:web?.remaining??0,radial:!!web?.radial,
                origin:web?.radial?web.origin:undefined,
                members:web?[...web.members].flatMap(t=>index(t)??[]):[],pulses})
        }
        if(!full)this.pulses.clear()
        return rows.length?rows:undefined
    }
    apply(actors:Creature[],observed:Set<Creature>,rows:SilkFrame[]|undefined,full:boolean){
        for(const u of actors){
            if(!(u instanceof Filomena)||!u.scene.isAdventureReplica)continue
            const row=Array.isArray(rows)&&observed.has(u)?rows.find(r=>r&&actors[r.owner]===u):undefined
            if(!row||!Number.isSafeInteger(row.points)||row.points<0){
                u.replicaObserved=false
                u.clearReplicaPulses()
                u.web?.destroy()
                u.web=undefined
                continue
            }
            // Host supplied the actual HP and attributes; only project the form here.
            u.replicaObserved=true
            if(row.points!==u.evolution.points){
                u.evolution.points=row.points
                u.evolution.form=evolution(row.points)
                u.showEvolution()
            }
            const members=new Set<Creature>()
            const active=u.active&&Array.isArray(row.members)&&Number.isFinite(row.remaining)&&row.remaining>0&&row.remaining<=5000
            if(active)
                for(const i of row.members){
                    const t=actors[i]
                    if(t?.active&&observed.has(t)&&t.team!==u.team)members.add(t)
                }
            const web=u.web
            const origin=row.origin&&Number.isFinite(row.origin.x)&&Number.isFinite(row.origin.y)?row.origin:undefined
            if(active&&!full&&web&&web.radial===row.radial&&(!origin||origin.x===web.origin.x&&origin.y===web.origin.y)){
                for(const t of web.members)if(!members.has(t)){
                    web.members.delete(t)
                    web.fx.remove(t)
                }
                for(const t of members)web.members.add(t)
                web.syncRemaining(row.remaining)
            }else{
                web?.destroy()
                u.web=active?new FilomenaWeb(u,[...members],row.remaining,row.radial===true,origin):undefined
            }
            // A hit can arrive after the web has expired. Keep only its visual until it finishes.
            if(full)u.clearReplicaPulses()
            else if(Array.isArray(row.pulses))for(const edge of row.pulses){
                if(!Array.isArray(edge))continue
                const from=actors[edge[0]],to=actors[edge[1]]
                if(observed.has(from)&&observed.has(to)&&from!==to&&from.team!==u.team&&to.team!==u.team){
                    u.replicaPulses??=new FilomenaWebFx(u,new Set(),false)
                    u.replicaPulses.pulse(from,to)
                }
            }
        }
    }
}

import type { Creature } from "../../../creature/Creature"
import type { Game } from "../../../scenes/Game"
import { bindingByTarget,sustain,type Binding } from "../../Audio/FrostForestAudio"
import type { AdventureSession } from "./AdventureSession"

type Layer=Binding & {index:number}
type Frame={at:number,layers:Layer[]}

/** Only the continuous part can be recovered from a snapshot. */
export class AdventureFrostForestAudio {
    private live=new Map<number,Layer>()
    constructor(private game:Game,private session:AdventureSession,private actors:Creature[]){}
    capture():Frame|undefined{
        const layers:Layer[]=[]
        this.actors.forEach((u,index)=>{
            const b=bindingByTarget.get(u)
            if(u.visible && u.active && b)layers.push({...b,index})
        })
        if(layers.length)return {at:performance.now(),layers}
    }
    receive(frame?:Frame){
        const next=new Map<number,Layer>()
        if(frame && Number.isFinite(frame.at) && Array.isArray(frame.layers)){
            const clock=this.game.combatClock
            const age=this.session.hostAge(frame.at,"upper")*clock.speed
            for(const b of frame.layers){
                if(!b || !Number.isSafeInteger(b.index)|| !this.actors[b.index] ||
                    !Number.isSafeInteger(b.id)|| b.id<=0 || !Number.isFinite(b.remaining) ||
                    !(b.remaining>age) || age<0 || (b.kind!=="root" && b.kind!=="web"))continue
                const remaining=clock.nowMs+b.remaining-age
                const old=this.live.get(b.id)
                if(old && old.index===b.index && old.kind===b.kind){
                    old.remaining=Math.min(old.remaining,remaining)
                    next.set(b.id,old)
                }else next.set(b.id,{...b,remaining})
            }
        }
        for(const [id,b] of this.live)if(next.get(id)!==b)this.game.audioDirector?.stopPersistent(`bind:${id}`)
        this.live=next
    }
    reveal(observed:Set<Creature>){
        for(const [id,b] of this.live){
            const u=this.actors[b.index]
            const valid=()=>this.live.get(id)===b && this.actors[b.index]===u && observed.has(u) &&
                !!(b.kind==="root"?u.rooted:u.webbed) && this.game.combatClock.nowMs<b.remaining
            if(u)sustain(this.game.audioDirector,u,b.kind,id,valid)
            else this.game.audioDirector?.stopPersistent(`bind:${id}`)
        }
    }
}

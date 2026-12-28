import type { Game } from "../../../scenes/Game"
import type { Creature } from "../../../creature/Creature"
import { antonioVisuals, maricuriVisuals, nalaVisuals, poisonVisuals } from "../../../fx/visual/EffectVisualRegistry"
import { presentation,type Flow,type Source } from "../../Audio/PoisonAbilityAudio"
import { poisonSounds } from "../../Audio/PoisonAudioCatalog"

const primary=new Map<string,Flow>([
    [antonioVisuals.antling.textureKey,"swarm"],
    [maricuriVisuals.gas.textureKey,"acidGas"],
    [poisonVisuals.gas.textureKey,"trailGas"],
    [poisonVisuals.bubble.textureKey,"novaFlow"],
    [nalaVisuals.head.textureKey,"snakeFlow"],
])
export type Attribution=[owner:number,occurrence:number,victim?:number]
type Member={source:Source;release?:(cancel?:boolean)=>void}

/** State is staged by apply(), then authorized by the same reveal as instantaneous events. */
export class AdventurePoisonAudio {
    private members=new Map<number,Member>()
    constructor(private scene:Game,private actors:Creature[]){}
    capture(sprite:object):Attribution|undefined{
        const s=presentation.get(sprite)
        if(!s || !s.owner.visible || (s.victim && !s.victim.visible)) return
        const index=this.actors.indexOf(s.owner)
        if(index<0) return
        if(!s.victim) return [index,s.id]
        const victim=this.actors.indexOf(s.victim)
        if(victim>=0) return [index,s.id,victim]
    }
    stage(id:number,texture:string,x:number,y:number,ref?:Attribution){
        const key=primary.get(texture)
        const old=this.members.get(id)
        if(key && Array.isArray(ref) && ref.length===(key==="swarm"?3:2) && ref.every(Number.isSafeInteger) &&
            ref[1]>0 && Math.max(Math.abs(x),Math.abs(y))<=1e5){
            const owner=this.actors[ref[0]],victim=ref[2]===undefined?undefined:this.actors[ref[2]]
            if(owner?.name===poisonSounds[key].owner && (key!=="swarm"||victim)){
                const prev=old?.source
                if(prev && prev.key===key && prev.owner===owner && prev.id===ref[1] && prev.victim===victim){
                    prev.point={x,y}
                    return
                }
                old?.release?.(true)
                this.members.set(id,{source:{key,owner,victim,id:ref[1],point:{x,y}}})
                return
            }
        }
        if(old) this.remove(id)
    }
    remove(id:number){
        this.members.get(id)?.release?.()
        this.members.delete(id)
    }
    reveal(seen:ReadonlySet<Creature>){
        for(const m of this.members.values()){
            const {owner,victim,point}=m.source
            const audio=this.scene.audioDirector
            if(seen.has(owner)&&owner.visible&&(!victim||(victim.visible&&seen.has(victim)))&&audio?.canHear(owner,point))
                m.release??=audio.poison?.add(m.source)
            else {
                m.release?.(true)
                m.release=undefined
            }
        }
    }
    clear(){
        for(const m of this.members.values()) m.release?.(true)
        this.members.clear()
    }
}

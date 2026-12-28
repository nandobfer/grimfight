import type { Creature } from "../../creature/Creature"
import type { Game } from "../../scenes/Game"
import type { Point } from "./AudioCatalog"
import type { AudioDirector } from "./AudioDirector"
import { occurrenceId } from "./CombatAudio"
import type { PoisonCue } from "./PoisonAudioCatalog"

export type Flow = "novaFlow"|"snakeFlow"|"swarm"|"trailGas"|"acidGas"
export type Source = {owner:Creature; key:Flow; id:number; point:Point; victim?:Creature; strength?:number}
export const presentation = new WeakMap<object,Source>()
type LocalSource=Source & {release?:()=>void}
const restoring=new WeakMap<Game,Set<LocalSource>>()

/** Adventure restores other actions before audio is attached. Collect only surviving flows. */
export function restoringFlows(scene:Game,restore:()=>void){
    const sources=new Set<LocalSource>()
    restoring.set(scene,sources)
    try { restore() } finally { restoring.delete(scene) }
    return (audio?:AudioDirector)=>{
        for(const source of sources) source.release=audio?.poison?.add(source)
        sources.clear()
    }
}

export function signal(owner:Creature,key:PoisonCue,point:Point=owner,victim?:Creature,event:object={},valid?:()=>boolean){
    owner.scene?.audioDirector?.emit(key,point,owner,false,victim,occurrenceId(event),undefined,undefined,valid)
}

/** The logical member owns removal. Only its primary rendering carries the network reference. */
export function follow(owner:Creature,key:Flow,event:object,point:Point,sprite?:object,victim?:Creature,strength=1){
    const source:LocalSource={owner,key,id:occurrenceId(event),point,victim,strength}
    if(sprite) presentation.set(sprite,source)
    const pending=restoring.get(owner.scene)
    if(pending) pending.add(source)
    else source.release=owner.scene?.audioDirector?.poison?.add(source)
    return ()=>{
        if(sprite) presentation.delete(sprite)
        pending?.delete(source)
        source.release?.()
    }
}

export class PoisonAbilityAudio {
    private groups=new Map<string,Set<Source>>()
    private retryAt=new Map<string,number>()
    constructor(private audio:AudioDirector){}
    add(source:Source){
        const name=`${source.key}:${source.id}`
        const group=this.groups.get(name)??new Set<Source>()
        this.groups.set(name,group)
        group.add(source)
        return (cancel=false)=>{
            if(!group.delete(source) || group.size || this.groups.get(name)!==group) return
            this.groups.delete(name)
            this.retryAt.delete(name)
            this.audio.stopPersistent(name,!cancel)
            if(source.key==="novaFlow"||source.key==="snakeFlow") this.audio.finishFlight(source.id)
        }
    }
    flying(id:number){
        return this.groups.has(`novaFlow:${id}`)||this.groups.has(`snakeFlow:${id}`)
    }
    clear(){
        for(const name of this.groups.keys()) this.audio.stopPersistent(name)
        this.groups.clear()
        this.retryAt.clear()
    }
    private visible(s:Source){
        return (s.key!=="swarm" || (s.owner.active && s.victim?.active!==false)) && this.audio.canHear(s.owner,s.point) &&
            (!s.victim || this.audio.sees(s.victim))
    }
    private valid(name:string){
        const members=this.groups.get(name)
        if(members) for(const member of members) if(this.visible(member)) return true
        return false
    }
    update(){
        for(const [name,members] of this.groups){
            let x=0,y=0,count=0,strength=0,first:Source|undefined
            for(const s of members){
                if(!this.visible(s)) continue
                first??=s
                x+=s.point.x
                y+=s.point.y
                strength=Math.max(strength,s.strength??1)
                count++
            }
            if(!first || !this.audio.audible("combat")) {
                this.retryAt.delete(name)
                this.audio.stopPersistent(name)
                continue
            }
            if((this.retryAt.get(name)??0)>performance.now()) continue
            const center={x:x/count,y:y/count}
            this.audio.layer(name,first.key,this.audio.sees(center)?center:first.point,Math.min(1.2,strength+.04*(count-1)),
                undefined,()=>this.valid(name),()=>{
                    if(this.groups.get(name)===members) this.retryAt.set(name,performance.now()+300)
                })
        }
    }
}

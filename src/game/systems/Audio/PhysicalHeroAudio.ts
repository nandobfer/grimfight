import type { Creature } from "../../creature/Creature"
import type { AudioDirector } from "./AudioDirector"
import type { Point } from "./AudioCatalog"
import { physicalSounds, technique, type PhysicalCue } from "./PhysicalHeroAudioCatalog"

export type Source = Point & {active:boolean; visible:boolean}
type Track = {key:PhysicalCue; actor:Creature; source:Source; target?:Source; retry:number; sounded:boolean; expires:number}
export type MotionSound = (()=>void) & { live:()=>boolean }

/** The host publishes live bindings even when its own mixer is muted. */
export class PhysicalHeroAudio {
    readonly tracks=new Map<number,Track>()
    private serial=0
    constructor(private audio:AudioDirector){}

    follow(key:PhysicalCue,actor:Creature,source:Source,target?:Source):MotionSound {
        const id=++this.serial
        this.bind(id,key,actor,source,target)
        const stop=()=>{
            if(key==="rageHeart" && actor.active && actor.health>0 && this.tracks.delete(id)){
                this.audio.fadePhysical(`physical:${id}`)
            }else this.stop(id)
        }
        return Object.assign(stop,{live:()=>this.tracks.has(id)})
    }
    bind(id:number,key:PhysicalCue,actor:Creature,source:Source,target?:Source,expires=Infinity){
        const old=this.tracks.get(id)
        if(old?.source===source && old.key===key && old.actor===actor && old.target===target){
            old.expires=expires
            return
        }
        if(old)this.stop(id)
        this.tracks.set(id,{key,actor,source,target,retry:0,sounded:false,expires})
    }
    visible(t:Track){
        return t.source.active && t.source.visible && t.actor.visible && this.audio.canHear(t.actor,t.source)
            && (!t.target || (t.target.visible && this.audio.sees(t.target)))
    }
    tick=()=>{
        for(const [id,t] of this.tracks){
            if(performance.now()>=t.expires || !t.source.active || (t.key==="kiMist" && !t.target?.active) ||
                (t.key==="rageHeart" && t.actor.health<=0)){
                this.stop(id)
                continue
            }
            const loop=`physical:${id}`
            if(!this.visible(t) || !this.audio.audible("combat")){
                this.audio.stopPersistent(loop)
                t.retry=0
                continue
            }
            const point=t.key==="kiMist" && t.target
                ? {x:(t.source.x+t.target.x)/2,y:(t.source.y+t.target.y)/2}
                : t.source
            if(this.audio.movePhysical(loop,point,physicalSounds[t.key].gain))continue
            const now=performance.now()
            if(now<t.retry || !this.audio.mixer?.canStartPhysical(t.key))continue
            t.retry=now+350
            this.audio.play(t.key,point,t.actor,false,{
                loop,priority:4,layer:{point,level:1},
                valid:()=>this.tracks.get(id)===t && performance.now()<t.expires && this.visible(t),
                started:()=>{
                    if(!t.sounded && technique(t.key)?.phase==="motion")this.audio.physicalMetric("motion")
                    t.sounded=true
                },
            })
        }
    }
    stop(id:number){
        this.tracks.delete(id)
        this.audio.stopPersistent(`physical:${id}`)
    }
    reset=()=>{
        for(const id of this.tracks.keys())this.stop(id)
    }
}

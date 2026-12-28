import type { Creature } from "../../creature/Creature"
import type { AudioDirector } from "./AudioDirector"
import type { SynergyMetric } from "./TraitAudioMetrics"
import { difference, manifestations, stages, transitions, type Stage } from "./TraitAudioMap"
import { traitCue, type TraitCue } from "./TraitSounds"
import { occurrenceId } from "./CombatAudio"
import { isFeralThreatened } from "../Traits/formulas/FeralTraitFormulas"

type Threat={id:number; retiring?:boolean}
export type FeralFrame={index:number; id:number}
export class TraitAudio {
    private previous?:Map<string,number>
    private pending?:readonly Stage[]
    private generation=0
    private threats=new Map<Creature,Threat>()
    private souls=new WeakSet<Creature>()
    private revivals=new WeakMap<Creature,number>()
    private fire=new WeakMap<Creature,WeakSet<Creature>>()
    private feralMembers=new WeakSet<Creature>()
    constructor(private director:AudioDirector,private metric:(key:SynergyMetric,count?:number)=>void){}

    warm(){
        if(!this.previous)return
        this.director.warmPanel(transitions)
        for(const name of this.previous?.keys()??[])this.director.warmTraits(manifestations[name]??[])
    }
    baseline(traits:readonly Stage[]){
        this.generation++
        this.pending=undefined
        this.previous=stages(traits)
        this.warm()
    }
    // A single drop can rebuild both sides of a swap, then roll back.
    prepare(traits:readonly Stage[]){
        if(!this.pending)queueMicrotask(()=>{
            const final=this.pending
            this.pending=undefined
            if(final && !this.director.life.disposed)this.commit(final)
        })
        this.pending=traits
    }
    commit(traits:readonly Stage[]){
        if(!this.previous)return this.baseline(traits)
        const next=stages(traits)
        const {key,count}=difference(this.previous,next)
        this.previous=next
        if(!key)return this.metric("synergy_recompute")
        if(count>1)this.metric("synergy_grouped",count-1)
        this.warm()
        const generation=this.generation
        let settled=false
        const outcome=(started:boolean)=>{
            if(!settled)this.metric(started?"synergy_played":"synergy_dropped")
            else if(started)this.metric("synergy_duplicate")
            settled=true
        }
        this.director.play(key,undefined,undefined,false,{
            valid:()=>this.generation===generation,
            started:()=>outcome(true),rejected:()=>outcome(false),
        })
    }
    started(key:TraitCue){
        if(!transitions.includes(key))this.metric("synergy_combat")
        let peak=0
        for(const voice of this.director.mixer?.voices??[])if(!voice.preview && traitCue(voice.key))peak++
        if(peak)this.metric("synergy_peak",peak)
    }
    // Only suppress a second ignition for the same actor and target within this cast.
    fireContact(actor:Creature,target:Creature){
        let targets=this.fire.get(actor)
        if(!targets){
            this.fire.set(actor,targets=new WeakSet())
            queueMicrotask(()=>this.fire.delete(actor))
        }
        targets.add(target)
    }
    signal(key:TraitCue,actor:Creature,target=actor){
        if(key==="incendiaryIgnite" && this.fire.get(actor)?.has(target))return
        const id=(key==="deathRebirth" ? this.revivals.get(actor) : undefined) ?? occurrenceId({})
        if(key==="deathMark")this.revivals.set(actor,id)
        if(key==="deathRebirth")this.revivals.delete(actor)
        this.director.emit(key,target,actor,false,target,id)
    }
    absorb(actor:Creature,dead:Creature){
        if(dead.master || this.souls.has(dead) || !actor.active || actor.visible===false || !this.director.canHear(actor,dead))return
        this.souls.add(dead)
        queueMicrotask(()=>this.souls.delete(dead))
        this.director.emit("clericSouls",actor,actor,false,dead,occurrenceId({}))
    }
    bind(actor:Creature){
        this.feralMembers.add(actor)
        // Adventure restores proportional health after applying all modifiers.
        if(actor.adventureCombat)queueMicrotask(()=>{
            if(!this.director.life.disposed && this.feralMembers.has(actor) && actor.active &&
                actor.scene?.state==="fighting" && isFeralThreatened(actor.health,actor.maxHealth))this.enter(actor,false)
        })
    }
    enter(actor:Creature,announce:boolean){
        const known=this.threats.get(actor)
        if(known){known.retiring=false;return}
        const threat={id:occurrenceId({})}
        this.threats.set(actor,threat)
        this.follow(actor,threat)
        if(announce && this.threats.has(actor))this.director.emit("feralEnter",actor,actor,false,actor,threat.id)
    }
    retire(actor:Creature){
        this.feralMembers.delete(actor)
        const threat=this.threats.get(actor)
        if(!threat)return
        threat.retiring=true
        queueMicrotask(()=>{
            if(!threat.retiring || this.threats.get(actor)!==threat)return
            if(this.feralMembers.has(actor) && actor.active && isFeralThreatened(actor.health,actor.maxHealth))
                threat.retiring=false
            else this.leave(actor,false)
        })
    }
    leave(actor:Creature,natural:boolean){
        const threat=this.threats.get(actor)
        if(!threat)return
        this.threats.delete(actor)
        this.director.stopPersistent(`feral:${threat.id}`)
        if(natural)this.director.emit("feralExit",actor,actor,false,actor,threat.id)
    }
    private follow(actor:Creature,threat:Threat){
        const loop=`feral:${threat.id}`
        if(!actor.active || actor.health<=0)return this.leave(actor,false)
        if(actor.visible===false || !this.director.canHear(actor,actor))return this.director.stopPersistent(loop)
        this.director.startPersistent(loop,"feralThreat",actor,actor)
        this.director.movePersistent(loop,actor,1)
    }
    sync(){
        for(const [actor,threat] of this.threats)this.follow(actor,threat)
    }
    clear(){
        this.feralMembers=new WeakSet()
        this.revivals=new WeakMap()
        for(const actor of this.threats.keys())this.leave(actor,false)
    }
    capture(actors:readonly Creature[]){
        const frame:FeralFrame[]=[]
        for(const [actor,{id}] of this.threats){
            const index=actors.indexOf(actor)
            if(index>=0 && actor.visible && actor.active && this.director.canHear(actor,actor))frame.push({index,id})
        }
        return frame
    }
    apply(frame:FeralFrame[],actors:readonly Creature[],observed:ReadonlySet<Creature>,eligible:(actor:Creature)=>boolean){
        const next=new Map<Creature,Threat>(),ids=new Set<number>()
        if(Array.isArray(frame))for(const row of frame.slice(0,observed.size)){
            if(!row || !Number.isSafeInteger(row.id)||row.id<=0||ids.has(row.id)||!Number.isSafeInteger(row.index))continue
            const actor=actors[row.index]
            if(!actor?.active || !actor.visible || !observed.has(actor) || !eligible(actor) || next.has(actor))continue
            if([...this.threats].some(([unit,t])=>unit!==actor && t.id===row.id))continue
            ids.add(row.id)
            next.set(actor,{id:row.id})
        }
        for(const [actor,{id}] of this.threats)if(next.get(actor)?.id!==id)this.leave(actor,false)
        this.threats=next
        this.sync()
    }
}

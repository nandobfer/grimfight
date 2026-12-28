import type { Creature } from "../../creature/Creature"
import type { Game } from "../../scenes/Game"
import type { AudioDirector } from "./AudioDirector"
import { occurrenceId } from "./CombatAudio"
import { fireKeys, fireSounds } from "./FireAudioCatalog"

export type FirePhase = {
    key:"fireRayFlow"|"lavaBody"|"flameSlashDraw"
    actor:Creature
    victim?:Creature
    id:number
    until:number
    resumed:boolean
}
type State = FirePhase & {started?:boolean; retry?:number; generation?:number}
// Adventure restores pending actions before installing the director.
const pending = new WeakMap<Game,Set<FirePhase>>()
export function beginFire(actor:Creature,key:"fireRayFlow"|"flameSlashDraw",victim:Creature|undefined,duration:number,resumed=false){
    const scene=actor.scene
    const phases=pending.get(scene)??new Set<FirePhase>()
    pending.set(scene,phases)
    const phase:FirePhase={actor,key,victim,id:occurrenceId({}),until:(scene.combatClock?.nowMs??0)+duration,resumed}
    phases.add(phase)
    scene.audioDirector?.fire?.add(phase)
    return (completed=false)=>{
        if(!phases.delete(phase))return
        scene.audioDirector?.fire?.end(phase.id,completed)
    }
}

export class FireAbilityAudio {
    readonly phases=new Map<number,State>()
    private lava=new WeakMap<Creature,number>()
    private warmed=new Set<string>()
    constructor(private scene:Game,private director:AudioDirector){
        for(const phase of pending.get(scene)??[]) this.phases.set(phase.id,{...phase,resumed:true})
        director.life.on(scene.events,"postupdate",()=>this.tick())
        director.life.on(scene.events,"gamestate",(state:string)=>{if(state==="idle")this.clear()})
        director.life.add(()=>this.clear())
    }
    clear(){
        for(const id of this.phases.keys())this.end(id)
        this.warmed.clear()
    }
    add(phase:FirePhase){
        if(this.phases.has(phase.id))return
        const state={...phase}
        this.phases.set(state.id,state)
        if(!this.scene.isAdventureReplica)this.scene.events.emit("fire-transition",state,"start")
        this.update(state)
    }
    end(id:number,completed=false){
        const state=this.phases.get(id)
        if(!state)return
        this.phases.delete(id)
        if(state.key==="lavaBody")this.lava.delete(state.actor)
        if(!this.scene.isAdventureReplica)this.scene.events.emit("fire-transition",state,completed?"finish":"interrupt")
        const loop=`fire:${id}`
        this.director.stopPersistent(loop)
        if(state.key==="fireRayFlow" && state.started && !this.director.debug){
            this.scene.events.emit("audio-metric","skill_fire_channels")
            for(const voice of this.director.mixer?.voices??[])if(voice.loopId===loop){
                this.scene.events.emit("audio-metric","skill_fire_residual")
                break
            }
        }
    }
    private tick(){
        const {scene,director}=this
        if(!scene.isAdventureReplica && scene.state!=="fighting"){
            if(this.phases.size)this.clear()
            return
        }
        for(const actor of scene.playerTeam?.getChildren?.()??[]){
            if(!actor.active || !actor.visible)continue
            if(!this.warmed.has(actor.name) && director.audible("combat")){
                this.warmed.add(actor.name)
                for(const key of fireKeys)if(fireSounds[key].owner===actor.name)
                    for(const file of fireSounds[key].files) void director.mixer?.cache.get(file)
            }
            if(!scene.isAdventureReplica && actor.name==="ragnaros" && !this.lava.has(actor) &&
                (!actor.control || actor.adventureCombat?.fighting)){
                const id=occurrenceId({})
                this.lava.set(actor,id)
                this.add({key:"lavaBody",actor,id,until:Infinity,resumed:false})
            }
        }
        for(const state of this.phases.values())this.update(state)
    }
    private update(s:State){
        const {actor,victim,key,id}=s
        const d=this.director, loop=`fire:${id}`
        if(!actor.active || (victim && !victim.active && key==="fireRayFlow") ||
            (key==="lavaBody" && !this.scene.isAdventureReplica && actor.control && !actor.adventureCombat?.fighting) ||
            (this.scene.isAdventureReplica && performance.now()>=s.until)) return this.end(id)
        if(!actor.visible || !d.audible("combat",false) || !d.sees(actor) || (victim && (!victim.visible || !d.sees(victim)))){
            d.stopPersistent(loop)
            s.retry=undefined
            s.resumed=true
            return
        }
        if(d.moveFire(loop,actor,key))return
        if(s.resumed && key==="flameSlashDraw")return
        if(s.generation===d.generation && s.retry && performance.now()<s.retry)return
        s.generation=d.generation
        s.retry=performance.now()+400
        d.play(key,actor,actor,false,{loop,victim,resumed:s.resumed,
            started:()=>{s.started=true},
            priority:key==="lavaBody"?4:undefined,
            valid:()=>this.phases.get(id)===s && actor.active && actor.visible &&
                (!victim || victim.visible) && (!this.scene.isAdventureReplica || performance.now()<s.until),
            timing:s.resumed?()=>({offset:.1}):undefined})
        s.resumed=true
    }
}

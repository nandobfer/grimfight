import type { Creature } from "../../../creature/Creature"
import { YUE_FIRE_RAY_DURATION_MS } from "../../../creature/classes/YueFireRay"
import { FANDRAL_FLAME_SLASH_DURATION_MS } from "../../../creature/classes/FandralFlameSlash"
import type { Game } from "../../../scenes/Game"
import type { FirePhase } from "../../Audio/FireAbilityAudio"
import { fireSounds } from "../../Audio/FireAudioCatalog"
import type { AdventureSession } from "./AdventureSession"

type Row = {key:FirePhase["key"]; id:number; actor:number; victim?:number; remaining:number}
type Packet = {seq:number; sent:number; phase:"start"|"finish"|"interrupt"|"sync"|"update"; rows:Row[]}

/** Control and world frames share an audio sequence: a late start cannot undo a stop. */
export class AdventureFireAudio {
    private sequence=0
    private queued?:Packet
    // Occurrence IDs increase on the host. Omission for visibility does not undo an onset.
    private presented=new WeakMap<Creature,number>()
    constructor(private game:Game, private session:AdventureSession,private actors:Creature[]){
        if(session.host)game.events.on("fire-transition",this.transition)
    }
    private transition=(_:FirePhase,phase:Packet["phase"])=>{
        this.session.send("fire",this.capture(phase))
    }
    capture(phase:Packet["phase"]):Packet {
        const rows:Row[]=[]
        const audio=this.game.audioDirector
        for(const s of audio?.fire?.phases.values()??[]){
            const actor=this.actors.indexOf(s.actor)
            const victim=s.victim?this.actors.indexOf(s.victim):undefined
            if(actor<0 || (s.key!=="lavaBody" && !s.victim) || !s.actor.visible || !audio?.sees(s.actor) ||
               (s.victim && (!s.victim.visible || victim===-1 || !audio.sees(s.victim))))continue
            const remaining=s.key==="lavaBody"?0:Math.max(0,s.until-this.game.combatClock.nowMs)
            rows.push({actor,victim,key:s.key,id:s.id,remaining})
        }
        return {seq:++this.sequence,sent:performance.now(),phase,rows}
    }
    receive(data:unknown){
        const p=data as Packet
        if(!p || this.session.host || !Number.isSafeInteger(p.seq) || p.seq<=this.sequence ||
            !Number.isFinite(p.sent) || p.sent<0 || !Array.isArray(p.rows) || p.rows.length>this.actors.length*2 ||
            !["start","finish","interrupt","update","sync"].includes(p.phase))return
        const ids=new Set<number>()
        for(const r of p.rows){
            if(!r || !Number.isSafeInteger(r.id) || r.id<=0 || !Number.isSafeInteger(r.actor) ||
                !["fireRayFlow","lavaBody","flameSlashDraw"].includes(r.key) ||
                this.actors[r.actor]?.name!==fireSounds[r.key].owner ||
                (r.victim!==undefined && (!Number.isSafeInteger(r.victim) || !this.actors[r.victim] || r.victim===r.actor)) ||
                (r.key!=="lavaBody" && r.victim===undefined) || ids.has(r.id) ||
                (r.key==="lavaBody" && r.victim!==undefined) ||
                !Number.isFinite(r.remaining) || r.remaining<0 ||
                r.remaining>(r.key==="lavaBody"?0:r.key==="fireRayFlow"?YUE_FIRE_RAY_DURATION_MS:FANDRAL_FLAME_SLASH_DURATION_MS))return
            ids.add(r.id)
        }
        this.sequence=p.seq
        this.queued=p
        const fire=this.game.audioDirector?.fire
        for(const id of fire?.phases.keys()??[])if(!ids.has(id))fire?.end(id,p.phase==="finish")
    }
    reveal(observed:ReadonlySet<Creature>){
        const p=this.queued
        const audio=this.game.audioDirector
        if(!p || !audio?.fire)return
        this.queued=undefined
        const age=this.session.hostAge(p.sent)
        const now=performance.now()
        const visible=(u:Creature)=>u.active && u.visible && Number.isFinite(u.x) && Number.isFinite(u.y) &&
            observed.has(u) && audio.sees(u)
        for(const row of p.rows){
            const {id,key}=row
            const actor=this.actors[row.actor], victim=row.victim===undefined?undefined:this.actors[row.victim]
            const last=this.presented.get(actor)??0
            if(id>last)this.presented.set(actor,id)
            const remaining=(key==="lavaBody"?400:row.remaining)-age
            if(!actor || !visible(actor) || (row.victim!==undefined && (!victim || !visible(victim))) || !(remaining>0)){
                audio.fire.end(id)
                continue
            }
            const old=audio.fire.phases.get(id)
            if(old){
                if(old.actor===actor && old.victim===victim && old.key===key)old.until=now+remaining
                else audio.fire.end(id)
                continue
            }
            const resumed=p.phase==="sync" || id<=last || age>100
            if(key!=="flameSlashDraw" || !resumed)audio.fire.add({id,key,actor,victim,resumed,until:now+remaining})
        }
    }
    reset(){
        this.queued=undefined
        if(!this.session.host)this.game.audioDirector?.fire?.clear()
    }
    dispose(){
        this.game.events.off("fire-transition",this.transition)
        this.reset()
    }
}

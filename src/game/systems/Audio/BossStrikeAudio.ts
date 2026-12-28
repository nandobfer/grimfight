import type { Creature } from "../../creature/Creature"
import { hit, type Strike } from "../MonsterAttacks/StrikeGeometry"
import { sounds } from "./AudioCatalog"
import { royal } from "./DungeonAudioCatalog"
import { announcedAttack, type AnnouncedAttack } from "./InfernoNecropolisAudio"
import { regionFor, WarningSample } from "./InfernoNecropolisMetrics"
import { infernal } from "./InfernoNecropolisCatalog"
import { isStrike13, type Strike13 } from "./FrostForestAudioCatalog"
import type { Voice } from "./AudioMixer"

// One presenter per rotation (including a lineage), or per Tower caster.
export class BossStrikeAudio {
    private sequence=-1
    private resolved=-1
    private due=0
    private warning?:Voice
    private build?:Voice
    private speed=0
    private epoch=-1
    private token=0
    private buildToken=0
    private announced=false
    private caster?:Creature
    private attack?:AnnouncedAttack|Strike13
    private theme?:string
    private sample?:WarningSample
    private audible(actor:Creature,s:Strike,requireRunning=true){
        const audio=actor.scene?.audioDirector
        return actor.active && actor.visible && !actor.frozen && actor.health>0 &&
            audio?.audible("combat",requireRunning) && audio.canHear(actor,s.origin)
    }
    private victim(actor:Creature,s:Strike){
        const hero=actor.scene.audioDirector?.hero
        const threatened=(u:Creature)=>u.active && u.visible && u.health>0 && !u.isInvulnerable && hit(s,u)
        return hero ? (threatened(hero)?hero:undefined) : actor.getEnemyTeam().getChildren(true,true).find(threatened)
    }
    private position(actor:Creature,id:AnnouncedAttack|Strike13,s:Strike,victim?:Creature){
        const audio=actor.scene.audioDirector!
        if(id==="unholy-grave" || id==="crystal-prison" || id==="entangle" || (!royal(id) && !isStrike13(id) && s.shape==="circles"))
            return s.points.find(p=>audio.sees(p) && (!victim || Math.hypot(victim.x-p.x,victim.y-p.y)<=s.radius))??s.origin
        if((id==="royal-execution" || id==="hell-charge") && s.points[0] && audio.sees(s.points[0]))return s.points[0]
        return s.lanes && victim && audio.sees(victim)?{x:victim.x,y:victim.y}:s.origin
    }
    private stop(){
        this.sample?.finish()
        this.sample=undefined
        this.token++
        this.warning?.stop()
        this.build?.stop()
        this.warning=this.build=undefined
        this.speed=0
    }
    cancel(){
        if(this.sequence<=this.resolved) return
        this.stop()
        this.resolved=Math.max(this.resolved,this.sequence)
    }
    restore(){
        this.stop()
        this.sequence=this.resolved
    }
    update(actor:Creature,id:string|undefined,s:Strike,seq:number,restore=false,replicaDue?:number,uncertaintyMs=0){
        if(!(announcedAttack(id)||isStrike13(id)) || seq<=this.resolved || seq<this.sequence || !Number.isSafeInteger(seq)) return
        const audio=actor.scene?.audioDirector
        if(!audio) return
        if(!Number.isFinite(s.remaining) || !(s.remaining>0) || s.remaining>s.duration ||
            !Array.isArray(s.points) || !s.origin || !Number.isFinite(s.origin.x) || !Number.isFinite(s.origin.y)) return this.cancel()
        const clock=actor.scene.combatClock
        const fresh=seq!==this.sequence
        if(fresh){
            this.stop()
            this.sequence=seq
            this.caster=actor
            this.attack=id
            this.theme=actor.scene.appearance?.theme
            this.due=clock.nowMs+s.remaining
            this.announced=restore
        }
        if(this.caster!==actor || this.attack!==id || this.theme!==actor.scene.appearance?.theme) return this.cancel()
        this.due=Math.min(this.due,replicaDue??clock.nowMs+s.remaining)
        const left=()=> (this.due-clock.nowMs)/clock.speed
        const group=royal(id)?"dungeon":
            id==="glacial-hammer"||id==="ice-galleries"||id==="crystal-prison"||id==="winter-sentence"?"ice":"wood"
        if(!this.announced && this.audible(actor,s,false)){
            if(royal(id)||isStrike13(id))audio.dungeonMetric(`${group}_announced`)
            else {
                const region=regionFor(actor.scene.appearance?.theme)??(infernal.has(id)?"inferno":"necropole")
                this.sample=new WarningSample(region,key=>audio.dungeonMetric(key))
                audio.trackWarning?.(this.sample)
            }
        }
        if(!this.audible(actor,s) || !(left()>0)){
            this.announced=true
            this.stop()
            return
        }
        const token=this.token
        const valid=()=>this.token===token && !!this.audible(actor,s) && left()>0
        if(!this.announced){
            this.announced=true
            const victim=this.victim(actor,s)
            const timely=()=>left()-uncertaintyMs>65
            const sample=this.sample
            const point=royal(id)||isStrike13(id)?s.origin:this.position(actor,id,s,victim)
            if(timely()) this.warning=audio.play(`${id}-warning`,point,actor,false,{
                victim,priority:victim?1:2,valid:()=>valid() && timely(),
                started:()=>sample?sample.finish(timely()):audio.dungeonMetric(`${group}_timely`),
            })
        }
        const key=`${id}-build` as const
        const length=sounds[key].duration
        if((this.speed===clock.speed && this.epoch===audio.generation) || left()>length*1000) return
        this.build?.stop()
        this.epoch=audio.generation
        this.speed=clock.speed
        const build=++this.buildToken
        const point=royal(id)||isStrike13(id)?s.origin:this.position(actor,id,s,this.victim(actor,s))
        this.build=audio.play(key,point,actor,false,{
            priority:2,valid:()=>valid() && build===this.buildToken,
            timing:()=>{
                const duration=Math.min(length,left()/1000)
                return {duration,offset:length-duration}
            },
        })
    }
    resolve(actor:Creature,id:string|undefined,s:Strike,seq:number,transitMs=0){
        if(!(announcedAttack(id)||isStrike13(id)) || seq<=this.resolved || seq<this.sequence || !Number.isSafeInteger(seq)) return
        const late=actor.scene.isAdventureReplica && (seq!==this.sequence || this.caster!==actor || this.attack!==id ||
            Math.max(transitMs,(actor.scene.combatClock.nowMs-this.due)/actor.scene.combatClock.speed)>150)
        this.stop()
        this.resolved=seq
        if(late || (seq===this.sequence && this.theme!==actor.scene.appearance?.theme) || !this.audible(actor,s)) return
        this.rupture(actor,id,s)
    }
    private rupture(actor:Creature,id:AnnouncedAttack|Strike13,s:Strike){
        const victim=this.victim(actor,s)
        const audio=actor.scene.audioDirector!
        const point=this.position(actor,id,s,victim)
        const token=this.token
        const valid=()=>this.token===token && actor.visible
        audio.play(`${id}-burst`,point,actor,false,{victim,valid,started:()=>{
            audio.play(`${id}-tail`,point,actor,false,{valid,priority:3})
        }})
    }
}

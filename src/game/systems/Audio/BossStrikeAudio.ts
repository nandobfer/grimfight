import type { Creature } from "../../creature/Creature"
import { hit, type Point, type Strike } from "../MonsterAttacks/StrikeGeometry"
import { sounds } from "./AudioCatalog"
import { royal } from "./DungeonAudioCatalog"
import { announcedAttack, type AnnouncedAttack } from "./InfernoNecropolisAudio"
import { regionFor, WarningSample } from "./InfernoNecropolisMetrics"
import { infernal } from "./InfernoNecropolisCatalog"
import { lairAttack } from "./DragonsLairCatalog"
import { bindBreath } from "./DragonsLairAudio"
import { isStrike13, type Strike13 } from "./FrostForestAudioCatalog"
import type { AudioMixer, Voice } from "./AudioMixer"
import { templeStrike, realm, type TempleStrike, type Realm } from "./TempleAbyssAudioCatalog"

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
    private warmedToken=-1
    private announced=false
    private caster?:Creature
    private attack?:AnnouncedAttack|Strike13|TempleStrike
    private theme?:string
    private region?:Realm
    private sample?:WarningSample
    private eligible=false
    private timely=false
    private burst?:Voice
    private tail?:Voice
    private breath?:ReturnType<typeof bindBreath>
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
    private position(actor:Creature,id:AnnouncedAttack|Strike13|TempleStrike,s:Strike,victim?:Creature){
        const audio=actor.scene.audioDirector!
        if(id==="unholy-grave" || id==="crystal-prison" || id==="entangle" || (!royal(id) && !isStrike13(id) && s.shape==="circles"))
            return s.points.find(p=>audio.sees(p) && (!victim || Math.hypot(victim.x-p.x,victim.y-p.y)<=s.radius))??s.origin
        if((id==="royal-execution" || id==="hell-charge") && s.points[0] && audio.sees(s.points[0]))return s.points[0]
        return s.lanes && victim && audio.sees(victim)?{x:victim.x,y:victim.y}:s.origin
    }
    private protectedMixer?:AudioMixer
    private stop(){
        this.protectedMixer?.protectMusic?.(this,false)
        this.protectedMixer=undefined
        this.interruptBreath()
        this.sample?.finish()
        this.sample=undefined
        this.token++
        this.warning?.stop()
        this.build?.stop()
        this.burst?.stop()
        this.tail?.stop()
        this.burst=this.tail=undefined
        this.warning=this.build=undefined
        this.speed=0
    }
    cancel(){
        if(this.sequence<=this.resolved) return
        this.stop()
        this.resolved=Math.max(this.resolved,this.sequence)
    }
    interruptBreath(){
        this.breath?.dispose()
        this.breath=undefined
    }
    restore(){
        this.stop()
        this.sequence=this.resolved
    }
    suspend(){
        this.stop()
    }
    update(actor:Creature,id:string|undefined,s:Strike,seq:number,restore=false,replicaDue?:number,uncertaintyMs=0){
        if(!(announcedAttack(id)||isStrike13(id)||templeStrike(id)) || seq<=this.resolved || seq<this.sequence || !Number.isSafeInteger(seq)) return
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
            this.region=templeStrike(id)?realm(actor.scene.appearance?.theme):undefined
            this.eligible=this.timely=false
        }
        if(this.caster!==actor || this.attack!==id || this.theme!==actor.scene.appearance?.theme) return this.cancel()
        this.due=Math.min(this.due,replicaDue??clock.nowMs+s.remaining)
        const left=()=> (this.due-clock.nowMs)/clock.speed
        const group=royal(id)?"dungeon":
            id==="glacial-hammer"||id==="ice-galleries"||id==="crystal-prison"||id==="winter-sentence"?"ice":"wood"
        if(!this.announced && this.audible(actor,s,false)){
            if(royal(id)||isStrike13(id))audio.dungeonMetric(`${group}_announced`)
            else if(templeStrike(id)){
                if(this.region){
                    this.eligible=true
                    audio.dungeonMetric(`${this.region}_announced`)
                }
            } else {
                const region=regionFor(actor.scene.appearance?.theme)??(lairAttack(id)?"covil":infernal.has(id)?"inferno":"necropole")
                this.sample=new WarningSample(region,key=>audio.dungeonMetric(key))
                audio.trackWarning?.(this.sample)
            }
        }
        if(!this.audible(actor,s) || !(left()>0)){
            this.announced=true
            this.stop()
            return
        }
        if(actor.name==="archdemon" || actor.name==="seraph" || actor.name==="elder_dragon"){
            this.protectedMixer=audio.mixer
            this.protectedMixer?.protectMusic?.(this,true)
        }
        const token=this.token
        const valid=()=>this.token===token && !!this.audible(actor,s) && left()>0
        if(lairAttack(id) && this.warmedToken!==token){
            this.warmedToken=token
            audio.warmImpact?.(`${id}-burst`)
        }
        if(!this.announced){
            this.announced=true
            const victim=this.victim(actor,s)
            const timely=()=>left()-uncertaintyMs>65
            const sample=this.sample
            const point=royal(id)||isStrike13(id)||templeStrike(id)?s.origin:this.position(actor,id,s,victim)
            if(timely()) this.warning=audio.play(`${id}-warning`,point,actor,false,{
                victim,priority:victim || lairAttack(id)?1:2,valid:()=>valid() && timely(),
                started:()=>{
                    if(sample) sample.finish(timely())
                    else if(royal(id)||isStrike13(id)) audio.dungeonMetric(`${group}_timely`)
                    else if(this.region && valid() && timely()){
                        this.timely=true
                        audio.dungeonMetric(`${this.region}_timely`)
                    }
                },
            })
        }
        const key=`${id}-build` as const
        const length=sounds[key].duration
        if(this.speed===clock.speed && this.epoch===audio.generation) return
        if(left()>length*1000){
            if(this.speed){
                this.buildToken++
                this.build?.stop()
                this.build=undefined
                this.speed=0
            }
            return
        }
        this.build?.stop()
        this.epoch=audio.generation
        this.speed=clock.speed
        const build=++this.buildToken
        const victim=this.victim(actor,s)
        const point=royal(id)||isStrike13(id)||templeStrike(id)?s.origin:this.position(actor,id,s,victim)
        this.build=audio.play(key,point,actor,false,{
            priority:2,victim,valid:()=>valid() && build===this.buildToken,
            timing:()=>{
                const duration=Math.min(length,left()/1000)
                return {duration,offset:length-duration}
            },
        })
    }
    resolve(actor:Creature,id:string|undefined,s:Strike,seq:number,transitMs=0){
        if(!(announcedAttack(id)||isStrike13(id)||templeStrike(id)) || seq<=this.resolved || seq<this.sequence || !Number.isSafeInteger(seq)) return
        if(seq===this.sequence && (this.caster!==actor || id!==this.attack)) return this.cancel()
        const late=actor.scene.isAdventureReplica && (seq!==this.sequence || this.caster!==actor || this.attack!==id ||
            Math.max(transitMs,(actor.scene.combatClock.nowMs-this.due)/actor.scene.combatClock.speed)>150)
        if(this.eligible && !this.timely && this.region && this.sequence===seq)
            actor.scene.audioDirector?.dungeonMetric(`${this.region}_missed`)
        this.stop()
        this.resolved=seq
        if(late || (seq===this.sequence && this.theme!==actor.scene.appearance?.theme) || !this.audible(actor,s)) return
        this.rupture(actor,id,s,transitMs)
    }
    private rupture(actor:Creature,id:AnnouncedAttack|Strike13|TempleStrike,s:Strike,transitMs:number){
        const victim=this.victim(actor,s)
        const audio=actor.scene.audioDirector!
        const point=!templeStrike(id) ? this.position(actor,id,s,victim) :
            id==="abyssal_crawler" ? s.landing??{x:actor.x,y:actor.y} :
            id==="void_watcher" ? s.points[0] :
            id==="solar_construct" && s.points[0] && audio.sees(s.points[0]) ? s.points[0] : s.origin
        this.playImpact(actor,id,point,victim,transitMs)
    }
    // A reliable native impact may be the only observation of this attack.
    playImpact(actor:Creature,id:AnnouncedAttack|Strike13|TempleStrike,point:Point,victim?:Creature,transitMs=0){
        const audio=actor.scene.audioDirector
        if(!audio) return
        const token=this.token
        const deadline=lairAttack(id) && actor.scene.isAdventureReplica ? performance.now()+150-transitMs : Infinity
        const valid=()=>this.token===token && actor.visible && performance.now()<=deadline
        if(id==="elder-breath" || id==="drake"){
            this.breath=bindBreath(actor,()=>{
                this.token++
                this.burst?.stop()
                this.tail?.stop()
                this.burst=this.tail=undefined
            })
        }
        this.burst=audio.play(`${id}-burst`,point,actor,false,{victim,valid,readyOnly:lairAttack(id),started:()=>{
            this.tail=audio.play(`${id}-tail`,point,actor,false,{valid,priority:3})
        }})
    }
}

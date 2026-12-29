import type { DungeonTheme } from "../Adventure/Dungeon/DungeonThemeRegistry"
import type { Creature } from "../../creature/Creature"
import { AdventureMusicState, type Frame } from "./AdventureMusicState"
import { adventureCatalog } from "./AdventureMusicCatalog"
import type { MusicDirector } from "./MusicDirector"
import { expectedAreas, expectedBosses, music, type Track, type ThemeTrack } from "./MusicCatalog"
import { ThemeTransition } from "./ThemeTransition"
import { impact } from "./CombatAudioResolver"
import { nativeSpecies } from "./InfernoNecropolisAudio"
import type { Cue } from "./AudioCatalog"

export const adventureFields=["eligible","matched","changes","active_ms","interruptions","stable_ms","stable_count"] as const
type Metric=typeof adventureFields[number]

export class AdventureMusic {
    private state=new AdventureMusicState()
    private cursors=new Map<Track,number>()
    private last?:Track
    private desired?:Track
    private meeting?: "boss"|"combat"
    private readonly bossEncounter={}
    private bossTransition?:ThemeTransition
    private expected?:ThemeTrack
    private encounter={}
    private matched=false
    private eligible=false
    private bossCounted=false
    private bossMatched=false
    private stable=false
    private since=0
    private active=0
    private pendingTime=0
    private previous?:number
    private activity=-1
    private manual=false
    private warm?:Track
    private director?:MusicDirector
    constructor(private theme:DungeonTheme,private hero:Creature,private report:(key:Metric,n?:number,encounter?:object)=>void){}

    action(at:number,key:Cue,actor:Creature,victim:Creature,occurrence?:number) {
        if(!(impact(key)||key==="slash"||key==="arrow"||key.startsWith("release-")||nativeSpecies(actor.name)?.attack===key)) return
        this.contact(at,actor,victim,occurrence)
    }
    contact(at:number,actor:Creature,victim:Creature,occurrence?:number) {
        if(this.manual) return
        const source=actor.master??actor, target=victim.master??victim
        const ally=source.team===this.hero.team
        if(ally===(target.team===this.hero.team)) return
        this.state.contact(at,source,ally?source:target,target===this.hero,occurrence)
        this.activity=at
    }
    private remember(){
        if(!this.desired) return
        const position=this.director?.cursor(this.desired)
        if(position!==undefined) this.cursors.set(this.desired,position)
    }
    private flush(){
        if(this.pendingTime) this.report("active_ms",this.pendingTime)
        this.pendingTime=0
    }
    pause(){
        this.flush()
        this.previous=undefined
    }
    reset(){
        this.remember()
        if(!this.manual) this.director?.stop()
        this.state.reset()
        this.activity=-1
        this.warm=undefined
        this.pause()
        this.desired=this.meeting=undefined
        this.expected=undefined
        this.stable=false
    }
    audition(active:boolean){
        if(active){
            this.remember()
            this.director?.stop()
            this.desired=this.warm=undefined
            this.expected=undefined
            this.pause()
        } else if(this.manual) this.director?.stop()
        this.manual=active
    }
    close(){
        this.reset()
        this.bossCounted=this.bossMatched=false
        this.bossTransition=undefined
        this.last=undefined
        this.cursors.clear()
        this.director=undefined
    }
    tick(d:MusicDirector|undefined,now:number,real:number,f:Frame,species:()=>string,activity?:number){
        if(this.manual) return
        if(d!==this.director){
            if(this.director) this.reset()
            this.director=d
        }
        if(!d) return
        if(activity!==undefined && activity>this.activity && activity===now){
            this.state.contact(activity,this.hero,this.hero,false)
            this.activity=activity
        }
        const {mode,level}=this.state.tick(now,f)
        if(mode==="stop") return this.close()
        const exploration=adventureCatalog.explore(this.theme)
        const meeting=mode==="boss"?"boss":mode==="intense"||mode==="combat"||mode==="recovery"?"combat":undefined
        const boss=meeting==="boss"?species():undefined
        const key=boss!==undefined?adventureCatalog.boss(boss):meeting?"flight":exploration
        const theme=boss!==undefined?expectedBosses.get(boss):meeting?undefined:expectedAreas.get(this.theme)
        const expected=theme && music[theme].distributable?theme:undefined
        if(d.enabled && this.previous!==undefined){
            const dt=Math.max(0,Math.round(real)-this.previous)
            this.active+=dt
            this.pendingTime+=dt
            if(this.pendingTime>=1000) this.flush()
        }
        this.previous=d.enabled?Math.round(real):undefined
        if(this.meeting!==meeting){
            this.meeting=meeting
            this.encounter=meeting==="boss" ? this.bossEncounter : {}
            this.matched=meeting==="boss" && this.bossMatched
            this.eligible=meeting==="boss" && this.bossCounted
        }
        if(meeting && d.enabled && !this.eligible){
            this.report("eligible",1,this.encounter)
            this.eligible=true
            if(meeting==="boss") this.bossCounted=true
        }
        if(this.desired!==key || this.expected!==expected){
            this.remember()
            this.desired=key
            this.expected=expected
            // A reconnect resets playback, but only close() ends this floor's encounter.
            const transition=boss!==undefined && this.bossTransition?.expected===expected
                ? this.bossTransition : ThemeTransition.create(expected,d.reportTheme)
            if(boss!==undefined)this.bossTransition=transition
            this.stable=false
            this.since=this.active
            if(key){
                const position=this.cursors.get(key) ?? (mode==="intense"?music.flight.markers[1]/music.flight.rate:0)
                d.select(key,true,{position,transition,failed:()=>this.report("interruptions")})
            } else d.stop(true,mode==="victory"?2.5:1.5,transition)
        }
        d.intensity(level)
        if(key && d.sounding(key)){
            if(!this.stable){
                if(this.last && this.last!==key) this.report("changes")
                this.last=key
                this.report("stable_ms",this.active-this.since)
                this.report("stable_count")
                this.stable=true
            }
            if(meeting && !this.matched){
                this.report("matched",1,this.encounter)
                this.matched=true
                if(meeting==="boss") this.bossMatched=true
            }
        }
        const next=d.enabled ? (meeting?exploration:mode==="suspicion"?"flight":undefined) : undefined
        if(next!==this.warm){
            this.warm=next
            d.preload(next,next?this.cursors.get(next):0)
        }
    }
}

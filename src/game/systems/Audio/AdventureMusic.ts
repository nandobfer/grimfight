import type { DungeonTheme } from "../Adventure/Dungeon/DungeonThemeRegistry"
import type { Creature } from "../../creature/Creature"
import { AdventureMusicState, type Frame } from "./AdventureMusicState"
import { adventureCatalog, exploration as explorationThemes } from "./AdventureMusicCatalog"
import type { MusicDirector } from "./MusicDirector"
import { expectedBosses, music, type Track } from "./MusicCatalog"
import { impact } from "./CombatAudioResolver"
import { nativeSpecies } from "./InfernoNecropolisAudio"
import type { Cue } from "./AudioCatalog"
import { ThematicMusicState } from "./ThematicMusicState"
import { ThematicMusicMetrics, type ThematicReport } from "./ThematicMusicMetrics"
import { ThemeMusicEntry, type ThemeReport } from "./ThemeMusicEntry"

export const adventureFields=["eligible","matched","changes","active_ms","interruptions","stable_ms","stable_count"] as const
type Metric=typeof adventureFields[number]
const thematicPack=(key:Track)=>music[key].pack==="s24" || music[key].pack==="s26"

export class AdventureMusic {
    private state=new AdventureMusicState()
    private cursors=new Map<Track,number>()
    private last?:Track
    private desired?:Track
    private expected?:Track
    private entry?:ThemeMusicEntry
    private meeting?: "boss"|"combat"
    private readonly bossEncounter={}
    private bossEntry?:{expected:Track,entry?:ThemeMusicEntry}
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
    private gateEntry?:Track
    private gate:"away"|"near"|"vote"|"cancelled"="away"
    private director?:MusicDirector
    private region=new ThematicMusicState()
    private metrics:ThematicMusicMetrics
    constructor(private theme:DungeonTheme,private hero:Creature,private report:(key:Metric,n?:number,encounter?:object)=>void,
        private themeReport?:ThemeReport,thematic?:ThematicReport){
        this.metrics=new ThematicMusicMetrics(thematic)
    }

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
        this.releaseEntry()
        this.metrics.suspend()
        this.flush()
        this.previous=undefined
    }
    reset(){
        this.gate="away"
        this.remember()
        if(!this.manual) this.director?.stop()
        this.state.reset()
        this.activity=-1
        this.warm=undefined
        this.pause()
        this.desired=this.expected=this.meeting=undefined
        this.entry?.pause()
        this.entry=undefined
        this.stable=false
    }
    audition(active:boolean){
        if(active){
            this.remember()
            this.entry?.pause()
            this.director?.stop()
            this.desired=this.warm=undefined
            this.pause()
        } else if(this.manual) this.director?.stop()
        this.manual=active
    }
    close(){
        this.metrics.exit()
        if(this.director) this.region=new ThematicMusicState()
        this.reset()
        this.bossCounted=this.bossMatched=false
        this.bossEntry=undefined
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
        const meeting=mode==="boss"?"boss":mode==="intense"||mode==="combat"||mode==="recovery"?"combat":undefined
        if(meeting && !this.meeting) this.region.leave()
        const exploration=adventureCatalog.explore(this.theme,this.region.preferred)
        const boss=meeting==="boss"?species():undefined
        const key=boss!==undefined?adventureCatalog.boss(boss):meeting?"flight":exploration
        if(meeting==="boss") this.metrics.boss(boss,d.enabled)
        else if(meeting) this.metrics.exit()
        else this.metrics.region(this.theme,this.region.preferred,d.enabled)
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
        const expected=boss!==undefined?expectedBosses.get(boss):meeting?undefined:explorationThemes[this.theme]?.[0]
        if(this.desired!==key || this.expected!==expected){
            if(this.expected!==expected) this.entry=undefined
            this.expected=expected
            // A reconnect resets playback, but only close() ends this floor's encounter.
            if(boss!==undefined && this.bossEntry?.expected===expected) this.entry??=this.bossEntry?.entry
            this.entry??=ThemeMusicEntry.selection(expected,key,d.enabled,this.themeReport)
            if(boss!==undefined && expected) this.bossEntry={expected,entry:this.entry}
            this.remember()
            // A delayed exploration download must not prolong a resolved battle.
            if(key && this.desired && thematicPack(this.desired) && meeting!=="boss" &&
                music[this.desired].screen==="boss") d.stop(true)
            this.desired=key
            this.stable=false
            this.since=this.active
            if(key){
                const position=this.cursors.get(key) ?? (mode==="intense"?music.flight.markers[1]/music.flight.rate:0)
                const pack=music[key].pack
                d.select(key,true,{position,recover:thematicPack(key) || pack==="s25",entry:this.entry,
                    started:()=>{
                        if(this.desired!==key) return
                        this.region.played(key)
                        this.metrics.start(key)
                    },
                    interrupted:position=>this.cursors.set(key,position),
                    gap:()=>this.metrics.gap(key),
                    failed:()=>this.report("interruptions"),
                })
            } else d.stop(true,mode==="victory"?2.5:1.5)
        }
        d.intensity(level)
        if(key && d.sounding(key)){
            this.metrics.start(key)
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
        this.prepareGate(d,f,key)
    }
    private releaseEntry(){
        if(this.gateEntry) this.director?.discardEntry(this.gateEntry)
        this.gateEntry=undefined
    }
    private prepareGate(d:MusicDirector,f:Frame,key?:Track){
        // Same request for every encounter in this region, including promoted monsters.
        if(f.phase!=="explore") this.gate="away"
        else if(f.voting) this.gate="vote"
        else if(!f.near) this.gate="away"
        else if(this.gate==="vote") this.gate="cancelled"
        else if(this.gate!=="cancelled") this.gate="near"

        if(this.gateEntry && d.enabled && f.phase==="battle" && key===this.gateEntry) return
        const candidate=this.theme==="necropolis"?"nightLord":this.theme==="abyssal-void"?"awakening":undefined
        const wanted=d.enabled && (this.gate==="near" || this.gate==="vote") &&
            candidate && adventureCatalog.available(candidate) ? candidate : undefined
        if(wanted===this.gateEntry) return
        this.releaseEntry()
        this.gateEntry=wanted
        if(wanted) d.prepareEntry(wanted)
    }
}

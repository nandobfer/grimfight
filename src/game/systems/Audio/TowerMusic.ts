import type { Game } from "../../scenes/Game"
import type { AudioDirector } from "./AudioDirector"
import type { MusicDirector } from "./MusicDirector"
import { expectedBosses, music, towerAvailable, type Track } from "./MusicCatalog"
import { adventureCatalog, exploration } from "./AdventureMusicCatalog"
import { ThemeMusicEntry, themeEvent } from "./ThemeMusicEntry"
import { ThematicMusicMetrics } from "./ThematicMusicMetrics"
import { TowerMusicState } from "./TowerMusicState"
import { ROUND_RESOLVED_EVENT, type SoakOutcome } from "../Performance/SoakRunner"

const resultWindowMs=350

export class TowerMusic {
    private deadline=0
    private state:TowerMusicState
    private phase:"prepare"|"fight"|"ending"|"result"="prepare"
    private key:Track="before"
    private round=-1
    private eligible=false
    private counted=false
    private closed=false
    private generation=0
    private boss?:string
    private metrics=new ThematicMusicMetrics((...args)=>this.game.events.emit("music-s25",...args))
    private entry?:ThemeMusicEntry
    private readonly testArena:boolean
    constructor(private game:Game,private audio:AudioDirector,private player:MusicDirector,private s22=towerAvailable) {
        // ArenaDebugSession clears its snapshot before the test scene shuts down.
        this.testArena=!!game.arenaDebug?.active
        player.attach(this)
        this.state=new TowerMusicState(game.runProgression.runId)
        const life=audio.life
        life.add(()=>this.close())
        life.add(adventureCatalog.onAttach(()=>{
            if(this.closed || this.audio.debug)return
            if(this.phase==="prepare"){
                if(this.key!==this.preparation()) this.prepare()
            } else if(this.phase==="fight" && this.boss){
                const key=this.state.combat(this.boss)
                if(key!==this.key)this.play(key)
            }
        }))
        life.on(game.events,"gamestate",(state:string)=>{
            if (this.closed) return
            if (state==="fighting") this.fight()
            else if (this.phase==="fight") {
                this.checkpoint()
                this.phase="ending"
                this.metrics.exit()
                this.deadline=performance.now()+resultWindowMs
                this.generation++
                if (!audio.debug) player.stop(true)
                if (!game.roundFlow.isEnding) this.prepare()
            }
        })
        life.on(game.events,ROUND_RESOLVED_EVENT,(outcome:SoakOutcome)=>this.resolve(outcome))
        life.on(game.events,"gameover",()=>{
            if (this.closed) return
            this.state=new TowerMusicState(game.runProgression.runId)
            if (this.phase!=="result") {
                if (!audio.debug) player.stop()
                this.prepare()
            }
        })
        const save=()=>this.checkpoint()
        window.addEventListener("pagehide",save)
        life.add(()=>window.removeEventListener("pagehide",save))
        this.prepare()
    }
    availability(enabled:boolean) {
        if (this.closed || this.audio.debug) return
        if (!enabled) {
            this.metrics.suspend()
            this.checkpoint()
            if (this.phase==="result") this.prepare()
            if (this.phase==="ending") this.deadline=-1
        } else {
            this.observe(true)
            this.player.retry()
            this.warm()
        }
    }
    private metric(key:string,value=1) {
        this.game.events.emit("tower-music",key,value,this.round)
    }
    private checkpoint() {
        if (this.closed || this.audio.debug) return
        const position=this.player.cursor(this.key)
        if (position!==undefined) this.state.remember(this.key,position)
        if (this.testArena || this.game.arenaDebug?.active || this.game.isDebugSessionActive()) return
        if(this.s22 || position!==undefined) this.state.save()
    }
    private species() {
        return this.game.enemyTeam.getChildren().find(unit=>unit.boss)?.name
    }
    private preparation():Track {
        const theme=this.game.appearance?.theme
        return theme && theme!=="dark-dungeon"
            ? adventureCatalog.explore(theme,this.state.region.preferred) ?? "before" : "before"
    }
    private available(key:Track){
        if(music[key].pack==="s22") return this.s22
        return adventureCatalog.available(key)
    }
    arenaChanged(){
        if(this.closed) return
        this.state.region.leave()
        if(this.audio.debug) return
        this.checkpoint()
        this.generation++
        this.player.stop()
        if(this.phase==="prepare" || this.phase==="result") this.prepare()
        else if(this.phase==="fight") this.play(this.key)
    }
    private observe(enabled:boolean){
        if(this.phase==="prepare") this.metrics.region(this.game.appearance?.theme,this.state.region.preferred,enabled)
        else if(this.phase==="fight") this.metrics.boss(this.boss,enabled)
        else this.metrics.exit()
    }
    private warm() {
        const next=this.phase==="prepare"?this.state.combat(this.species()):this.preparation()
        this.player.preload(this.available(next)?next:undefined,this.state.cursor(next))
        if (this.s22 && (this.phase==="prepare" || this.phase==="fight")) this.player.prepareResults()
    }
    private play(key:Track, short=false) {
        this.checkpoint()
        // A fight keeps one entry, even if a late import changes the track.
        if(this.audio.debug || (this.phase!=="fight" && this.key!==key)) this.entry=undefined
        this.key=key
        const generation=++this.generation
        if (this.closed || this.audio.debug) return
        const theme=this.game.appearance?.theme
        const expected=this.phase==="prepare" && theme ? exploration[theme]?.[0] :
            this.phase==="fight" && this.boss ? expectedBosses.get(this.boss) : undefined
        this.entry??=ThemeMusicEntry.selection(expected,key,this.player.enabled,(...args)=>this.game.events.emit(themeEvent(args[0]),...args))
        this.observe(this.player.enabled)
        if(!this.available(key)){
            this.player.stop(true)
            this.warm()
            return
        }
        const position=this.state.cursor(key)
        const result=this.phase==="result"
        this.player.select(key,!result,{
            position,short,
            gap:()=>this.metrics.gap(key),
            entry:this.entry,
            interrupted:heard=>{
                if (generation===this.generation) this.state.remember(key,heard)
            },
            overlap:()=>{ if (generation===this.generation) this.metric("overlap") },
            started:(actual,ms)=>{
                if (generation!==this.generation) return
                this.metrics.start(key)
                this.metric("transition",ms)
                if (this.state.cursor(key)>0 && actual===0) this.metric("intro_restart")
                if(this.phase==="prepare" && music[key].pack==="s25"){
                    this.state.region.played(key)
                    this.checkpoint()
                }
                if (this.phase==="fight" && !this.counted) {
                    this.counted=true
                    if (!this.boss) this.state.played(key)
                    if (this.eligible) this.metric("played")
                    this.checkpoint()
                }
                this.warm()
            },
            ended:result ? ()=>{ if (generation===this.generation) this.prepare() } : undefined,
        })
        this.warm()
    }
    private prepare() {
        if(this.phase!=="prepare") this.entry=undefined
        this.phase="prepare"
        this.play(this.preparation())
    }
    private fight() {
        const round=this.game.roundFlow.startedRounds
        if (round===this.round) return
        // A short cue could end while the fight is loading and cancel its successor.
        if (this.phase==="result" && !this.audio.debug) this.player.stop(true)
        this.round=round
        this.entry=undefined
        this.phase="fight"
        this.boss=this.species()
        this.state.region.leave()
        this.counted=false
        this.eligible=this.player.enabled && !this.audio.debug && this.available(this.state.combat(this.boss))
        if (this.eligible) this.metric("eligible")
        this.play(this.state.combat(this.boss))
    }
    overtime() {
        if (!this.closed && this.phase==="fight" && !this.boss && this.key!=="lastStand") this.play("lastStand")
    }
    private resolve(outcome:SoakOutcome) {
        if (this.closed || this.phase!=="ending") return
        const key=outcome==="victory"?"ascent":"breath"
        // Only a decoded entry can claim the result synchronously. Never defer a reward.
        if (this.s22 && performance.now()<=this.deadline && !this.audio.debug && this.player.ready(key)) {
            const started=this.audio.claimResult(outcome,()=>{
                this.phase="result"
                this.play(key,outcome==="victory" || this.game.playerLives>1)
                return this.player.playing(key)
            })
            if (started || this.player.snapshot.key===this.preparation()) return
        }
        this.prepare()
    }
    audition(active:boolean) {
        if (this.closed) return
        if (active) {
            this.metrics.suspend()
            this.checkpoint()
            this.entry?.pause()
            this.generation++
            if (this.phase==="ending") this.deadline=-1
            this.player.stop()
        } else {
            this.player.stop()
            if (this.phase==="fight") this.play(this.boss?this.state.combat(this.boss):this.key)
            else if (this.phase!=="ending") this.prepare()
        }
    }
    close() {
        if (this.closed) return
        this.checkpoint()
        this.closed=true
        this.metrics.exit()
        this.generation++
        this.player.detach(this)
    }
}

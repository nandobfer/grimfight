import type { Game } from "../../scenes/Game"
import type { AudioDirector } from "./AudioDirector"
import type { MusicDirector } from "./MusicDirector"
import { expectedAreas, expectedBosses, music, thematicAreas, type Track } from "./MusicCatalog"
import { ThemeTransition } from "./ThemeTransition"
import { adventureCatalog } from "./AdventureMusicCatalog"
import { TowerMusicState } from "./TowerMusicState"
import { ROUND_RESOLVED_EVENT, type SoakOutcome } from "../Performance/SoakRunner"

const resultWindowMs=350

export class TowerMusic {
    private deadline=0
    private state:TowerMusicState
    private phase:"prepare"|"fight"|"ending"|"result"="prepare"
    private key?:Track
    private round=-1
    private eligible=false
    private counted=false
    private closed=false
    private generation=0
    private boss?:string
    private bossTransition?:ThemeTransition
    constructor(private game:Game,private audio:AudioDirector,private player:MusicDirector,private s22=true) {
        player.attach(this)
        this.state=new TowerMusicState(game.runProgression.runId)
        const life=audio.life
        life.add(()=>this.close())
        life.add(adventureCatalog.onAttach(()=>{
            if(this.closed || this.audio.debug)return
            if(this.phase==="prepare")this.refreshTheme()
            else if(this.phase==="fight" && this.boss){
                const key=this.combat(this.boss)
                if(key!==this.key)this.play(key)
            }
        }))
        life.on(game.events,"gamestate",(state:string)=>{
            if (this.closed) return
            if (state==="fighting") this.fight()
            else if (this.phase==="fight") {
                this.checkpoint()
                this.phase="ending"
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
            this.checkpoint()
            if (this.phase==="result") this.prepare()
            if (this.phase==="ending") this.deadline=-1
        } else {
            this.player.retry()
            this.warm()
        }
    }
    private metric(key:string,value=1) {
        this.game.events.emit("tower-music",key,value,this.round)
    }
    private checkpoint() {
        if (!this.key || this.closed || this.audio.debug || this.game.arenaDebug?.active || this.game.isDebugSessionActive()) return
        const position=this.player.cursor(this.key)
        if (position!==undefined) this.state.remember(this.key,position)
        this.state.save()
    }
    private species() {
        return this.game.enemyTeam.getChildren().find(unit=>unit.boss)?.name
    }
    private preparation() {
        const theme=thematicAreas.get(this.game.appearance?.theme)
        if(theme && adventureCatalog.available(theme)) return theme
        return this.s22?"before":undefined
    }
    refreshTheme(){
        if(!this.closed && this.phase==="prepare" && this.key!==this.preparation()) this.prepare()
    }
    private combat(boss?:string){
        const key=this.state.combat(boss)
        if(boss && (this.s22 || music[key].pack==="s26") && adventureCatalog.available(key)) return key
        if(this.s22) return boss?"lastStand":key
    }
    private warm() {
        if (this.phase==="prepare") {
            const next=this.combat(this.species())
            this.player.preload(next,next?this.state.cursor(next):0)
        }
        if (this.s22 && (this.phase==="prepare" || this.phase==="fight")) this.player.prepareResults()
        if (this.phase==="result" || (this.phase==="fight" && !this.s22)) {
            const next=this.preparation()
            this.player.preload(next,next?this.state.cursor(next):0)
        }
    }
    private play(key:Track|undefined, short=false) {
        this.checkpoint()
        this.key=key
        const generation=++this.generation
        if (this.closed || this.audio.debug) return
        const transition=this.phase==="prepare"
            ? ThemeTransition.create(expectedAreas.get(this.game.appearance?.theme),this.player.reportTheme)
            : this.phase==="fight" ? this.bossTransition : undefined
        if(!key){
            this.player.stop(true,undefined,transition)
            this.warm()
            return
        }
        const position=this.state.cursor(key)
        const result=this.phase==="result"
        this.player.select(key,!result,{
            position,short,transition,
            interrupted:heard=>{
                if (generation===this.generation) this.state.remember(key,heard)
            },
            overlap:()=>{ if (generation===this.generation) this.metric("overlap") },
            started:(actual,ms)=>{
                if (generation!==this.generation) return
                this.metric("transition",ms)
                if (this.state.cursor(key)>0 && actual===0) this.metric("intro_restart")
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
        this.phase="prepare"
        this.play(this.preparation())
    }
    private fight() {
        const round=this.game.roundFlow.startedRounds
        if (round===this.round) return
        // A short cue could end while the fight is loading and cancel its successor.
        if (this.phase==="result" && !this.audio.debug) this.player.stop(true)
        this.round=round
        this.phase="fight"
        this.boss=this.species()
        this.bossTransition=this.boss ? ThemeTransition.create(expectedBosses.get(this.boss),this.player.reportTheme) : undefined
        this.counted=false
        const track=this.combat(this.boss)
        this.eligible=!!track && this.player.enabled && !this.audio.debug
        if (this.eligible) this.metric("eligible")
        this.play(track)
    }
    overtime() {
        if (this.s22 && !this.closed && this.phase==="fight" && !this.boss && this.key!=="lastStand") this.play("lastStand")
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
            this.checkpoint()
            this.generation++
            if (this.phase==="ending") this.deadline=-1
            this.player.stop()
        } else {
            this.player.stop()
            if (this.phase==="fight") this.play(this.boss?this.combat(this.boss):this.key)
            else if (this.phase!=="ending") this.prepare()
        }
    }
    close() {
        if (this.closed) return
        this.checkpoint()
        this.closed=true
        this.generation++
        this.player.detach(this)
    }
}

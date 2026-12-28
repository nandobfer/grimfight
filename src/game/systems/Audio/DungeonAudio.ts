import type { Creature } from "../../creature/Creature"
import type { Game } from "../../scenes/Game"
import type { Point } from "./AudioCatalog"
import type { AudioDirector } from "./AudioDirector"
import type { DungeonAudioSources } from "./DungeonAudioSources"
import { environments } from "./DungeonAudioProfiles"
import { sounds } from "./AudioCatalog"

export class DungeonAudio {
    private positions=new Map<Creature,Point & {distance:number}>()
    private step?:{actor:Creature;point:Point;track:Point}
    private fire?:Point
    private next=0
    private sparse=0
    private index=0
    private entered=false
    private active=false
    private pressure=0
    private generation=0
    private layer?: keyof typeof sounds
    private profile?: ReturnType<typeof environments.get>
    private start?:number
    constructor(private game:Game, private audio:AudioDirector, private sources?:DungeonAudioSources){
        audio.life.add(()=>this.close())
        const pause=()=>{
            this.start=undefined
            this.resetSteps()
        }
        audio.life.on(game.events,"pause",pause)
        audio.life.on(game.game.events,"pause",pause)
    }
    resetSteps(){
        this.positions.clear()
        this.step=undefined
    }
    // Replica callers pass accepted world coordinates, before prediction reconciliation.
    walk(actor:Creature,x:number,y:number,reset=false){
        const last=this.positions.get(actor)
        if(reset || !actor.active || actor.health<=0 || actor.rooted || actor.frozen){
            this.positions.delete(actor)
            if(this.step?.actor===actor) this.step=undefined
            return
        }
        if(!last){this.positions.set(actor,{x,y,distance:0});return}
        const d=Math.hypot(x-last.x,y-last.y)
        last.x=x;last.y=y
        if(!Number.isFinite(d) || d>32){
            this.positions.set(actor,{x,y,distance:0})
            if(this.step?.actor===actor) this.step=undefined
            return
        }
        last.distance+=d
        if(last.distance<29) return
        last.distance%=29
        if(!this.step || actor===this.audio.hero) this.step={actor,point:{x,y},track:last}
    }
    private sees=(p:Point)=>this.audio.sees(p)
    tick(fight:boolean,center:Point){
        const {game,audio,sources}=this
        const p=environments.get(game.appearance.theme)
        if(this.profile!==p) this.close()
        if(!p) return
        this.profile=p
        if(!sources && p.region){
            if(!fight) this.resetSteps()
            else for(const u of game.playerTeam.getChildren(true))
                this.walk(u,u.x,u.y,!u.moving || !!u.control?.motion?.step)
        }
        const step=this.step
        this.step=undefined
        const generation=this.generation
        if(step && step.actor.active && step.actor.visible && audio.canHear(step.actor,step.point))
            audio.play(p.step,step.point,step.actor,false,{
                valid:()=>generation===this.generation && step.actor.active && this.positions.get(step.actor)===step.track,
                priority:step.actor===audio.hero?3:4,
            })
        const now=game.combatClock.nowMs
        if(now<this.next) return
        const valid=()=>generation===this.generation
        this.next=now+100
        if(!this.entered){
            this.entered=true
            audio.dungeonMetric(`${p.region??"dungeon"}_entries`)
        }
        if(p.region && !this.active){
            if(audio.audible("ambient"))this.start??=performance.now()
            else this.start=undefined
        }
        this.pressure=Math.min(1,Math.max(0,this.pressure+(fight ? .25 : -.14)))
        audio.layer(p.bed,p.bed,undefined,1-this.pressure*.58,()=>{
            if(this.active || !valid())return
            this.active=true
            audio.dungeonMetric(`${p.region??"dungeon"}_active`)
            if(p.region && this.start!==undefined)audio.dungeonMetric(`${p.region}_ms`,Math.round(performance.now()-this.start))
        },valid)
        const fire=sources?.nearest(center,this.fire,this.sees)
        const layer=this.pressure>0?p.fight:fire || !sources?p.near:undefined
        if(this.layer && (layer!==this.layer || (layer===p.near && fire!==this.fire))) audio.stopPersistent(this.layer)
        this.fire=fire
        this.layer=layer
        if(layer===p.fight) audio.layer(layer,layer,undefined,this.pressure,undefined,valid)
        if(layer===p.near){
            const distance=fire?Math.hypot(center.x-fire.x,center.y-fire.y):200
            audio.layer(layer,layer,fire,1/(1+(distance/145)**2),undefined,valid)
        }
        if(!this.sparse) this.sparse=now+1800
        if(now<this.sparse) return
        this.sparse=now+(fight?8500:3100)+(++this.index*1879%3600)
        if((sources || (p.region && fight)) && this.index%3===0){
            const enemy=game.enemyTeam.getChildren(true).find(u=>u.active && u.visible && u.health>0 &&
                Math.hypot(u.x-center.x,u.y-center.y)<230 && audio.canHear(u,u))
            if(enemy){
                audio.play(p.presence,enemy,enemy,false,{valid:()=>valid() && enemy.active && enemy.visible})
                return
            }
        }
        const key=this.index%2?p.detail:p.far
        const points=key===p.detail?sources?.drops:sources?.links
        const point=points?.find(p=>Math.hypot(center.x-p.x,center.y-p.y)<420 && this.sees(p))??fire
        if(!sources || point) audio.play(key,point,undefined,false,{valid})
    }
    close(){
        const p=this.profile
        if(!p || !this.entered) return
        this.profile=undefined
        this.generation++
        this.resetSteps()
        for(const id of [p.bed,p.near,p.fight]) this.audio.stopPersistent(id)
        if(p.region)this.audio.leaveForestTheme()
        let residual=0
        for(const voice of this.audio.mixer?.voices??[]){
            const def=sounds[voice.key]
            if(def.pack!==sounds[p.bed].pack || voice.preview)continue
            if(!p.region && def.channel!=="ambient" && voice.key!==p.step)continue
            if(def.mode==="persistent") residual++
            voice.stop()
        }
        this.audio.dungeonMetric(`${p.region??"dungeon"}_exits`)
        if(residual) this.audio.dungeonMetric(`${p.region??"dungeon"}_residual`,residual)
        this.start=undefined
        this.entered=this.active=false
        this.next=this.sparse=this.pressure=0
        this.layer=this.fire=undefined
    }
}

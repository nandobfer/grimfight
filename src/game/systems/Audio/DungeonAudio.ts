import { realm, templePack, type Realm } from "./TempleAbyssAudioCatalog"
import type { Creature } from "../../creature/Creature"
import type { Game } from "../../scenes/Game"
import type { Point } from "./AudioCatalog"
import type { AudioDirector } from "./AudioDirector"
import type { DungeonAudioSources } from "./DungeonAudioSources"
import { dungeonPack } from "./DungeonAudioCatalog"
import { sounds } from "./AudioCatalog"

export class DungeonAudio {
    private positions=new Map<Creature,Point & {distance:number}>()
    private step?:{actor:Creature;point:Point;track:Point}
    private fire?:Point
    private next=0
    private sparse=0
    private index=0
    private entered=false
    private region?:Realm
    private since=0
    private arenaPoint?:Point
    private active=false
    private pressure=0
    private generation=0
    private layer?: "tension"|"embers"
    constructor(private game:Game, private audio:AudioDirector, private sources?:DungeonAudioSources){
        audio.life.add(()=>this.close())
        audio.life.on(game.events,"pause",()=>this.resetSteps())
        audio.life.on(game.game.events,"pause",()=>this.resetSteps())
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
        const r=realm(game.appearance.theme)
        if(!r && game.appearance.theme!=="dark-dungeon") return this.close()
        if(this.region!==r) this.close()
        this.region=r
        if(r && !sources){
            this.arenaPoint??={x:center.x+(r==="temple"?145:-145),y:center.y}
            if(fight) for(const u of game.playerTeam.getChildren())
                this.walk(u,u.x,u.y,!u.moving || u.moveLocked)
            else if(this.positions.size) this.resetSteps()
        }
        const step=this.step
        this.step=undefined
        const generation=this.generation
        if(step && step.actor.active && step.actor.visible && audio.canHear(step.actor,step.point))
            audio.play(r?`${r}-walk`:"stoneStep",step.point,step.actor,false,{
                valid:()=>generation===this.generation && step.actor.active && this.positions.get(step.actor)===step.track,
                priority:step.actor===audio.hero?3:4,
            })
        const now=game.combatClock.nowMs
        if(now<this.next) return
        const valid=()=>generation===this.generation
        this.next=now+100
        if(!this.entered){
            this.entered=true
            this.since=performance.now()
            audio.dungeonMetric(r?`${r}_entries`:"dungeon_entries")
        }
        this.pressure=Math.min(1,Math.max(0,this.pressure+(fight ? .25 : -.14)))
        audio.layer("cavern",r?`${r}-air`:"cavern",undefined,1-this.pressure*.58,()=>{
            if(!this.active && valid()){
                this.active=true
                audio.dungeonMetric(r?`${r}_active`:"dungeon_active")
                if(r){
                    audio.dungeonMetric(`${r}_loads`)
                    audio.dungeonMetric(`${r}_load_ms`,Math.round(performance.now()-this.since))
                }
            }
        })
        const fire=sources?.nearest(center,this.fire,this.sees)??this.arenaPoint
        const layer=this.pressure>0?"tension":fire || !sources?"embers":undefined
        if(this.layer && (layer!==this.layer || (layer==="embers" && fire!==this.fire))) audio.stopPersistent(this.layer)
        this.fire=fire
        this.layer=layer
        if(layer==="tension") audio.layer(layer,r?`${r}-fight`:layer,undefined,this.pressure)
        if(layer==="embers"){
            const distance=fire?Math.hypot(center.x-fire.x,center.y-fire.y):200
            audio.layer(layer,r?`${r}-near`:layer,fire,1/(1+(distance/145)**2))
        }
        if(!this.sparse) this.sparse=now+1800
        if(now<this.sparse) return
        this.sparse=now+(fight?8500:3100)+(++this.index*1879%3600)
        if((sources || r && fight) && this.index%3===0){
            const enemy=game.enemyTeam.getChildren(true).find(u=>u.active && u.visible && u.health>0 &&
                Math.hypot(u.x-center.x,u.y-center.y)<230 && audio.canHear(u,u))
            if(enemy){
                audio.play(r?`${r}-approach`:"presence",enemy,enemy,false,{valid:()=>valid() && enemy.active && enemy.visible})
                return
            }
        }
        const key=this.index%2?"drip":"chains"
        const points=key==="drip"?sources?.drops:sources?.links
        const point=points?.find(p=>Math.hypot(center.x-p.x,center.y-p.y)<420 && this.sees(p))??fire
        if(!sources || point) audio.play(r?key==="drip"?`${r}-echo`:`${r}-dust`:key,point,undefined,false,{valid})
    }
    close(){
        if(!this.entered) return
        this.generation++
        this.resetSteps()
        for(const id of ["cavern","embers","tension"]) this.audio.stopPersistent(id)
        const r=this.region
        const pack=r?templePack:dungeonPack
        if(r) this.audio.invalidateTheme()
        for(const voice of this.audio.mixer?.voices??[]){
            const def=sounds[voice.key]
            if(def.pack!==pack || voice.preview || (!r && def.channel!=="ambient")) continue
            voice.stop()
        }
        let residual=0
        for(const v of this.audio.mixer?.voices??[]) if(!v.preview && sounds[v.key].pack===pack && (r || sounds[v.key].mode==="persistent")) residual++
        this.audio.dungeonMetric(r?`${r}_exits`:"dungeon_exits")
        if(residual) this.audio.dungeonMetric(r?`${r}_residual`:"dungeon_residual",residual)
        this.region=this.arenaPoint=undefined
        this.entered=this.active=false
        this.next=this.sparse=this.pressure=0
        this.layer=this.fire=undefined
    }
}

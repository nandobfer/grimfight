import type { AudioDirector } from "./AudioDirector"
import type { Point } from "./AudioCatalog"
import type { explorationSounds } from "./ExplorationAudioCatalog"
import type { ExploreMetric } from "./ExplorationAudioMetrics"
import type { DungeonDoor } from "../Adventure/Dungeon/DungeonGeometry"
import { budget } from "./AudioMixer"

type Sound=keyof typeof explorationSounds|"gold"|"chest"
type Options={valid?:()=>boolean; doorVisible?:()=>boolean; priority?:number; delay?:number; confirmed?:number; settled?:()=>void; ready?:()=>boolean}
type Pending={due:number; deadline:number; generation:number; run:()=>void; cancel:()=>void}

export class ExplorationAudio {
    private pending=new Set<Pending>()
    private falls=new Map<string,{present:()=>void; collect?:()=>void}>()
    private epoch=0
    private doors=new WeakSet<DungeonDoor>()
    constructor(private director:AudioDirector, private now:()=>number, private metric:(key:ExploreMetric,value?:number)=>void){}
    duplicate(){this.metric("explore_duplicate")}
    door(door:DungeonDoor,visible:()=>boolean){
        if(this.doors.has(door))return this.duplicate()
        this.doors.add(door)
        const {x,y,width,height,gate}=door.bounds
        if(visible())this.play(gate?"gateOpen":"doorOpen",{x:x+width/2,y:y+height/2},{doorVisible:visible})
    }
    tick(now:number){
        for(const entry of this.pending){
            if(entry.generation!==this.director.generation || performance.now()>entry.deadline)entry.cancel()
            else if(now>=entry.due)entry.run()
        }
    }
    clear(){
        this.epoch++
        this.falls.clear()
        for(const entry of this.pending)entry.cancel()
    }
    placement(present:()=>void){
        const epoch=this.epoch
        return ()=>{if(epoch===this.epoch)present()}
    }
    fall(id:string,key:Extract<Sound,`fall${string}`>,point:Point,options:Options){
        let presented=false
        const fall:{present:()=>void;collect?:()=>void}={
            present:this.placement(()=>{
                if(presented || this.falls.get(id)!==fall)return
                presented=true
                this.play(key,point,{...options,settled:()=>{
                    this.falls.delete(id)
                    fall.collect?.()
                }})
            }),
        }
        this.falls.set(id,fall)
        return (visible=true)=>{
            if(visible)fall.present()
            else if(this.falls.get(id)===fall)this.falls.delete(id)
        }
    }
    collect(id:string|undefined,key:"gold"|Extract<Sound,`take${string}`>,point:Point|undefined,priority:number){
        const confirmed=performance.now()
        const fall=id && this.falls.get(id)
        if(!fall)return this.play(key,point,{priority,confirmed})
        // A carteira já mudou. Só a voz aguarda o início ou descarte da queda.
        fall.collect=()=>this.play(key,point,{priority,confirmed,delay:45})
        fall.present()
    }
    play(key:Sound,point?:Point,options:Options={}){
        const {director}=this
        const epoch=this.epoch
        const confirmed=options.confirmed??performance.now()
        if(point && !(options.doorVisible?.()??director.sees(point)))return options.settled?.()
        const finish=(result:ExploreMetric)=>{
            if(!this.pending.delete(entry))return
            this.metric(result,result==="explore_played"?Math.round(performance.now()-confirmed):1)
            if(epoch===this.epoch && entry.generation===director.generation)options.settled?.()
        }
        const entry:Pending={
            generation:director.generation,due:this.now()+(options.delay??0),deadline:Infinity,
            cancel:()=>finish("explore_dropped"),
            run:()=>{
                if(options.ready && !options.ready())return
                entry.due=Infinity
                entry.deadline=performance.now()+budget.late
                if(options.valid && !options.valid())return entry.cancel()
                director.play(key,point,undefined,false,{
                    valid:()=>this.pending.has(entry) && (options.valid?.()??true),
                    priority:options.priority,doorVisible:options.doorVisible,
                    grouped:()=>finish("explore_grouped"), rejected:entry.cancel, started:()=>finish("explore_played"),
                })
            },
        }
        this.pending.add(entry)
        if(!options.delay)entry.run()
    }
}

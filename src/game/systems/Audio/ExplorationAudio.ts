import type { AudioDirector } from "./AudioDirector"
import type { Point } from "./AudioCatalog"
import type { explorationSounds } from "./ExplorationAudioCatalog"
import type { ExploreMetric } from "./ExplorationAudioMetrics"
import type { DungeonDoor } from "../Adventure/Dungeon/DungeonGeometry"

type Sound=keyof typeof explorationSounds|"gold"|"chest"
type Options={valid?:()=>boolean; doorVisible?:()=>boolean; priority?:number; delay?:number; confirmed?:number; started?:()=>void}
type Pending={due:number; generation:number; run:()=>void; cancel:()=>void}

export class ExplorationAudio {
    private pending=new Set<Pending>()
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
            if(entry.generation!==this.director.generation)entry.cancel()
            else if(now>=entry.due)entry.run()
        }
    }
    clear(){
        this.epoch++
        for(const entry of this.pending)entry.cancel()
    }
    placement(present:()=>void){
        const epoch=this.epoch
        return ()=>{if(epoch===this.epoch)present()}
    }
    play(key:Sound,point?:Point,options:Options={}){
        const {director}=this
        const confirmed=options.confirmed??performance.now()
        if(point && !(options.doorVisible?.()??director.sees(point)))return
        const finish=(result:ExploreMetric)=>{
            if(!this.pending.delete(entry))return
            this.metric(result,result==="explore_played"?Math.round(performance.now()-confirmed):1)
            if(result==="explore_played")options.started?.()
        }
        const entry:Pending={
            generation:director.generation,due:this.now()+(options.delay??0),
            cancel:()=>finish("explore_dropped"),
            run:()=>{
                entry.due=Infinity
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

import { music, type Track } from "./MusicCatalog"

const contexts:Partial<Record<Track,string>>={
    sepulchre:"necropolis_region",condemned:"necropolis_region",nightLord:"necropolis_boss",
    drowned:"abyss_region",awakening:"abyss_boss"
}
export const categories=new Set(Object.values(contexts))
export type ThematicReport=(event:"enter"|"start"|"gap"|"exit"|"cancel",category:string)=>void

/** One local observation per continuous intent, including retries and resync. */
export class ThematicMusicMetrics {
    private key?:Track
    private category?:string
    private started=false
    constructor(private emit?:ThematicReport){}
    suspend(){
        if(this.category && !this.started) {
            this.emit?.("cancel",this.category)
            this.category=undefined
        }
    }
    select(key?:Track,enabled=false){
        if(key && !enabled) this.suspend()
        if(this.key!==key){
            if(this.category) this.emit?.("exit",this.category)
            this.key=key
            this.category=undefined
            this.started=false
        }
        if(!this.category && key && enabled && music[key].distributable){
            this.category=contexts[key]
            if(this.category) this.emit?.("enter",this.category)
        }
    }
    start(key:Track){
        if(this.category && key===this.key && !this.started){
            this.started=true
            this.emit?.("start",this.category)
        }
    }
    gap(key:Track){
        if(this.category && key===this.key) this.emit?.("gap",this.category)
    }
}

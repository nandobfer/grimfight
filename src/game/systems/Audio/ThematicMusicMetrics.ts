import { music, type Track } from "./MusicCatalog"
import { adventureCatalog } from "./AdventureMusicCatalog"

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
    exit(){ this.expect(undefined,false) }
    boss(species:string|undefined,enabled:boolean){
        this.expect(species==="lich"?"nightLord":species==="devourer"?"awakening":undefined,enabled)
    }
    region(theme:string|undefined,preferred:"sepulchre"|"condemned",enabled:boolean){
        if(theme==="necropolis"){
            // Suspension cancels the sample, but the expected track belongs to the period.
            if(this.key==="sepulchre" || this.key==="condemned") return this.expect(this.key,enabled)
            const alternate=preferred==="sepulchre"?"condemned":"sepulchre"
            this.expect(adventureCatalog.available(preferred)?preferred:
                adventureCatalog.available(alternate)?alternate:undefined,enabled)
        } else this.expect(theme==="abyssal-void"?"drowned":undefined,enabled)
    }
    private expect(key:Track|undefined,enabled:boolean){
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

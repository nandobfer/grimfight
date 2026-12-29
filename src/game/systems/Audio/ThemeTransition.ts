import { music, type ThemeTrack, type Track } from "./MusicCatalog"

type Category="area"|"boss"
type Event="eligible"|"matched"|"selection_failed"|"interruptions"
export type ThemeReport=(category:Category,event:Event,entry:object,ms:number)=>void

/** One logical entry across pauses and load retries. Never serialize its identity. */
export class ThemeTransition {
    private since?:number
    private elapsed=0
    private entered=false
    private matched=false
    private failed=false
    private constructor(readonly expected:ThemeTrack,private category:Category,private report:ThemeReport){}
    static create(expected:ThemeTrack|undefined,report?:ThemeReport){
        if(expected && report && music[expected].distributable)
            return new ThemeTransition(expected,music[expected].screen==="boss"?"boss":"area",report)
    }
    resume(selected?:Track){
        if(this.matched || this.since!==undefined)return
        this.since=performance.now()
        if(!this.entered)this.report(this.category,"eligible",this,0)
        this.entered=true
        if(selected!==this.expected)this.failure()
    }
    suspend(){
        if(this.since!==undefined)this.elapsed+=performance.now()-this.since
        this.since=undefined
    }
    start(selected:Track){
        if(this.matched || !this.entered || selected!==this.expected)return
        this.suspend()
        this.matched=true
        this.report(this.category,"matched",this,Math.round(this.elapsed))
    }
    failure(){
        if(this.matched)this.report(this.category,"interruptions",this,0)
        else if(!this.failed)this.report(this.category,"selection_failed",this,0)
        this.failed=true
    }
}

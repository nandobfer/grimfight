import { music, type Track } from "./MusicCatalog"

const contexts = {
    grove:"forest_explore", wrath:"forest_boss", snow:"ice_explore", frostMarch:"ice_boss",
} as const
export const themeContexts = Object.values(contexts)
type Context = typeof themeContexts[number]
type Signal = "eligible"|"matched"|"selection_failed"|"interruptions"
export type ThemeReport = (context:Context,signal:Signal,entry:object,ms:number)=>void

/** One local identity for a transition, including its retries and suspensions. */
export class ThemeMusicEntry {
    private since?:number
    private elapsed=0
    private eligible=false
    private matched=false
    private failed=false
    private constructor(private expected:Track,private context:Context,private report:ThemeReport){}
    static create(key:Track|undefined,report?:ThemeReport){
        if(!key || !report || !music[key].distributable || !(key in contexts)) return
        return new ThemeMusicEntry(key,contexts[key as keyof typeof contexts],report)
    }
    static selection(expected:Track|undefined,actual:Track|undefined,enabled:boolean,report?:ThemeReport){
        const entry=this.create(expected,report)
        if(entry && expected!==actual && enabled){
            entry.begin()
            entry.error()
        }
        return entry
    }
    begin(){
        if(!this.eligible){
            this.eligible=true
            this.report(this.context,"eligible",this,0)
        }
        if(!this.matched) this.since ??= performance.now()
    }
    pause(){
        if(this.since!==undefined) this.elapsed+=performance.now()-this.since
        this.since=undefined
    }
    start(actual:Track){
        if(this.matched || !this.eligible) return
        if(actual!==this.expected) return this.error()
        this.pause()
        this.matched=true
        this.report(this.context,"matched",this,Math.round(this.elapsed))
    }
    error(){
        if(this.matched) this.report(this.context,"interruptions",this,0)
        else if(this.eligible && !this.failed){
            this.failed=true
            this.report(this.context,"selection_failed",this,0)
        }
    }
}

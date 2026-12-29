export const exploreMetrics=["explore_played","explore_grouped","explore_dropped","explore_duplicate"] as const
export type ExploreMetric=typeof exploreMetrics[number]

// A played event carries elapsed milliseconds, including zero. Other outcomes carry no payload.
export class ExplorationAudioMetrics {
    private outcomes={played:0,grouped:0,dropped:0,duplicate:0}
    private active=false
    private sum=0
    private samples=0
    private ms=0
    private overflow=0
    add(key:ExploreMetric,value:number){
        if(!exploreMetrics.includes(key)||!Number.isSafeInteger(value)||value<0)return
        const field=key.slice(8) as keyof typeof this.outcomes
        if(this.outcomes[field]>=65535 || (field==="played" && this.ms+value>2147483647)){
            this.overflow=Math.min(65535,this.overflow+1)
            return
        }
        this.outcomes[field]++
        if(field==="played") this.ms+=value
        this.active=true
    }
    sample(fps:number){
        if(!this.active || this.samples>=12)return
        this.samples++
        this.sum+=fps
        this.active=false
    }
    flush():Record<string,number|string>{
        const {played,grouped,dropped,duplicate}=this.outcomes
        if(!played&&!grouped&&!dropped&&!duplicate)return {}
        const avg=this.sum/this.samples
        const result={
            audio_explore_confirmed:played+grouped+dropped,audio_explore_played:played,
            audio_explore_grouped:grouped,audio_explore_duplicate:duplicate,audio_explore_dropped:dropped,
            audio_explore_ms:this.ms,audio_explore_timed:played,audio_explore_samples:this.samples,
            audio_explore_fps:!this.samples?"unknown":avg<30?"<30":avg<50?"30-49":avg<60?"50-59":"60+",
            audio_explore_overflow:this.overflow,
        }
        this.outcomes={played:0,grouped:0,dropped:0,duplicate:0}
        this.sum=this.samples=this.ms=this.overflow=0
        this.active=false
        return result
    }
}

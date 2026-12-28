import { budget } from "./AudioMixer"

export const synergyMetrics=["synergy_played","synergy_dropped","synergy_grouped","synergy_recompute",
    "synergy_duplicate","synergy_combat","synergy_peak"] as const
export type SynergyMetric=typeof synergyMetrics[number]

export class TraitAudioMetrics {
    private activity=false
    private samples=0
    private fps=0
    private fields:Record<string,number>={}
    private dropped=new Map<object,number>()
    private published=new WeakSet<object>()
    add(key:SynergyMetric,count:number,confirmation?:object){
        if(!Number.isSafeInteger(count) || count<1)return
        if(confirmation && (this.published.has(confirmation) || (key==="synergy_dropped" && this.dropped.has(confirmation))))return
        this.activity=true
        const name=`audio_${key}`, f=this.fields
        // A successful start settles a provisional rejection, even across a flush.
        if(key==="synergy_played" && confirmation && this.dropped.delete(confirmation)){
            f.audio_synergy_dropped--
            f.audio_synergy_played=(f.audio_synergy_played??0)+1
            return
        }
        const outcome=key==="synergy_played" || key==="synergy_dropped"
        const total=outcome?"audio_synergy_eligible":name
        const delta=key==="synergy_peak"?Math.max(0,count-(f[name]??0)):count
        const accepted=Math.min(delta,65535-(f[total]??0))
        if(key==="synergy_dropped" && confirmation && accepted)this.dropped.set(confirmation,performance.now()+budget.late)
        if(delta>accepted) f.audio_synergy_overflow=Math.min(65535,(f.audio_synergy_overflow??0)+delta-accepted)
        if(outcome) f[total]=(f[total]??0)+accepted
        f[name]=(f[name]??0)+accepted
    }
    sample(value:number){
        if(!this.activity)return
        this.samples++
        this.fps+=value
        this.activity=false
    }
    flush(final:boolean){
        // Keep only rejections whose concurrent requests can still start.
        const now=performance.now()
        for(const [confirmation,deadline] of this.dropped){
            if(!final && now<=deadline)continue
            this.published.add(confirmation)
            this.dropped.delete(confirmation)
        }
        const pending=this.dropped.size
        if(pending){
            this.fields.audio_synergy_eligible-=pending
            this.fields.audio_synergy_dropped-=pending
        }
        const result=this.summary()
        this.fields=pending?{audio_synergy_eligible:pending,audio_synergy_dropped:pending}:{}
        this.samples=this.fps=0
        this.activity=false
        return result
    }
    summary(){
        if(!Object.keys(this.fields).length)return {}
        const rate=this.fps/this.samples
        const result:Record<string,string|number>={audio_synergy_eligible:0,audio_synergy_samples:this.samples,
            audio_synergy_fps:!this.samples?"unknown":rate<30?"<30":rate<50?"30-49":rate<60?"50-59":"60+"}
        for(const k of synergyMetrics)result[`audio_${k}`]=0
        return {...result,...this.fields}
    }
}

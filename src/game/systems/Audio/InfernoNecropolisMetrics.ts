export const regions=["inferno","necropole","covil"] as const
const counters=["entries","active","loads","ms","timely","missed","exits","residual"] as const
export type Region=typeof regions[number]
export type RegionalMetric=`${Region}_${typeof counters[number]}`
export const regionalMetrics=regions.flatMap(region=>counters.map(key=>`${region}_${key}` as const))
export function regionFor(theme?:string){
    if(theme==="dragons-lair")return "covil"
    return theme==="infernal-throne"?"inferno":theme==="necropolis"?"necropole":undefined
}
export class WarningSample {
    onFinish?:()=>void
    private pending=true
    constructor(private region:Region,private record:(key:RegionalMetric)=>void){}
    finish(played=false){
        if(!this.pending)return
        this.pending=false
        this.onFinish?.()
        this.record(`${this.region}_${played?"timely":"missed"}`)
    }
}

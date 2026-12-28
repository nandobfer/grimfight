import type { Creature } from "../../creature/Creature"

export const bestMetrics = ["best_requests","best_played","best_grouped","best_dropped","best_peak",
    "best_eligible","best_signed"] as const
export type BestMetric = typeof bestMetrics[number]

/** Group references never leave the scene. A signed encounter can settle early;
 * unsigned ones wait until the round/scene ends, even across summary windows. */
export class BestiaryMetrics {
    private active = 0
    private encounters = new Map<object,boolean>()
    constructor(private metric:(key:BestMetric,count?:number)=>void) {}

    request(group?:object) {
        if(group && !this.encounters.has(group)) this.encounters.set(group,false)
        this.metric("best_requests")
    }
    start(group?:object) {
        if(group && this.encounters.get(group)===false) {
            this.encounters.set(group,true)
            this.metric("best_eligible")
            this.metric("best_signed")
        }
        this.metric("best_played")
        this.metric("best_peak",++this.active)
    }
    release(){ this.active = Math.max(0,this.active-1) }
    finish(){
        for(const signed of this.encounters.values()) if(!signed) this.metric("best_eligible")
        this.encounters.clear()
    }
}

export class AdventureAudioGroups {
    private groups = new WeakMap<Creature,object>()
    private members = new Map<string,object>()
    private boss = {}
    private lastGroup?: object
    register(u:Creature,id:string,group:object) {
        this.groups.set(u,group)
        this.members.set(id,group)
    }
    private find(unit?:Creature): object | undefined {
        if(!unit) return
        const extra = /^(?:guard|half):(\d+:\d+):/.exec(unit.id)
        if(extra) return this.members.get(extra[1])
        if(unit.id?.startsWith("king:")) return this.boss
        return this.groups.get(unit) ?? (unit.master && this.groups.get(unit.master))
    }
    resolve(actor?:Creature,victim?:Creature,step=false) {
        const group = this.find(actor) ?? this.find(victim) ?? this.find(actor?.target)
        // A patrol can be heard without pulling its pack. An allied summon
        // without a current target belongs to the ongoing fight, never a new one.
        if(step && !actor?.target && !victim) return undefined
        if(group) return this.lastGroup = group
        if(actor && (actor.master ?? actor).team === actor.scene?.playerTeam) return this.lastGroup
        return this.lastGroup = this.boss
    }
}

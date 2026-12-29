import type { Phase } from "../Adventure/Expedition/AdventureExpedition"

export const timing = { confirm:1200, minimum:8000, grace:5000, burst:2400, group:220, limit:48 }
const pressure = { enter:5, keep:3, crowded:7 }
export type Frame = {
    phase:Phase; revision:number; rage:boolean; near:boolean; shop:boolean; voting?:boolean
}
type Pulse = {at:number; actor:object; member:object; local:boolean; occurrence?:number}

/** One instance per attempt/floor. Only new activity counts, never a restored deadline. */
export class AdventureMusicState {
    private pulses:Pulse[]=[]
    private since=-Infinity
    private last=-Infinity
    private entered=-Infinity
    private phase?:Phase
    private revision=-1
    private combat=false
    private intense=false
    private clear() {
        this.pulses.length=0
        this.since=this.last=this.entered=-Infinity
        this.combat=this.intense=false
    }
    reset() {
        this.clear()
        this.phase=undefined
        this.revision=-1
    }
    contact(at:number,actor:object,member:object,local:boolean,occurrence?:number) {
        const previous=this.pulses.find(p=>p.actor===actor && (
            occurrence!==undefined && occurrence===p.occurrence ||
            at-p.at<timing.group && (occurrence===undefined || p.occurrence===undefined)))
        if(previous){
            previous.local ||= local
            previous.occurrence ??= occurrence
            return
        }
        if(this.pulses.length>=timing.limit) this.pulses.shift()
        this.pulses.push({at,actor,member,local,occurrence})
        if(at-this.last>=timing.grace) this.since=at
        this.last=at
    }
    tick(now:number,f:Frame) {
        const victory=f.phase==="won" && this.phase==="battle" && f.revision>this.revision
        this.revision=f.revision
        this.phase=f.phase
        if(f.phase!=="explore"){
            this.clear()
            if(f.phase==="battle") return {mode:"boss",level:f.rage ? .88 : .74} as const
            if(f.phase==="won") return {mode:victory?"victory":"after",level:.37} as const
            return {mode:"stop",level:0} as const
        }
        let count=0, threat=false, group=false, first:object|undefined
        for(const p of this.pulses){
            if(now-p.at>timing.burst) continue
            first ??= p.member
            group ||= p.member!==first
            threat ||= p.local
            count++
        }
        const age=now-this.last
        this.intense=count >= (this.intense ? pressure.keep : pressure.enter) && (threat || group || count>=pressure.crowded)
        if(!this.combat && age<timing.grace && (this.intense || this.last-this.since>=timing.confirm)){
            this.combat=true
            this.entered=now
        }
        if(this.combat && age>=timing.grace && now-this.entered>=timing.minimum) this.clear()
        if(this.combat){
            if(this.intense) return {mode:"intense",level:.86} as const
            if(age>timing.confirm) return {mode:"recovery",level:.49} as const
            return {mode:"combat",level:.7} as const
        }
        if(age<timing.confirm) return {mode:"suspicion",level:.6} as const
        if(f.shop) return {mode:"shop",level:.26} as const
        if(f.near) return {mode:"gate",level:.63} as const
        return {mode:"explore",level:.47} as const
    }
}

export function discoveredGate(b:{x:number;y:number;width:number;height:number},tile:number,width:number,
    explored:Uint8Array,focus:{x:number;y:number}) {
    for(let y=b.y;y<b.y+b.height;y+=tile)
        for(let x=b.x;x<b.x+b.width;x+=tile)
            if(explored[Math.floor(y/tile)*width+Math.floor(x/tile)] &&
                Math.hypot(focus.x-x-tile/2,focus.y-y-tile/2)<tile*6) return true
    return false
}

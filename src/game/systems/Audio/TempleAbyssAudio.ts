import type { Creature } from "../../creature/Creature"
import type { AdventureSession } from "../Adventure/Multiplayer/AdventureSession"
import type { Strike, Point } from "../MonsterAttacks/StrikeGeometry"
import { BossStrikeAudio } from "./BossStrikeAudio"
import { nativeStrike, thematic } from "./TempleAbyssAudioCatalog"

// Sequence metadata lives only on the wire and in memory. Save snapshots clone the strike.
const sequences=new WeakMap<Strike,number>()
export function markNative(s:Strike,sequence:number){
    sequences.set(s,sequence)
}
export function wireWarning(s?:Strike){
    const meta=s && sequences.get(s)
    return meta && s?{...s,commonSequence:meta}:s
}
export function bodyAction(key:string,actor:string,victim?:string){
    if(key===`react-${victim}`) return !!victim && thematic(victim)
    return thematic(actor) && (key===`step-${actor}` && !victim ||
        key===`attack-${actor}` && !!victim || key===`fall-${actor}` && victim===actor)
}
const point=(p:Point)=>!!p && Number.isFinite(p.x) && Number.isFinite(p.y) && Math.max(Math.abs(p.x),Math.abs(p.y))<=1e5
function valid(u:Creature,s:Strike){
    return nativeStrike(u.name) && s.kind===0 && s.name===u.abilityName &&
        point(s.origin) && Array.isArray(s.points) && s.points.length===1 && point(s.points[0]) &&
        !s.lanes && (!s.regions || Array.isArray(s.regions) && s.regions.every(poly=>Array.isArray(poly)&&poly.every(point))) &&
        (u.name!=="abyssal_crawler" || !!s.landing && point(s.landing)) &&
        [s.duration,s.remaining,s.angle,s.length,s.radius].every(Number.isFinite) &&
        s.duration>0 && s.remaining>0 && s.remaining<=s.duration && s.length>=0 && s.radius>=0
}
type Cast={
    sound:BossStrikeAudio; sequence:number; strike:Strike; due:number; restored:boolean; confirmed:boolean; floor:number
}

const impactWindow=150

/** Replicas hear the locally visible part of an authoritative native cast. */
export class TempleAbyssAudio {
    private casts=new Map<Creature,Cast>()
    private outbound=new Map<Creature,{floor:number;sequence:number;sentAt:number}>()
    private pending=new Map<Creature,{floor:number;sequence:number;sentAt:number}>()
    queueImpact(u:Creature,sequence:number,floor:number){
        if(!u.active || !u.visible) return
        this.outbound.set(u,{floor,sequence,sentAt:performance.now()})
    }
    // AdventureScene updates shared party sight in postupdate, after the impact.
    publish(session:AdventureSession,floor:number){
        for(const [u,event] of this.outbound){
            if(event.floor===floor && u.active && u.visible && performance.now()-event.sentAt<=impactWindow)
                session.send("common-impact",{...event,actor:u.id,species:u.name})
        }
        this.outbound.clear()
    }
    observe(u:Creature,s:Strike|undefined,full:boolean,age:number){
        if(full) this.pending.delete(u)
        const prior=this.casts.get(u)
        if(!s || !valid(u,s) || !Number.isFinite(age) || age<0){
            if(prior && !prior.confirmed) prior.sound.suspend()
            if(full) this.drop(u)
            return
        }
        const seq=s.commonSequence
        if(!seq || seq<1 || !Number.isSafeInteger(seq) || prior && seq<prior.sequence) {
            prior?.sound.suspend()
            return
        }
        const clock=u.scene.combatClock
        const due=clock.nowMs+s.remaining-age*clock.speed
        if(prior && prior.sequence===seq && !full){
            prior.due=Math.min(prior.due,due)
            prior.strike=s
            return
        }
        this.drop(u)
        this.casts.set(u,{sound:new BossStrikeAudio(),sequence:seq,strike:s,due,restored:full,confirmed:false,floor:u.scene.floor})
    }
    confirm(u:Creature,seq:number,age:number){
        const cast=this.casts.get(u)
        if(!Number.isSafeInteger(seq) || seq<1 || !Number.isFinite(age) || age<0 || age>impactWindow ||
            cast && (seq<cast.sequence || seq===cast.sequence && cast.confirmed)) return
        const prior=this.pending.get(u)
        if(prior && prior.sequence>=seq) return
        this.pending.set(u,{floor:u.scene.floor,sequence:seq,sentAt:performance.now()-age})
    }
    reveal(uncertainty=0){
        const now=performance.now()
        for(const [u,event] of this.pending){
            const c=this.casts.get(u)
            const age=now-event.sentAt
            if(event.floor!==u.scene.floor || age>impactWindow || c && event.sequence<c.sequence){
                this.pending.delete(u)
                continue
            }
            if(!c || event.sequence!==c.sequence || !u.visible) continue
            this.pending.delete(u)
            if(c.floor!==event.floor || c.confirmed || !u.active || u.frozen || u.health<=0) continue
            // Reconcile identity even if the reliable packet overtook the first reveal.
            // A confirmed impact leaves zero time for either introductory phase.
            c.sound.update(u,u.name,c.strike,c.sequence,true,Math.min(c.due,u.scene.combatClock.nowMs))
            c.sound.resolve(u,u.name,c.strike,c.sequence,age)
            c.confirmed=true
        }
        for(const [u,c] of this.casts){
            if(c.floor!==u.scene.floor || !u.active || u.frozen || u.health<=0 || u.scene.combatClock.nowMs>c.due+1500){
                this.drop(u)
                continue
            }
            if(c.confirmed) continue
            if(!u.visible || u.control?.warning!==c.strike){
                c.sound.suspend()
                c.restored=true
                continue
            }
            c.sound.update(u,u.name,c.strike,c.sequence,c.restored,c.due,uncertainty)
        }
    }
    private drop(u:Creature){
        this.casts.get(u)?.sound.restore()
        this.casts.delete(u)
    }
    clear(){
        this.outbound.clear()
        this.pending.clear()
        for(const u of this.casts.keys()) this.drop(u)
    }
}

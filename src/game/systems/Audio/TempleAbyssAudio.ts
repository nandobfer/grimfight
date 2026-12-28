import type { Creature } from "../../creature/Creature"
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
    sound:BossStrikeAudio; sequence:number; strike:Strike; due:number; restored:boolean; confirmed:boolean
}

/** Replicas hear the locally visible part of an authoritative native cast. */
export class TempleAbyssAudio {
    private casts=new Map<Creature,Cast>()
    observe(u:Creature,s:Strike|undefined,full:boolean,age:number){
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
        this.casts.set(u,{sound:new BossStrikeAudio(),sequence:seq,strike:s,due,restored:full,confirmed:false})
    }
    confirm(u:Creature,seq:number,age:number){
        const cast=this.casts.get(u)
        if(!cast || cast.sequence!==seq || cast.confirmed || !Number.isFinite(age) || age<0 || age>150) return
        cast.confirmed=true
        cast.sound.resolve(u,u.name,cast.strike,seq,age)
    }
    reveal(uncertainty=0){
        for(const [u,c] of this.casts){
            if(!u.active || u.frozen || u.health<=0 || u.scene.combatClock.nowMs>c.due+1500){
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
        for(const u of this.casts.keys()) this.drop(u)
    }
}

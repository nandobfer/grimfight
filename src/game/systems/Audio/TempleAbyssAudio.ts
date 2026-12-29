import type { Creature } from "../../creature/Creature"
import type { AdventureSession } from "../Adventure/Multiplayer/AdventureSession"
import type { Strike, Point } from "../MonsterAttacks/StrikeGeometry"
import { BossStrikeAudio } from "./BossStrikeAudio"
import { nativeStrike, thematic } from "./TempleAbyssAudioCatalog"
import { matchesLairStrike } from "./DragonsLairAudio"
import { lairCommon } from "../MonsterAttacks/DragonStrike"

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
    return (nativeStrike(u.name) || matchesLairStrike(u,s)) && s.kind===0 && s.name===u.abilityName &&
        point(s.origin) && Array.isArray(s.points) && s.points.length===1 && point(s.points[0]) &&
        !s.lanes && (!s.regions || Array.isArray(s.regions) && s.regions.every(poly=>Array.isArray(poly)&&poly.every(point))) &&
        (u.name!=="abyssal_crawler" || !!s.landing && point(s.landing)) &&
        [s.duration,s.remaining,s.angle,s.length,s.radius].every(Number.isFinite) &&
        s.duration>0 && s.remaining>0 && s.remaining<=s.duration && s.length>=0 && s.radius>=0
}
type Cast={sound:BossStrikeAudio; sequence:number; due:number; floor:number} &
    ({confirmed:false; strike:Strike; restored:boolean} | {confirmed:true})
type Impact={floor:number;sequence:number;sentAt:number;position?:Point}

const impactWindow=150

/** Replicas hear the locally visible part of an authoritative native cast. */
export class TempleAbyssAudio {
    private syncedAt=-Infinity
    private casts=new Map<Creature,Cast>()
    private outbound=new Map<Creature,Impact & {victims?:ReadonlySet<Creature>}>()
    private pending=new Map<Creature,Impact & {victim?:Creature}>()
    queueImpact(u:Creature,sequence:number,floor:number,s:Strike,victims?:ReadonlySet<Creature>){
        if(!u.active || !u.visible) return
        let p=u.name==="abyssal_crawler"?s.landing:
            u.name==="void_watcher" || u.name==="solar_construct"?s.points[0]:s.origin
        if(!p || !point(p)) return
        if(!u.scene.audioDirector?.sees(p)){
            if(u.name!=="solar_construct") return
            p=u
        }
        this.outbound.set(u,{floor,sequence,sentAt:performance.now(),position:{x:p.x,y:p.y},victims})
    }
    // AdventureScene updates shared party sight in postupdate, after the impact.
    publish(session:AdventureSession,floor:number,party:{humans:readonly {unit:Creature;encounter:{playerId:string}}[]}){
        for(const [u,event] of this.outbound){
            if(event.floor!==floor || !u.active || !u.visible || performance.now()-event.sentAt>impactWindow) continue
            let position=event.position
            if(!position || !u.scene.audioDirector?.sees(position)){
                if(u.name!=="solar_construct") continue
                position={x:u.x,y:u.y}
            }
            const {sequence,sentAt,victims}=event
            for(const {unit,encounter:{playerId}} of party.humans){
                if(!playerId || playerId===session.id) continue
                const heroHit=victims?.has(unit)===true
                session.send("common-impact",{floor,sequence,sentAt,position,actor:u.id,species:u.name,heroHit},false,playerId)
            }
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
            if(prior.confirmed) return
            prior.due=Math.min(prior.due,due)
            prior.strike=s
            return
        }
        this.drop(u)
        this.casts.set(u,{sound:new BossStrikeAudio(),sequence:seq,strike:s,due,restored:full,confirmed:false,floor:u.scene.floor})
    }
    confirm(u:Creature,seq:number,age:number,position?:Point,victim?:Creature,sentAt?:number){
        if(sentAt!==undefined && (!Number.isFinite(sentAt) || sentAt<=this.syncedAt))return
        if(position!==undefined && !point(position)) return
        const cast=this.casts.get(u)
        if(!Number.isSafeInteger(seq) || seq<1 || !Number.isFinite(age) || age<0 || age>impactWindow ||
            cast && (seq<cast.sequence || seq===cast.sequence && cast.confirmed)) return
        const prior=this.pending.get(u)
        if(prior && prior.sequence>=seq) return
        this.pending.set(u,{floor:u.scene.floor,sequence:seq,sentAt:performance.now()-age,position,victim})
    }
    interruptBreath(u:Creature,sequence:number){
        if(u.name!=="drake")return
        if(this.pending.get(u)?.sequence===sequence)this.pending.delete(u)
        const cast=this.casts.get(u)
        if(cast?.sequence===sequence){
            cast.sound.suspend()
            this.casts.set(u,{sound:cast.sound,sequence,due:cast.due,floor:cast.floor,confirmed:true})
        }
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
            if(!u.visible) continue
            if(!c || event.sequence!==c.sequence){
                const p=event.position, audio=u.scene.audioDirector
                if(!p || !(nativeStrike(u.name) || lairCommon(u.name)) || !audio?.canHear(u,p) || !audio.sees(p)) continue
                this.pending.delete(u)
                if(!u.active || u.frozen || u.health<=0) continue
                this.drop(u)
                const sound=new BossStrikeAudio()
                this.casts.set(u,{sound,sequence:event.sequence,floor:event.floor,due:u.scene.combatClock.nowMs,confirmed:true})
                const hero=audio.hero
                const victim=hero && hero===event.victim && hero.visible && audio.sees(hero) ? hero : undefined
                if(audio.audible("combat")) sound.playImpact(u,u.name,p,victim,age)
                continue
            }
            this.pending.delete(u)
            if(c.floor!==event.floor || c.confirmed || !u.active || u.frozen || u.health<=0) continue
            // Reconcile identity even if the reliable packet overtook the first reveal.
            // A confirmed impact leaves zero time for either introductory phase.
            c.sound.update(u,u.name,c.strike,c.sequence,true,Math.min(c.due,u.scene.combatClock.nowMs))
            c.sound.resolve(u,u.name,c.strike,c.sequence,age)
            this.casts.set(u,{sound:c.sound,sequence:c.sequence,due:c.due,floor:c.floor,confirmed:true})
        }
        for(const [u,c] of this.casts){
            if(c.floor!==u.scene.floor || !u.active || u.frozen || u.health<=0 || u.scene.combatClock.nowMs>c.due+1500){
                this.drop(u)
                continue
            }
            if(c.confirmed){
                if(!u.visible)c.sound.suspend()
                continue
            }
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
    clear(sentAt?:number){
        if(sentAt!==undefined && Number.isFinite(sentAt))this.syncedAt=Math.max(this.syncedAt,sentAt)
        this.outbound.clear()
        this.pending.clear()
        for(const u of this.casts.keys()) this.drop(u)
    }
}

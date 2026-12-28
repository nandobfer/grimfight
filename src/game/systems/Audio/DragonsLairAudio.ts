import type { Creature } from "../../creature/Creature"
import { Lifetime } from "../../tools/Lifetime"
import type { Strike } from "../MonsterAttacks/StrikeGeometry"
import { lairCommon } from "../MonsterAttacks/DragonStrike"

// Common impacts use the FX confirmation, never a second combat action.
export function matchesLairStrike(actor:Creature,s:Strike){
    if(!lairCommon(actor.name) || !s || s.kind!==0 || actor.abilityName!==s.name) return false
    const blast=actor.name==="kobold_bomber"
    return s.dragonArt===(blast?"blast":actor.name==="drake"?"breath":"thrust") &&
        s.shape===(blast?"circles":"strip") && Array.isArray(s.points) && s.points.length===1 &&
        !s.lanes && (!s.regions || Array.isArray(s.regions) && s.regions.every(poly=>Array.isArray(poly) &&
            poly.every(p=>Number.isFinite(p?.x) && Number.isFinite(p?.y)))) && s.length>=0 && s.radius>=0 &&
        [s.origin?.x,s.origin?.y,s.points[0]?.x,s.points[0]?.y,s.radius,s.angle,s.length].every(Number.isFinite)
}

// The telegraph lifetime ends at resolution; the exhalation can outlive it.
export function bindBreath(actor:Creature,stop:()=>void){
    const life=new Lifetime()
    if(typeof actor.once==="function")life.bindTo(actor,["frozen","died","destroy"])
    if(typeof actor.scene.events?.once==="function")life.bindTo(actor.scene.events,["gamestate","shutdown"])
    life.add(stop)
    return life
}

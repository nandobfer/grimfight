import type { Creature } from "../../creature/Creature"

type Point = { x:number; y:number }
type Threat = { source:Creature; origin:Point; cancel:()=>void }
export const vortexMs = 2000
function selectedEnemy(owner:Creature){
    const target=owner.target
    if(!target?.active||target.health<=0||target.scene!==owner.scene)return
    const enemy=target.master??target
    if(enemy.team===owner.scene.enemyTeam)return enemy
}
export function participant(owner:Creature, source:Creature) {
    const enemy = source.master ?? source
    if (owner.scene !== source.scene || enemy.team !== owner.scene.enemyTeam) return false
    if (owner.scene.usesBoard !== false) return true
    const selected = selectedEnemy(owner)
    const group = enemy.control?.encounterGroup
    if (!group || (!enemy.control?.engaged && enemy !== selected && group!=="boss")) return false
    return selected?.control?.encounterGroup ? selected.control.encounterGroup===group :
        group==="boss" || owner.control?.local?.(enemy)===true
}

/** Only unresolved attacks are enrolled; disposing one cannot resolve its impact. */
export class CombatThreatRegistry {
    private static readonly scenes = new WeakMap<object,CombatThreatRegistry>()
    private readonly pending=new Set<Threat>()
    private readonly mouths=new Map<Creature,{end:number;group?:string|null}>()
    static of(scene:Creature['scene']){
        let r=this.scenes.get(scene)
        if(!r){
            r=new CombatThreatRegistry()
            this.scenes.set(scene,r)
            scene.events?.once?.("shutdown",()=>this.scenes.delete(scene))
        }
        return r
    }
    encounter(owner:Creature){
        if(owner.scene.usesBoard!==false)return undefined
        const selected=selectedEnemy(owner)
        if(selected?.control?.encounterGroup)return selected.control.encounterGroup
        const contact=owner.adventureCombat?.contactGroup
        const participants=owner.scene.enemyTeam.getChildren(true,true).filter(t=>t.health>0&&participant(owner,t))
        if(contact){
            if(participants.some(t=>(t.master??t).control?.encounterGroup===contact))return contact
            // A dead caster can still have a live projectile. Only the previous
            // group may retain priority this way, regardless of launch order.
            for(const {source} of this.pending){
                const enemy=source.master??source
                if(source.scene===owner.scene&&enemy.team===owner.scene.enemyTeam&&enemy.control?.encounterGroup===contact)return contact
            }
        }
        const nearest=participants.sort((a,b)=>Number(b.target===owner)-Number(a.target===owner)||
                Math.hypot(a.x-owner.x,a.y-owner.y)-Math.hypot(b.x-owner.x,b.y-owner.y))[0]
        return (nearest?.master??nearest)?.control?.encounterGroup??null
    }
    /** Resolve before death cleanup, while the victim still has a local position. */
    joinAllyFight(owner:Creature,ally:Creature){
        const combat=owner.adventureCombat
        if(!combat)return false
        const group=ally.adventureCombat?.contactGroup
        if(!group)return combat.fighting && (!owner.control?.local || owner.control.local(ally))
        const current=this.group(owner)??this.encounter(owner)
        if(current && current!==group && (combat.contactGroup===current || selectedEnemy(owner) || this.remaining(owner)))return false
        const source=owner.scene.enemyTeam.getChildren(true,true).find(t=>
            (t.master??t).control?.encounterGroup===group && participant(owner,t))
        if(!source && !(current===group && combat.fighting))return false
        if(source)combat.contact(source)
        return combat.fighting
    }
    open(owner:Creature, duration=vortexMs, group=this.encounter(owner)){
        this.mouths.set(owner,{end:owner.scene.combatClock.nowMs+duration,group})
        for(const t of this.pending)this.capture(t)
    }
    group(owner:Creature){return this.remaining(owner)?this.mouths.get(owner)?.group:undefined}
    close(owner:Creature){this.mouths.delete(owner)}
    remaining(owner:Creature){return Math.max(0,(this.mouths.get(owner)?.end??0)-owner.scene.combatClock.nowMs)}
    intercept(source:Creature,origin:Point){
        for(const [owner,{end,group}] of this.mouths){
            if(!owner.active || owner.health<=0 || source.scene.combatClock.nowMs>=end){
                this.close(owner)
                continue
            }
            const enemy=source.master??source
            if(owner.scene!==source.scene||enemy.team!==owner.scene.enemyTeam)continue
            if(owner.scene.usesBoard===false&&(!group||group!==enemy.control?.encounterGroup))continue
            owner.emit("suction",origin.x,origin.y)
            return true
        }
        return false
    }
    private capture(t:Threat){
        if(this.intercept(t.source,t.origin) && this.pending.delete(t))t.cancel()
    }
    track(source:Creature,origin:Point,cancel:()=>void){
        const t={source,origin,cancel}
        this.pending.add(t)
        this.capture(t)
        return ()=>{this.pending.delete(t)}
    }
}

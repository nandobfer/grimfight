import type { Creature } from "../../creature/Creature"

type Point = { x:number; y:number }
type Threat = { source:Creature; origin:Point; cancel:()=>void }
export const vortexMs = 2000
export function participant(owner:Creature, source:Creature) {
    const enemy = source.master ?? source
    if (owner.scene !== source.scene || enemy.team !== owner.scene.enemyTeam) return false
    if (owner.scene.usesBoard !== false) return true
    const selected = owner.target?.master ?? owner.target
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
    private encounter(owner:Creature){
        if(owner.scene.usesBoard!==false)return undefined
        const selected=owner.target?.master??owner.target
        if(selected?.team===owner.scene.enemyTeam&&selected.control?.encounterGroup)return selected.control.encounterGroup
        const contact=owner.adventureCombat?.contactGroup
        if(contact)return contact
        // Before first contact, prefer an attacker targeting this hero. Pending
        // attacks are filtered only after binding the vortex to the encounter.
        const nearest=owner.scene.enemyTeam.getChildren(true,true).filter(t=>participant(owner,t))
            .sort((a,b)=>Number(b.target===owner)-Number(a.target===owner)||
                Math.hypot(a.x-owner.x,a.y-owner.y)-Math.hypot(b.x-owner.x,b.y-owner.y))[0]
        return (nearest?.master??nearest)?.control?.encounterGroup??null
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

import type { Creature } from "../../creature/Creature"
import { combatNow } from "../CombatClock"

export const DISENGAGE_MS = 5000

/** One authority-owned clock per party member. The deadline is exclusive. */
export class AdventureCombatState {
    generation = 0
    lastActivity?: number
    deadline = 0
    private previous = 0
    readonly arcane = { hits: 0, elapsed: 0, period: 0, bonus: 0 }

    constructor(
        private unit: Creature,
        private expire: () => void,
    ) {}

    get fighting() {
        return this.deadline !== 0
    }
    snapshot(now:number){
        return {generation:this.generation,remaining:Math.max(0,this.deadline-now),arcane:{...this.arcane}}
    }
    resume(s:ReturnType<AdventureCombatState['snapshot']>,now:number){
        this.previous=now
        this.generation=s.generation
        this.deadline=s.remaining?now+s.remaining:0
        this.lastActivity=this.deadline?this.deadline-DISENGAGE_MS:undefined
        Object.assign(this.arcane,s.arcane)
    }

    contact(other: Creature) {
        const u = this.unit
        if (!u.active || u.health <= 0 || u.scene?.state !== "fighting" || u.master || u.isClone || other === u) return
        const enemies = u.scene.enemyTeam
        if (!enemies || !other.team || (other.team !== enemies && other.team !== enemies.minions)) return
        this.advance()
        if (!this.fighting) this.generation++
        this.lastActivity = this.previous
        this.deadline = this.lastActivity + DISENGAGE_MS
    }

    advance() {
        const now = combatNow(this.unit.scene)
        const dt = Math.min(now, this.deadline) - this.previous
        this.previous = now
        if (!this.fighting) return
        const expiring = now >= this.deadline
        if (dt > 0 && this.unit.active && this.unit.health > 0) this.unit.emit("adventure-combat-time", dt, expiring)
        if (expiring) {
            this.deadline = 0
            this.arcane.bonus = this.arcane.hits = this.arcane.elapsed = 0
            this.expire()
        }
    }

    clearArcane() {
        Object.assign(this.arcane, { hits: 0, elapsed: 0, period: 0, bonus: 0 })
    }
}

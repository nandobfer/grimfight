import type { Creature } from "../../creature/Creature"
import { combatNow } from "../CombatClock"

export const DISENGAGE_MS = 5000

/** One authority-owned clock per party member. The deadline is exclusive. */
export class AdventureCombatState {
    generation = 0
    blood = 0
    used = false
    sniperSpent = false
    revival = 0
    reborn = false
    readonly recasts: { due: number; multiplier: number; prepared?: () => () => void }[] = []

    resolveRecasts(now: number) {
        while (this.recasts.length && this.recasts[0].due <= now) {
            const { multiplier, prepared } = this.recasts.shift()!
            const u = this.unit
            if (u.name==="remulo" || !u.active || u.frozen || u.health <= 0 || u.scene?.state !== "fighting") continue
            const release = prepared?.()
            try {
                if (u.castAbility(multiplier) !== false) u.emit("sorcerer-recast")
            } finally {
                release?.()
            }
        }
    }
    lastActivity?: number
    private lastHostileGroup?:string
    get contactGroup(){return this.fighting?this.lastHostileGroup:undefined}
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
    snapshot(now: number) {
        const recasts = this.recasts.map(({ due, multiplier }) => ({ remaining: Math.max(0, due - now), multiplier }))
        return {
            generation: this.generation,
            ...(this.unit.name==="remulo" && this.contactGroup ? {contactGroup:this.contactGroup} : {}),
            remaining: Math.max(0, this.deadline - now),
            arcane: { ...this.arcane },
            blood: this.blood,
            used: this.used,
            sniperSpent:this.sniperSpent,
            reborn: this.reborn,
            revival: this.revival ? Math.max(1, this.revival - now) : 0,
            recasts,
        }
    }
    resume(s: ReturnType<AdventureCombatState["snapshot"]>, now: number) {
        this.previous = now
        this.recasts.length = 0
        for (const r of s.recasts ?? []) this.recasts.push({ due: now + r.remaining, multiplier: r.multiplier })
        this.blood = s.blood ?? 0
        this.used = !!s.used
        this.sniperSpent=!!s.sniperSpent
        this.reborn = !!s.reborn
        this.revival = s.revival ? now + s.revival : 0
        this.generation = s.generation
        this.deadline = s.remaining ? now + s.remaining : 0
        this.lastHostileGroup = this.deadline ? s.contactGroup : undefined
        this.lastActivity = this.deadline ? this.deadline - DISENGAGE_MS : undefined
        Object.assign(this.arcane, s.arcane)
    }

    contact(other: Creature) {
        const u = this.unit
        if (!u.active || u.health <= 0 || u.scene?.state !== "fighting" || (u.master && u.master.name!=="silvano"&&!u.royalShadow) || u.isClone || other === u) return
        const enemies = u.scene.enemyTeam
        if (!enemies || !other.team || (other.team !== enemies && other.team !== enemies.minions)) return
        if(u.master?.name==="silvano")u.master.adventureCombat?.contact(other)
        this.engage()
        const group=other.master?.control?.encounterGroup??other.control?.encounterGroup
        if(group)this.lastHostileGroup=group
    }

    /** A committed action can precede the first damage event. */
    engage() {
        if (!this.unit.active || this.unit.health <= 0 || this.unit.scene?.state !== "fighting") return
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
            this.lastHostileGroup=undefined
            this.arcane.bonus = this.arcane.hits = this.arcane.elapsed = 0
            if(this.unit.name==="maximus" || this.unit.name==="kirido" || this.unit.name==="remulo" || this.unit.name==="filomena")this.unit.emit("disengaged")
            this.expire()
        }
    }

    clearArcane() {
        Object.assign(this.arcane, { hits: 0, elapsed: 0, period: 0, bonus: 0 })
    }
}

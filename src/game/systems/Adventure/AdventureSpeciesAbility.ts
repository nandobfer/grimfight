import type { Creature } from "../../creature/Creature"
import { facingFromAngle } from "../../creature/components/CreatureFacing"
import { bodyExtentsOf } from "../Movement/ArenaBounds"
import type { Point } from "./AdventureTypes"
import type { DungeonNavigation } from "./Dungeon/DungeonNavigation"
import type { Strike } from "./Expedition/AdventureStrike"
import { applyStrikeImpact } from "../MonsterAttacks/StrikeResolver"
import type { BindKind } from "../MonsterAttacks/MonsterAttackPatterns"

const species = ["forest_wolf", "forest_spider", "ice_elemental", "skeleton_cryomancer"] as const
export type { BindKind }
/** The control a dungeon species applies with its own ability. */
export const speciesBind = (name: string): BindKind => (name === "forest_spider" ? "web" : name === "ancient_ent" ? "root" : "freeze")
export type Binder = (user: Creature, target: Creature, kind: BindKind) => void

/**
 * Telegraphed Adventure versions of the dungeon species' abilities (Bote, Teia, Ruptura,
 * Nevasca). Shared by common encounters and by a floor boss of the same species: the
 * warning, the dodge window, the damage and the control come from the same rule.
 */
export class AdventureSpeciesAbility {
    static supports(name: string) {
        return (species as readonly string[]).includes(name)
    }
    /** The Nevasca replaces the Cryomancer's native cast inside the dungeon. */
    static replacesCast(name: string) {
        return name === "skeleton_cryomancer"
    }
    /**
     * Native casts a floor boss keeps: none of them hurts a hero directly (split and heal,
     * summons, shield). Every boss damage comes from an announced strike, so casts that
     * strike at once (Slam, poison bite, piercing shot, dash, drain, fireballs) stay off.
     */
    static bossCast(name: string) {
        return name === "slime" || name === "skeleton_necromancer" || name === "armored_skeleton"
    }
    warning?: Strike
    private readyAt = 0
    private announcedAt = 0
    constructor(
        private readonly actor: Creature,
        private readonly nav: DungeonNavigation,
        private readonly clearLine: (from: Point, to: Point) => boolean,
        private readonly bind?: Binder,
    ) {
        const interrupt = () => {
            this.warning = undefined
        }
        actor.on("frozen", interrupt).on("died", interrupt)
        actor.once("destroy", () => actor.off("frozen", interrupt).off("died", interrupt))
    }
    cancel() {
        this.warning = undefined
    }
    /** Returns true while the ability owns the actor this frame. */
    step(now: number, seen: boolean, d: number, hero: Creature, targets: readonly Creature[], blocked: boolean) {
        const u = this.actor,
            nav = this.nav
        const wolf = u.name === "forest_wolf",
            web = u.name === "forest_spider",
            ice = u.name === "ice_elemental"
        if (!AdventureSpeciesAbility.supports(u.name)) return false
        if (this.warning) {
            const s = this.warning
            u.stopMoving()
            s.remaining = s.duration - (now - this.announcedAt)
            if (s.remaining > 0) return true
            this.warning = undefined
            this.readyAt = now + 3900
            const p = s.points[0]
            if (wolf && !nav.clear(u, p, bodyExtentsOf(u))) return true
            if (wolf) u.teleportTo(p.x, p.y)
            u.idle()
            applyStrikeImpact(u, s, targets, {
                type: ice || u.name === "skeleton_cryomancer" ? "cold" : "normal",
                accepts: (t) => t.active && t.health > 0 && !t.isInvulnerable && this.clearLine(u, t),
                roll: () => ({ value: u.attackDamage * 1.3, crit: false }),
                afterHit: wolf ? undefined : (t) => this.bind?.(u, t, speciesBind(u.name)),
            })
            return true
        }
        if (!seen || now < this.readyAt || u.attacking || u.moveLocked || d > (wolf ? 142 : ice ? 99 : 195) || blocked) return false
        const origin = { x: u.x, y: u.y },
            angle = Math.atan2(hero.y - u.y, hero.x - u.x),
            duration = wolf ? 650 : 1100
        const p = ice ? origin : { x: hero.x, y: hero.y }
        if (wolf && !nav.clear(u, p, bodyExtentsOf(u))) return false
        this.warning = {
            kind: 0,
            name: wolf ? "Bote" : ice ? "Ruptura" : web ? "Teia" : "Nevasca",
            shape: wolf ? "strip" : "circles",
            origin,
            points: [p],
            angle,
            length: d,
            radius: wolf ? 27 : ice ? 86 : 52,
            duration,
            remaining: duration,
        }
        this.announcedAt = now
        u.stopMoving()
        u.facing = facingFromAngle(angle)
        this.animate(duration)
        return true
    }
    private animate(duration: number) {
        const u = this.actor
        const key = u.animator.keyFor(u.name === "forest_wolf" ? "attacking1" : "casting")
        if (u.getAnimation(key)) u.play({ key, duration, repeat: 0 })
    }
    /** A resumed warning plays its clip again over the time left, ending on the impact like the original. */
    replay() {
        const w = this.warning
        if (!w || !this.actor.active) return
        this.actor.stopMoving()
        this.actor.facing = facingFromAngle(w.angle)
        this.animate(w.remaining)
    }
    snapshot(now: number) {
        return { warning: structuredClone(this.warning), cooldown: Math.max(0, this.readyAt - now) }
    }
    resume(s: { warning?: Strike; cooldown?: number }, now: number) {
        this.readyAt = now + (s.cooldown ?? 0)
        this.warning = structuredClone(s.warning)
        if (this.warning) this.announcedAt = now + this.warning.remaining - this.warning.duration
    }
}

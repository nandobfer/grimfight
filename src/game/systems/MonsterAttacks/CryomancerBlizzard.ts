import type { Creature } from "../../creature/Creature"
import { bind } from "../../objects/StatusEffect/WoodlandBind"
import { blizzardDamage, cryomancerBlizzard, type BlizzardProfile } from "./CryomancerBlizzardBalance"
import type { Strike } from "./StrikeGeometry"
import { applyStrikeImpact, isSelectableTarget, isStrikeVictim, nearestTargets } from "./StrikeResolver"
import { TowerMonsterAbility, type TowerCast } from "./TowerMonsterAbility"

/**
 * Nevasca, the Skeleton Cryomancer's only ability, in the Tower and in the Adventure: a circle
 * announced on the point where the target stood when the mana cast started, cold damage that
 * grows with the ability power and a freeze on whoever is inside at the impact. The mode only
 * decides when the cast is allowed (the Adventure adds sight, reach and group rules through its
 * controller) and who draws the warning; preparation, announcement, impact and cancellation are
 * the same `TowerMonsterAbility` execution in both.
 */
export class CryomancerBlizzard {
    readonly runner: TowerMonsterAbility
    private planned?: TowerCast

    constructor(
        private readonly owner: Creature,
        private readonly profile: BlizzardProfile,
    ) {
        // A controller that exposes `warning` (the Adventure enemy AI) has its warning drawn by the
        // mode, never twice; the Tower and the Adventure summons draw their own.
        this.runner = new TowerMonsterAbility(owner, undefined, { externalWarning: () => !!owner.control && "warning" in owner.control })
    }

    /** Whether a warning is pending. */
    get active() {
        return this.runner.active
    }

    /** The pending warning, with its remaining time. */
    get warning(): Strike | undefined {
        return this.runner.warning
    }

    /** Checked before any mana is spent: a refused cast keeps the full bar and announces nothing. */
    canStart(): boolean {
        const owner = this.owner
        this.planned = undefined
        if (!owner.active || owner.health <= 0 || owner.frozen || owner.scene.state !== "fighting") return false
        // A running basic attack reaches its impact first; a second warning never overlaps the first.
        if (this.runner.active || owner.attacking) return false
        const target = this.targetOf()
        if (!target) return false
        this.planned = this.castAt(this.announce(target))
        return true
    }

    /** Starts the planned cast (mana already spent). */
    cast(): boolean {
        const owner = this.owner
        const cast = this.planned
        this.planned = undefined
        if (!cast || !owner.active || owner.health <= 0 || owner.frozen) return false
        this.runner.start(cast)
        return true
    }

    /** Resumes a saved warning: same circle and direction, only the time left; no mana is spent. */
    resume(warning: Strike) {
        const owner = this.owner
        if (!owner.active || owner.health <= 0 || owner.frozen || !(warning.remaining > 0)) return
        this.runner.start(this.castAt({ ...warning, remaining: warning.duration }), warning.remaining, true)
    }

    tick(delta: number) {
        this.runner.tick(delta)
    }

    cancel() {
        this.planned = undefined
        this.runner.cancel()
    }

    destroy() {
        this.planned = undefined
        this.runner.destroy()
    }

    /** Damage before mitigation of one victim, from the effective ability power only. */
    damage(): number {
        return blizzardDamage(this.owner.abilityPower, this.profile)
    }

    /** The current target when it can still be chosen; in the Tower the nearest enemy otherwise. */
    private targetOf(): Creature | undefined {
        const owner = this.owner
        const current = owner.target
        if (current && isSelectableTarget(current)) return current
        if (owner.control) return undefined
        return nearestTargets(owner, owner.getEnemyTeam().getChildren(true, true) as Creature[])[0]
    }

    private announce(target: Creature): Strike {
        const owner = this.owner
        const center = { x: target.x, y: target.y }
        const { radius, warning } = cryomancerBlizzard
        return {
            kind: 0,
            name: owner.abilityName,
            shape: "circles",
            origin: { x: owner.x, y: owner.y },
            points: [center],
            angle: Math.atan2(center.y - owner.y, center.x - owner.x),
            length: Math.hypot(center.x - owner.x, center.y - owner.y),
            radius,
            duration: warning,
            remaining: warning,
        }
    }

    private castAt(strike: Strike): TowerCast {
        return { strike, animation: "casting", impact: (s) => this.resolve(s) }
    }

    /**
     * Every enemy of the current team (summons and clones included) inside the announced circle at
     * its real position, once each; invulnerable units are spared, untargetable ones are not. In the
     * Adventure a closed wall between the Cryomancer and the victim protects it.
     */
    private resolve(strike: Strike) {
        const owner = this.owner
        const damage = this.damage()
        applyStrikeImpact(owner, strike, owner.getEnemyTeam().getChildren(true, true) as Creature[], {
            type: "cold",
            requireCaster: true,
            accepts: (t) => isStrikeVictim(t) && (!owner.control || owner.control.clearLine(owner, t)),
            roll: () => ({ value: damage, crit: false }),
            afterHit: (t) => t.active && t.health > 0 && bind(owner, t),
        })
    }
}

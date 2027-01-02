import {abilityCasters} from "./AbilityCaster"
import { afterParry } from "./BasicAttackDefense"
import Phaser from "phaser"
import { confirmRecovery } from "../../systems/Audio/ArtifactAudio"
import { attackFrame, confirm, confirmHealing } from "../../systems/Audio/CombatAudio"
import { damageMeterType } from '../../tools/RecountLedger'
import { DamageType, showDamageText } from "../../ui/DamageNumbers"
import { DamageLinks } from "./DamageLinks"
import { RNG } from "../../tools/RNG"
import { calculateRageFromDamageTaken } from "../CreatureResources"
import { minionSourceName } from "../CharacterDisplayName"
import type { Creature, DamageEvents } from "../Creature"
import { type DamageOrigin, grantedShield, healedHealth, resolveIncomingDamage } from "./CreatureDamage"

export interface HealingPlot {
    healer: Creature
    source: string
}

/**
 * Combat of a creature: starting a basic attack, its single impact, critical and damage
 * rolls, one-shot bonuses armed for the next hit, damage taken (armor, block, shield,
 * lifesteal, death and events), healing and shields.
 *
 * Every overridable step goes through the creature (`landAttack`, `onHit`, `die`, `heal`,
 * `takeDamage`, `calculateDamage`, `getAttackingAnimation`...), so subclass overrides keep
 * deciding what happens.
 */
export class CreatureCombat {
    constructor(private readonly owner: Creature) {}

    /** Between battles no leftover callback may damage, heal or shield a creature. */
    isOutOfBattle() {
        return this.owner.scene?.state === "idle"
    }

    /** Starts the attack animation; its impact frame lands the attack exactly once. */
    startAttack() {
        const owner = this.owner
        if (owner.royalShadow?.absorbed || owner.attacking || owner.casting || !owner.target?.active || owner.attackLocked || owner.frozen) {
            return
        }

        if (!owner.control) owner.updateFacingDirection()
        owner.attacking = true
        if(owner.control)owner.scene.events?.emit('adventure-attack',owner)
        const attackingAnimation = owner.getAttackingAnimation()
        const animationKey = `${owner.getAnimationTextureName()}-${attackingAnimation}-${owner.facing}`

        owner.onAnimationFrame(
            animationKey,
            owner.getAttackAnimationImpactFrame(attackingAnimation),
            attackFrame(owner,owner.target,attackingAnimation,owner.control?.beginAttack(owner.target) ??
                (() => {
                    if (!owner.frozen) owner.landAttack()
                })),
            () => (owner.attacking = false)
        )
    }

    tryCrit(bonus = 0) {
        return RNG.chance() <= this.owner.critChance + bonus
    }

    rollDamage(rawValue: number, forceCrit = false, victim?: Creature) {
        const owner = this.owner
        const crit = forceCrit || (victim ? owner.tryCrit(0, victim) : owner.tryCrit())
        let multiplier = 0

        if (crit) {
            multiplier += owner.critDamageMultiplier
        }

        const value = rawValue * Phaser.Math.FloatBetween(owner.minDamageMultiplier, owner.maxDamageMultiplier)
        return { value: value * Math.max(1, multiplier), crit }
    }

    /** Resolves a landed attack on `target` (default: the current target). */
    landAttack(damagetype: DamageType, target?: Creature, attackDamage?: number, onContact?: () => void) {
        const owner = this.owner
        const victim = target ?? owner.target
        if (!victim) return 0
        const defense = this.canLandAttack(victim) ? victim.defendBasicHit?.(owner) : undefined
        if (defense?.kind === "dodge") return 0
        onContact?.()
        const bonusDamage = this.consumeAttackBonuses(victim)
        if (!this.canLandAttack(victim)) return bonusDamage

        const { value: damage, crit: isCrit } = owner.calculateDamage(attackDamage || owner.attackDamage)

        const dealt = afterParry(damage, defense)
        victim.takeDamage(dealt, owner, damagetype, isCrit, true, "Attack", "basic-attack")
        owner.onHit(victim)
        owner.onBasicAttackLanded?.(victim)
        return dealt + bonusDamage
    }

    canLandAttack(victim: Creature) {
        return this.owner.scene?.state === "fighting" && victim.active && victim.health > 0 && !victim.isInvulnerable
    }

    /** Take only the charges present at contact. A synchronous cast arms the next attack. */
    consumeAttackBonuses(victim: Creature, armedByLaunch?: Creature["pendingAttackBonuses"]) {
        const pending = this.owner.pendingAttackBonuses
        if (!pending?.size || !this.canLandAttack(victim)) return 0

        const bonuses = []
        for (const [key, bonus] of pending) {
            if (armedByLaunch?.get(key) === bonus) continue
            bonuses.push(bonus)
            pending.delete(key)
        }

        let total = 0
        for (const bonus of bonuses) {
            if (!this.canLandAttack(victim)) break
            total += bonus(victim)
        }
        // A lethal bonus skips the main hit and onHit, but still anchors impact effects.
        // Delayed flask contacts already emitted their impact at launch.
        if (!armedByLaunch && victim.health <= 0 && this.owner.scene?.state === "fighting") {
            this.owner.emit("attack-impact", victim)
        }
        return total
    }

    /** Resolve the landed hit even when its owner can no longer react. */
    onHit(target: Creature | undefined) {
        const owner = this.owner
        target?.gainMana(target.manaOnHit)
        owner.gainMana(owner.manaPerAttack)
        owner.emit(owner.frozen ? "attack-impact" : "afterAttack", target)
    }

    takeDamage(damage: number, attacker: Creature, incomingType: DamageType, crit = false, emit: DamageEvents = true, source = "Attack", origin?: DamageOrigin) {
        if(this.owner.royalShadow?.absorbed||attacker.royalShadow?.absorbed)return 0
        if (this.isOutOfBattle()) return 0
        attacker=abilityCasters.get(attacker)??attacker

        const owner = this.owner
        const scene = owner.scene
        const hit = {
            healthBefore: owner.health,
            damage,
            type: incomingType,
            armor: owner.armor,
            armorPenetration: attacker.armorPenetration,
            shield: owner.shield,
        }
        const resolved = resolveIncomingDamage(hit)
        if (resolved.finalDamage > 0) attacker.control?.bossDamage?.plotDamage(attacker,
            Math.min(resolved.finalDamage, hit.healthBefore + resolved.absorbed), damageMeterType(resolved.type), source)
        const { finalDamage, type } = resolved
        if (finalDamage > 0 && owner.active && owner.health > 0) {
            owner.adventureCombat?.contact(attacker)
            attacker.adventureCombat?.contact(owner)
        }

        try {
            showDamageText(scene, owner.x, owner.y, Math.round(finalDamage), { crit, type, ...(owner.control && {source:owner}) })
            if (finalDamage > 0 && (attacker.team === scene.playerTeam || attacker.team === scene.playerTeam.minions)) {
                const sourceName = attacker.team === scene.playerTeam.minions || attacker.master?.name==="silvano" ? minionSourceName(attacker.name, source) : source
                scene.playerTeam.damageChart.plotDamage(attacker.master || attacker, finalDamage, type, sourceName)
            }
        } catch (error) {}

        if (origin==="basic-attack" && hit.healthBefore>0 && owner.active && !owner.isInvulnerable) {
            attacker.onBasicContact?.(owner)
            owner.onBasicContact?.(attacker)
        }
        if (resolved.absorbed > 0) {
            owner.shield = resolved.shieldLeft
            const personal = owner.consumePriorityShield(resolved.absorbed)
            owner.emit("shield-absorbed", resolved.absorbed, resolved.absorbed - personal)
            if (resolved.shieldBroken) owner.emit("shield-broken")
        }

        owner.health -= resolved.healthDamage
        if(finalDamage>0 && hit.healthBefore>0 && owner.active)
            DamageLinks.resolve(owner,attacker,finalDamage)
        owner.hud?.showHealth()
        owner.hud?.showShield()

        const hitFxType = origin === "basic-attack" && type === "normal" ? attacker.basicAttackHitFx ?? type : type
        const impact = scene.onHitFx(hitFxType, owner.x, owner.y, owner)
        if (origin === "lunar-quiver" && impact && "fromQuiver" in impact) impact.fromQuiver = true
        const contact = damage>0 && hit.healthBefore>0 && owner.active && !owner.isInvulnerable
        const sounded = scene.audioDirector && contact &&
            confirm(attacker,owner,resolved,crit,origin==="basic-attack",source,hitFxType)
        // Adventure observes lethal hits here too, before the early return on death.
        if(owner.control)scene.events?.emit('adventure-impact',owner,hitFxType,finalDamage,
            contact && !sounded && finalDamage>0 ? attacker : undefined)

        if (attacker?.lifesteal > 0 && finalDamage > 0) {
            attacker.heal(finalDamage * (attacker.lifesteal / 100), { healer: attacker, source: "Lifesteal" })
        }

        if (owner.health <= 0) {
            if(owner.active)(attacker.army??attacker.royalShadow?.owner.army)?.extract(owner)
            owner.die()
            attacker.emit("kill", owner)
            return finalDamage
        }

        if (emit) {
            if (emit === true) attacker.emit("dealt-damage", owner, finalDamage, type, source, hit)
            owner.emit("damage-taken", finalDamage, attacker)
            if (origin === "basic-attack") owner.emit("basic-attack-taken", finalDamage, attacker)

            if (emit === true && crit) {
                attacker.emit("dealt-damage-crit", owner, finalDamage)
            }
        }

        if (finalDamage > 0 && owner.resourceType === "rage") {
            owner.gainRage(calculateRageFromDamageTaken(finalDamage, owner.maxHealth, owner.maxRage))
        }

        return finalDamage
    }

    heal(value: number, plot?: HealingPlot) {
        const healer=plot&&abilityCasters.get(plot.healer)
        if(plot&&healer)plot={...plot,healer}
        const owner = this.owner
        if (!owner.active || this.isOutOfBattle()) return

        const beforeHealingHealth = owner.health
        owner.health = healedHealth(owner.health, owner.maxHealth, value)
        owner.hud?.showHealth()
        const healedValue = owner.health - beforeHealingHealth
        if (healedValue > 0) confirmHealing(owner, plot)

        if (plot) {
            this.plotHealing(plot, healedValue, "healed")
            owner.emit("healed", healedValue, plot.healer)
        } else if (healedValue > 0) {
            // Potions restore health without crediting a healer or triggering on-heal bonuses.
            owner.emit("uncredited-heal", healedValue)
        }
    }

    gainShield(value: number, plot?: HealingPlot) {
        const healer=plot&&abilityCasters.get(plot.healer)
        if(plot&&healer)plot={...plot,healer}
        if (this.isOutOfBattle()) return

        const owner = this.owner
        const before = owner.shield
        value = owner.shieldGrant(value)
        owner.shield = grantedShield(owner.shield, value, owner.shieldLimit)
        if (plot && owner.shield > before) confirmRecovery(owner,plot)
        owner.hud?.showShield()

        if (plot) this.plotHealing(plot, value, "shielded")

        owner.emit("gain-shield", value, plot?.healer)
    }

    /**
     * Removes shield directly (not through damage). Emits `shield-broken` when the shield is
     * fully depleted, matching the normal shield consumption flow.
     */
    loseShield(value: number) {
        const owner = this.owner
        if (!owner.active || value <= 0 || owner.shield <= 0) return

        owner.shield = Math.max(0, owner.shield - value)
        owner.hud?.showShield()

        if (owner.shield === 0) {
            owner.emit("shield-broken")
        }
    }

    /** Healing and shields granted by the player's side are counted in the damage chart. */
    private plotHealing(plot: HealingPlot, value: number, kind: "healed" | "shielded") {
        const scene = this.owner.scene
        if (plot.healer.team === scene.playerTeam || plot.healer.team === scene.playerTeam.minions) {
            scene.playerTeam.damageChart.plotHealing(plot.healer, value, kind, plot.source)
        }
    }
}

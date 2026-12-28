import { during } from "../../systems/Audio/CombatAudio"
import { Creature } from "../../creature/Creature"
import { MelisandreFireAura } from "../../fx/MelisandreFireAura"
import { StatusEffect } from "./StatusEffect"

export class FireEmpowerment extends StatusEffect {
    readonly attackSpeedPercent: number
    readonly damageApRatio: number
    private attackSpeedBonus = 0
    private aura?: MelisandreFireAura

    private readonly onAfterAttack = (victim?: Creature) => {
        if (!victim?.active || !this.user.active) return

        const { value, crit } = this.user.calculateDamage(this.user.abilityPower * this.damageApRatio)
        during(this.target, {victim, specific:"empowerHit"}, () =>
            victim.takeDamage(value, this.target, "fire", crit, false, this.user.abilityName))
    }

    constructor(target: Creature, user: Creature, duration: number, attackSpeedPercent: number, damageApRatio: number) {
        super({ target, user, duration })
        this.attackSpeedPercent = attackSpeedPercent
        this.damageApRatio = damageApRatio
    }

    static apply(target: Creature, user: Creature, duration: number, attackSpeedPercent: number, damageApRatio: number): void {
        const activeEmpowerment = [...target.statusEffects].find(
            (effect): effect is FireEmpowerment => effect instanceof FireEmpowerment && effect.user === user
        )

        if (activeEmpowerment) {
            activeEmpowerment.resetDuration()
            return
        }

        new FireEmpowerment(target, user, duration, attackSpeedPercent, damageApRatio).start()
    }

    override onApply(): void {
        super.onApply()
        this.rebuildBonus()
        this.target.on("afterAttack", this.onAfterAttack)
        this.aura = new MelisandreFireAura(this.target)
        this.aura.update(this.totalTimePassed)
    }
    rebuildBonus(){
        this.attackSpeedBonus = this.target.attackSpeed * this.attackSpeedPercent
        this.target.attackSpeed += this.attackSpeedBonus
    }

    override update(delta: number): void {
        super.update(delta)
        this.aura?.update(this.totalTimePassed)
    }

    override onExpire(): void {
        super.onExpire()

        this.target.attackSpeed -= this.attackSpeedBonus
        this.attackSpeedBonus = 0
        this.target.off("afterAttack", this.onAfterAttack)
        this.aura?.destroy()
        this.aura = undefined
    }
}

import { StatusEffect } from "./StatusEffect"

/** Equipment rebuilds speed first, then replays active effects in insertion order. */
export abstract class WeaponEnchantment extends StatusEffect {
    private bonus = 0
    abstract readonly attackSpeedPercent: number

    rebuildBonus(rebuilding = true) {
        let speed = this.target.attackSpeed
        for (const effect of this.target.statusEffects) {
            if (effect === this && rebuilding) break
            if (effect instanceof WeaponEnchantment && effect.constructor !== this.constructor) speed -= effect.bonus
        }
        this.bonus = speed * this.attackSpeedPercent
        this.target.attackSpeed += this.bonus
    }

    protected removeBonus() {
        this.target.attackSpeed -= this.bonus
        this.bonus = 0
    }
}

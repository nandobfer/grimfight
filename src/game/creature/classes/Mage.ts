import { Explosion } from "../../fx/Explosion"
import { Fireball } from "../../objects/Projectile/Fireball"
import { Game } from "../../scenes/Game"
import { AlternatingAttackCharacter } from "../character/AlternatingAttackCharacter"
import type { CreatureProfileOverrides } from "../CreatureProfile"
import type { CharacterSheet } from "../character/CharacterSheet"

/** Attack contract of the spellcasters (`AlternatingAttackCharacter`). */
export class Mage extends AlternatingAttackCharacter {
    static override readonly profile: CreatureProfileOverrides = {
        baseAttackSpeed: 0.5,
        baseAttackRange: 3,
        baseManaPerSecond: 10,
        baseMaxMana: 120,
        baseMaxHealth: 220,
        abilityName: "Explosion",
    }

    constructor(scene: Game, id: string) {
        super(scene, "megumin", id)
    }

    static override describeAbility(sheet: CharacterSheet): string {
        return `Explodes the current target, dealing [info.main:${Math.round(sheet.abilityPower * 3)} (300% AP)] damage, plus [info.main:${Math.round(
            sheet.abilityPower
        )} (100% AP)] to adjacent enemies.`
    }

    override landAttack() {
        if (!this.target || !this?.active) return

        const fireball = new Fireball(this.scene, this.x, this.y, this)
        fireball.fire(this.target)
    }

    override castAbility(multiplier = 1): void {
        if (!this.target) return

        this.casting = true
        const { value: damage, crit } = this.calculateDamage(this.abilityPower * 3 * multiplier)

        try {
            const target = this.target
            const { x, y } = target
            this.scene.audioDirector?.emit("explosion",{x,y},this,false,target)
            target.takeDamage(damage, this, "fire", crit, true, this.abilityName)
            new Explosion(this, target, this.abilityPower, x, y)
        } catch (error) {
            console.log(error)
        }

        this.casting = false
    }

    override refreshStats(): void {
        super.refreshStats()
        this.mana = this.maxMana * 0.65
    }
}

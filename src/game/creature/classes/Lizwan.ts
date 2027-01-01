import { during } from "../../systems/Audio/CombatAudio"
import { signal } from "../../systems/Audio/PoisonAbilityAudio"
import { PoisonAttack } from "../../fx/PoisonAttack"
import { Dot } from "../../objects/StatusEffect/Dot"
import { Game } from "../../scenes/Game"
import { Character } from "../character/Character"
import type { CreatureProfileOverrides } from "../CreatureProfile"
import type { CharacterSheet } from "../character/CharacterSheet"

const LIZWAN_CATALYTIC_POISON_DAMAGE_RATIO = 0.3

export class Lizwan extends Character {
    static override readonly profile: CreatureProfileOverrides = {
        baseAttackSpeed: 1.5,
        baseSpeed: 130,
        baseAttackDamage: 15,
        baseCritChance: 20,
        baseMaxMana: 60,
        abilityName: "Deadly Poison",
    }

    private readonly catalyticPoisonSource = "Veneno Catalisador"

    constructor(scene: Game, id: string) {
        super(scene, "lizwan", id)
    }

    static override describeAbility(sheet: CharacterSheet): string {
        return `Attacks apply a stack of deadly poison. The poison deals [info.main:${Math.round(
            sheet.abilityPower * 0.05
        )} (5% AP)] damage per second. Lasts 10 seconds and [primary.main:stacks indefinitely]. On cast, catalyzes poison on the target, dealing [info.main:${Math.round(
            LIZWAN_CATALYTIC_POISON_DAMAGE_RATIO * 100
        )}%] of the remaining poison damage.`
    }

    override landAttack(): void {
        const target = this.target
        if (!target || !this.combat.canLandAttack(target)) return
        let contacted = false
        this.onAttackLand("normal", target, undefined, () => { contacted = true })
        if (!contacted || !target.active || target.health <= 0) return
        new PoisonAttack(this.scene, target.x, target.y)

        const poison = new Dot({
            damageType: "poison",
            duration: 10000,
            target,
            tickDamage: this.abilityPower * 0.05,
            tickRate: 1000,
            user: this,
            abilityName: this.abilityName,
        })
        poison.start()
        if(target.statusEffects.has(poison)) signal(this,"venom",target,target)
    }

    override castAbility(multiplier = 1): boolean | void {
        if (!this.target?.active) return false

        const remainingPoisonDamage = [...this.target.statusEffects]
            .filter((effect): effect is Dot => effect instanceof Dot && effect.damageType === "poison")
            .reduce((total, poison) => total + poison.getRemainingRawDamage(), 0)

        if (remainingPoisonDamage <= 0) return false

        const damage = remainingPoisonDamage * LIZWAN_CATALYTIC_POISON_DAMAGE_RATIO * multiplier
        during(this,{victim:this.target,specific:"catalysis",occurrence:{}},()=>{
            if(this.target) this.target.takeDamage(damage, this, "poison", false, true, this.catalyticPoisonSource)
        })
    }
}

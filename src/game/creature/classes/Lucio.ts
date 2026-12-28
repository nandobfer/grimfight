import { signal } from "../../systems/Audio/PoisonAbilityAudio"
import { PoisonBubble } from "../../objects/Projectile/PoisonBubble"
import { Game } from "../../scenes/Game"
import { attackVariantAt } from "../AttackVariant"
import { Character } from "../character/Character"
import { calculateLucioPoisonBubbleTotalApRatio, calculateLucioPoisonBubbleTotalRawDamage } from "./LucioPoisonBubble"
import type { CreatureProfileOverrides } from "../CreatureProfile"
import type { CharacterSheet } from "../character/CharacterSheet"

export const poisonNovaBubbleCount = 12

export class Lucio extends Character {
    static override readonly profile: CreatureProfileOverrides = {
        baseAttackSpeed: 0.3,
        baseAttackRange: 4,
        baseAttackDamage: 10,
        baseMaxHealth: 275,
        baseMaxMana: 100,
        baseManaPerSecond: 8,
        baseAbilityPower: 50,
        abilityName: "Poison Nova",
    }

    private readonly attackBubbleSource = "Poison Bubble"
    /** Attacks Lucio played (`getAttackingAnimation`); visual only, never reset by stats. */
    private attacksPlayed = 0

    constructor(scene: Game, id: string) {
        super(scene, "lucio", id)
    }

    /** Alternate per unit without advancing the gameplay RNG. */
    override getAttackingAnimation(): string {
        return attackVariantAt(this.attacksPlayed++)
    }

    static override describeAbility(sheet: CharacterSheet): string {
        const poisonDamage = Math.round(calculateLucioPoisonBubbleTotalRawDamage(sheet.abilityPower))
        const poisonApRatio = Math.round(calculateLucioPoisonBubbleTotalApRatio() * 100)

        return `Attacks launch a slow poison bubble. The poison deals [info.main:${poisonDamage} (${poisonApRatio}% AP)] damage over 5 seconds. On cast, [primary.main:${sheet.abilityName}] launches [info.main:${poisonNovaBubbleCount}] poison bubbles in every direction around him.`
    }

    override landAttack(): void {
        const target = this.target
        if (!target?.active || !this.active) return

        new PoisonBubble(this.scene, this.x, this.y - 16, this, this.attackBubbleSource, { triggerOnHit: true }).fire(target, this.x, this.y - 16)
    }

    override castAbility(multiplier = 1): boolean | void {
        if (!this.active) return false

        this.casting = true
        this.playCastingAnimation()

        const nova={}
        signal(this,"novaCast",this,undefined,nova)
        for (let index = 0; index < poisonNovaBubbleCount; index++) {
            const angle = (Math.PI * 2 * index) / poisonNovaBubbleCount
            new PoisonBubble(this.scene, this.x, this.y - 16, this, this.abilityName, { multiplier,nova }).fireAtAngle(angle, this.x, this.y - 16)
        }

        this.casting = false
    }

    override refreshStats(): void {
        super.refreshStats()
        this.gainMana(this.maxMana * 0.3)
    }

    private playCastingAnimation(): void {
        const key = `${this.getAnimationTextureName()}-casting-${this.facing}`
        this.play({ key, frameRate: 14, repeat: 0 }, true)
    }
}

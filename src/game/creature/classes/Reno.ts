import { IceShard } from "../../objects/Projectile/IceShard"
import { Game } from "../../scenes/Game"
import { Character } from "../character/Character"
import type { CreatureProfileOverrides } from "../CreatureProfile"
import type { CharacterSheet } from "../character/CharacterSheet"
import { RENO_LEGACY_ATTACK } from "../visual/LegacyClassAttacks"

/** Converted AD is live state: a fresh unit (store offer) has converted nothing yet. */
type RenoSheet = CharacterSheet & { convertedAttackDamage?: number }

/** Bonus attack speed over the locked base, converted into attack damage. */
function renoAttackSpeedMultiplier(attackSpeed: number, baseAttackSpeed: number): number {
    return attackSpeed / baseAttackSpeed - 1
}

export class Reno extends Character {
    static override readonly profile: CreatureProfileOverrides = {
        baseAttackSpeed: 0.75,
        baseAttackDamage: 50,
        baseAttackRange: 5,
        baseManaPerSecond: 0,
        baseMaxHealth: 300,
        baseMaxMana: 0,
        abilityName: "Frozen Fingers",
    }

    manaLocked = true

    attacksCount = 0
    lastAttackSpeed = 0
    convertedAttackDamage = 0

    constructor(scene: Game, id: string) {
        super(scene, "reno", id)
    }

    static override describeAbility(sheet: RenoSheet): string {
        return `Passive: Every [primary.main:5th attack] deals [info.main:${Math.round(sheet.abilityPower)} (100% AP)] additional damage.

Passive: Your attack speed is locked at [warning.main:${
            sheet.baseAttackSpeed
        }/s], but converts all bonus speed into AD. Current bonus: [error.main:+${Math.round(
            sheet.convertedAttackDamage ?? 0
        )} AD] [warning.main:(${Math.round(renoAttackSpeedMultiplier(sheet.attackSpeed, sheet.baseAttackSpeed) * 100)}% bonus AS)]`
    }

    override abilitySheet(): RenoSheet {
        return { ...super.abilitySheet(), convertedAttackDamage: this.convertedAttackDamage }
    }

    /**
     * Set while the legacy LPC visual plays: its single punch comes from `RENO_LEGACY_ATTACK`. With the
     * rig atlas (GRI-61) Reno picks `attacking1` or `attacking2` like the other creatures, and the atlas
     * sets their impact frames. Declared without an initializer: it is set inside the base constructor
     * (`createAnimations`), before field initializers would run and reset it.
     */
    private declare usesLegacyAttack?: boolean

    override getAttackingAnimation(): string {
        return this.usesLegacyAttack === true ? RENO_LEGACY_ATTACK.action : super.getAttackingAnimation()
    }

    /** Legacy visual only: `JsonAtlasCreatureVisualDefinition` never calls it. */
    override extractAttackingAnimation() {
        const attack = RENO_LEGACY_ATTACK
        this.usesLegacyAttack = true
        this.attackAnimationImpactFrame = attack.impactFrame
        this.extractAnimationsFromSpritesheet(attack.action, attack.startingFrame, attack.usedFramesPerRow)
    }

    override landAttack() {
        if (!this.target || !this?.active) return

        this.attacksCount += 1

        const iceshard = new IceShard(this.scene, this.x, this.y, this, 500)
        iceshard.damageType = "normal"

        if (this.attacksCount === 4) {
            this.glowTemporarily(0x99ddff, 1, 1500)
        }

        if (this.attacksCount === 5) {
            this.attacksCount = 0
            this.makeBigShot(iceshard)
        }

        iceshard.fire(this.target)
    }

    // criar um tipo de lamina giratoria? glaive? pegar sprite?
    makeBigShot(projectile: IceShard) {
        projectile.setScale(projectile.scale * 5)
        projectile.setSize(projectile.width * 0.25, projectile.height * 0.25, true)
        projectile.destroyOnWallHit = true
        projectile.speed += 300
        // this.scene.tweens.add({ targets: projectile, duration: 30, angle: 360, repeat: -1, yoyo: false })

        projectile.onHit = (target) => {
            const { value: damage, crit: isCrit } = this.calculateDamage(this.attackDamage + this.abilityPower)

            target.takeDamage(damage, this, "cold", isCrit)
            this.onHit(target)
        }
    }

    scaleAdFromAs() {
        const multiplier = this.getAsMultiplier()
        const attackDamageBeforeConversion = this.attackDamage - this.convertedAttackDamage
        this.convertedAttackDamage = attackDamageBeforeConversion * multiplier
        this.attackDamage = attackDamageBeforeConversion + this.convertedAttackDamage
        this.lastAttackSpeed = this.attackSpeed
    }

    getAsMultiplier() {
        return renoAttackSpeedMultiplier(this.attackSpeed, this.baseAttackSpeed)
    }

    override getAttackingSpeed(): number {
        return this.baseAttackSpeed
    }

    override refreshStats(): void {
        super.refreshStats()
        this.convertedAttackDamage = 0
        this.scaleAdFromAs()
        this.manaLocked = true
        this.attacksCount = 0
    }

    override update(time: number, delta: number): void {
        super.update(time, delta)

        if (this.attackSpeed !== this.lastAttackSpeed) {
            this.scaleAdFromAs()
        }
    }
}

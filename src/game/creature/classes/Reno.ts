import { IceShard } from "../../objects/Projectile/IceShard"
import { Game } from "../../scenes/Game"
import { Character } from "../character/Character"
import type { CreatureProfileOverrides } from "../CreatureProfile"
import type { CharacterSheet } from "../character/CharacterSheet"
import { LEGACY_CLASS_ATTACK_ACTION, RENO_LEGACY_ATTACK } from "../visual/LegacyClassAttacks"
import { renoShotOffset, type RenoShot } from "../visual/RenoBowShot"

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
     * rig atlas (GRI-61) Reno shoots `attacking1` and `attacking2` with his bow, and the atlas sets their
     * impact frames. Declared without an initializer: it is set inside the base constructor
     * (`createAnimations`), before field initializers would run and reset it.
     */
    private declare usesLegacyAttack?: boolean
    /** Bow shot of the attack in progress (atlas only). */
    private shot?: RenoShot

    /**
     * Legacy: the single punch. Atlas: the two bow shots alternate, one per attack. Neither draws from
     * the gameplay RNG (`Phaser.Math.RND`), so switching the visual never shifts the run's draws.
     */
    override getAttackingAnimation(): string {
        if (this.usesLegacyAttack === true) return LEGACY_CLASS_ATTACK_ACTION
        this.shot = this.shot === "attacking1" ? "attacking2" : "attacking1"
        return this.shot
    }

    /** Legacy visual only: `JsonAtlasCreatureVisualDefinition` never calls it. */
    override extractAttackingAnimation() {
        const attack = RENO_LEGACY_ATTACK
        this.usesLegacyAttack = true
        this.attackAnimationImpactFrame = attack.impactFrame
        this.extractAnimationsFromSpritesheet(LEGACY_CLASS_ATTACK_ACTION, attack.startingFrame, attack.usedFramesPerRow)
    }

    /** Where the ice shard leaves: the bow's release point on the atlas, the sprite origin on the legacy sheet. */
    shotOrigin(): { x: number; y: number } {
        if (this.usesLegacyAttack === true || !this.shot) return { x: this.x, y: this.y }
        const offset = renoShotOffset(this.shot, this.facing, this.scaleX, this.scaleY)
        return { x: this.x + offset.x, y: this.y + offset.y }
    }

    override landAttack() {
        if (!this.target || !this?.active) return

        this.attacksCount += 1

        const origin = this.shotOrigin()
        const iceshard = new IceShard(this.scene, origin.x, origin.y, this, 500)
        iceshard.damageType = "normal"

        if (this.attacksCount === 4) {
            this.glowTemporarily(0x99ddff, 1, 1500)
        }

        if (this.attacksCount === 5) {
            this.attacksCount = 0
            this.makeBigShot(iceshard)
        }

        iceshard.fire(this.target, origin.x, origin.y)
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

            target.takeDamage(damage, this, "cold", isCrit, true, "Attack", "basic-attack")
            this.onHit(target)
        }
    }

    scaleAdFromAs() {
        const multiplier = this.getAsMultiplier()
        const attackDamageBeforeConversion = this.unamplifiedAttackDamage - this.convertedAttackDamage
        this.convertedAttackDamage = attackDamageBeforeConversion * multiplier
        this.unamplifiedAttackDamage = attackDamageBeforeConversion + this.convertedAttackDamage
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

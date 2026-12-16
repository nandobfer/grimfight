import { FrostStrike } from "../../fx/FrostStrike"
import { FollowingLight } from "../../fx/FollowingLight"
import type { GraphicsProfile } from "../../systems/Graphics/GraphicsQuality"
import { IceSpike } from "../../fx/IceSpike"
import { Game } from "../../scenes/Game"
import { RNG } from "../../tools/RNG"
import { Character } from "../character/Character"
import type { CreatureProfileOverrides } from "../CreatureProfile"
import type { CharacterSheet } from "../character/CharacterSheet"
import { ARTHAS_ATTACK_SHEET } from "../visual/LegacyAttackSheets"

export class Arthas extends Character {
    static override readonly profile: CreatureProfileOverrides = {
        baseAttackSpeed: 0.75,
        baseAttackDamage: 40,
        baseMaxMana: 80,
        baseMaxHealth: 475,
        baseLifesteal: 20,
        abilityName: "Frost Strike",
    }

    castsCount = 0

    private readonly signatureLight: FollowingLight

    constructor(scene: Game, id: string) {
        super(scene, "arthas", id)

        this.signatureLight = new FollowingLight(this, {
            color: 0x66ddff,
            intensity: 1,
            radius: 64,
            duration: 300,
        })
    }

    override applyGraphicsProfile(profile: GraphicsProfile): void {
        super.applyGraphicsProfile(profile)
        this.signatureLight.refresh()
    }

    static override describeAbility(sheet: CharacterSheet): string {
        return `Passive: Steals [primary.main:20%] of all damage dealt.

1st cast: Strikes the current target with a frost strike, dealing [error.main:${Math.round(
            sheet.attackDamage * 2 + sheet.abilityPower * 0.3
        )} (200% AD)] [info.main: (30% AP)] damage.
2nd cast: Strikes the area in front of you, dealing [error.main:${Math.round(
            sheet.attackDamage + sheet.abilityPower * 0.3
        )} (100% AD)] [info.main: (30% AP)] damage to hit enemies.
3rd cast: Summons pillars of ice under up to 3 enemies, dealing [error.main:${Math.round(
            sheet.attackDamage * 0.75 + sheet.abilityPower * 0.3
        )} (75% AD)] [info.main: (30% AP)] damage to each one.`
    }


    /**
     * Set while the legacy visual plays: its single attack comes from the large `arthas_attacking`
     * sheet. With the rig atlas (GRI-57) Arthas selects `attacking1` or `attacking2` like the
     * other creatures, and the atlas sets their impact frames. Declared without an initializer: it
     * is set inside the base constructor (`createAnimations`), before field initializers would run.
     */
    private declare usesLegacyAttackSheet?: boolean

    override getAttackingAnimation(): string {
        return this.usesLegacyAttackSheet === true ? ARTHAS_ATTACK_SHEET.action : super.getAttackingAnimation()
    }

    /** Legacy visual only: `JsonAtlasCreatureVisualDefinition` never calls it. */
    override extractAttackingAnimation() {
        const sheet = ARTHAS_ATTACK_SHEET
        this.usesLegacyAttackSheet = true
        this.attackAnimationImpactFrame = sheet.impactFrame
        const attacking = this.extractAnimationsFromSpritesheet(sheet.action, sheet.startingFrame, sheet.usedFramesPerRow, sheet.totalFramesPerRow, sheet.textureKey)

        const onUpdate = (animation: Phaser.Animations.Animation) => {
            if (attacking.find((anim) => anim.key === animation.key)) {
                this.setOrigin(sheet.origin.x, sheet.origin.y)
                this.body.setOffset(sheet.bodyOffset.x, sheet.bodyOffset.y)
            } else {
                this.setOrigin(0.5, 0.75)
                this.body.setOffset(0, 0)
            }
        }

        this.on("animationstart", onUpdate)
        this.once("destroy", () => this.off("animationstart", onUpdate))
    }

    override castAbility(): void {
        if (!this.target) {
            return
        }

        this.casting = true
        this.castsCount += 1

        try {
            switch (this.castsCount) {
                case 1:
                    const damage = (this.attackDamage * 2 + this.abilityPower * 0.3) / 2
                    new FrostStrike(this, this.target, damage, 0.5)
                    this.scene.scheduleRoundCall(500, () => {
                        if (this.target) new FrostStrike(this, this.target, damage, 0.5)
                    })
                    break
                case 2:
                    new FrostStrike(this, this.target, this.attackDamage + this.abilityPower * 0.3, 1.4)
                    break
                case 3:
                    const targets = 3
                    const enemies = this.target.team.getChildren(true, true)
                    for (let i = 1; i <= targets; i++) {
                        const iceSpikesDamage = this.calculateDamage(this.attackDamage * 0.75 + this.abilityPower * 0.3)
                        const target = RNG.pick(enemies)
                        new IceSpike(this.scene || target.scene, target)
                        target.takeDamage(iceSpikesDamage.value, this, "cold", iceSpikesDamage.crit, true, this.abilityName)
                    }

                    this.castsCount = 0
                    break
            }
        } catch (error) {}

        this.casting = false
    }

    override refreshStats(): void {
        super.refreshStats()
        this.castsCount = 0
    }

    override update(time: number, delta: number): void {
        super.update(time, delta)
    }
}

import { SoulParticles } from "../../fx/SoulParticles"
import { VitalDrainChannel } from "../../fx/VitalDrainChannel"
import { Deathbolt } from "../../objects/Projectile/Deathbolt"
import { Dot } from "../../objects/StatusEffect/Dot"
import { Game } from "../../scenes/Game"
import { attackVariantAt } from "../AttackVariant"
import { creatureAnimationKey } from "../visual/CreatureAnimationLibrary"
import { Skeleton } from "./Skeleton"
import type { CreatureProfileOverrides } from "../CreatureProfile"

export class SkeletonDrainer extends Skeleton {
    static override readonly profile: CreatureProfileOverrides = {
        baseMaxHealth: 350,
        baseAttackDamage: 25,
        baseAttackSpeed: 0.75,
        baseAttackRange: 3,
        abilityName: "Life Drain",
        baseMaxMana: 30,
    }

    constructor(scene: Game) {
        super(scene, "skeleton_drainer")
        this.preferredPosition = "back"
    }

    private attacksPlayed = 0
    private drains = 0

    override makeBoss(targetCR: number) {
        super.makeBoss(targetCR)
        if (this.visualFeetRow !== undefined) this.hud?.placeAbove(this.displayOriginY * this.baseScale)
    }

    override getAttackingAnimation(): string {
        if (this.scene.anims.exists(creatureAnimationKey(this.getAnimationTextureName(), "attacking", this.facing))) return "attacking"
        return attackVariantAt(this.attacksPlayed++)
    }

    override extractAttackingAnimation() {
        this.extractSkeletonSpellcast()
    }

    override preUpdate(time: number, delta: number) {
        const previousFrame = this.anims.currentFrame
        super.preUpdate(time, delta)
        if (!this.attacking || this.visualFeetRow === undefined) return

        // Always draw release on entry, even if a long update consumed most of the final tick.
        if (this.anims.currentFrame !== previousFrame) return
        // Keep Phaser on the impact index so neither the shot nor completion is rescheduled.
        const state = this.anims
        if (state.isPlaying && state.currentFrame?.isLast && this.frame === state.currentFrame.frame &&
            state.accumulator >= state.nextTick / 2 && state.currentAnim) {
            this.setFrame(state.currentAnim.frames[0].textureFrame, false, false)
        }
    }

    override landAttack(target = this.target) {
        if (!target || !this.active) return

        new Deathbolt(this.scene, this.x, this.y, this).fire(target)
    }

    private detachDrainPose = () => {
        this.off("animationcomplete", this.playDrainPose)
        this.off("animationstop", this.playDrainPose)
        this.off("destroy", this.detachDrainPose)
    }

    override newTarget() {
        if (!this.drains) return super.newTarget()
        // Reacquire for the next attack without turning away from the drain or playing idle.
        this.target = this.getClosestEnemy()
    }

    private playDrainPose = () => {
        this.detachDrainPose()
        if (!this.active || !this.drains) return
        const key = creatureAnimationKey(this.getAnimationTextureName(), "casting", this.facing)
        if (this.scene.anims.exists(key)) this.play(key, true)
        else {
            if (import.meta.env.DEV) console.debug("Skeleton Drainer: LPC has no casting loop; using idle")
            this.idle()
        }
    }

    override castAbility(): void {
        if (!this.target || !this.active) return

        this.casting = true

        this.startChanneling()
        this.stopMoving()
        if (++this.drains === 1) {
            this.updateFacingDirection()
            // Damage starts immediately. Let a pending Deathbolt reach its last frame before switching poses.
            if (this.attacking) {
                this.once("animationcomplete", this.playDrainPose)
                this.once("animationstop", this.playDrainPose)
                this.once("destroy", this.detachDrainPose)
            } else this.playDrainPose()
        }
        const lifeDrain = new VitalDrainChannel(this.target, this)

        new Dot({
            abilityName: this.abilityName,
            damageType: "dark",
            duration: 5000,
            target: this.target,
            tickDamage: this.abilityPower * 0.4,
            tickRate: 750,
            user: this,
            onExpire: () => {
                lifeDrain.destroy(true)
                if (--this.drains > 0) return
                this.detachDrainPose()
                this.stopChanneling()
                this.casting = false
                if (this.active && !this.attacking) this.idle()
            },
            onTick: (damage) => {
                const lowestHealth = this.team.getLowestHealth()
                if (lowestHealth) {
                    lowestHealth.heal(damage)
                    new SoulParticles(this.scene, lowestHealth.x, lowestHealth.y)
                }
            },
        }).start()
    }
}

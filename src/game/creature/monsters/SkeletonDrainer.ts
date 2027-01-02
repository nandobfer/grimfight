import {CombatThreatRegistry} from "../../systems/CombatThreats/CombatThreatRegistry"
import { SoulParticles } from "../../fx/SoulParticles"
import { VitalDrainChannel } from "../../fx/VitalDrainChannel"
import { drainReturn, occurrenceId } from "../../systems/Audio/CombatAudio"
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
        return attackVariantAt(this.attacksPlayed++)
    }

    private coveredCastingFrame?: Phaser.Animations.AnimationFrame

    override preUpdate(time: number, delta: number) {
        if (this.frozen) return
        const state = this.anims
        const previous = state.currentFrame
        // Only a release already drawn on the previous update can need recovery.
        const recovery =
            this.attacking && this.visualFeetRow !== undefined && previous?.isLast && this.frame === previous.frame
                ? state.currentAnim?.frames[0].textureFrame
                : undefined
        super.preUpdate(time, delta)

        if (this.coveredCastingFrame) {
            if (state.currentFrame === this.coveredCastingFrame) this.setFrame(state.currentFrame.textureFrame, false, false)
            this.coveredCastingFrame = undefined
        }
        if (recovery === undefined || !state.isPlaying || !state.currentFrame) return
        if (state.currentFrame === previous) {
            if (state.accumulator >= state.nextTick / 2) this.setFrame(recovery, false, false)
        } else if (this.drains && state.currentAnim?.key === creatureAnimationKey(this.getAnimationTextureName(), "casting", this.facing)) {
            // The attack ended before recovery could render. Let casting run underneath for one draw.
            this.coveredCastingFrame = state.currentFrame
            this.setFrame(recovery, false, false)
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
        if (this.frozen) return
        if (!this.drains) return super.newTarget()
        // Reacquire for the next attack without turning away from the drain or playing idle.
        this.target = this.getClosestEnemy()
    }

    private playDrainPose = () => {
        this.detachDrainPose()
        if (this.frozen || !this.active || !this.drains) return
        const key = creatureAnimationKey(this.getAnimationTextureName(), "casting", this.facing)
        this.play(key, true)
    }

    override castAbility(): void {
        if (!this.target || !this.active) return
        this.beginDrain(this.target)
    }

    beginDrain(
        target: NonNullable<typeof this.target>,
        saved?: Pick<Dot, "duration" | "tickDamage" | "tickRate" | "totalTimePassed" | "timeSinceLastTick">,
    ) {
        this.target = target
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
        const id = occurrenceId(lifeDrain)
        const director = this.scene.audioDirector
        let audible = true
        const stopAudio = () => {
            if (!audible) return
            audible = false
            director?.cancelCue?.(id)
        }
        // The channel already ends with either unit, so the cue follows it without more caster listeners.
        lifeDrain.once("destroy", stopAudio)

        const interrupt = () => drain.cancel()
        const drain = new Dot({
            abilityName: this.abilityName,
            damageType: "dark",
            duration: saved?.duration ?? 5000,
            target: this.target,
            tickDamage: saved?.tickDamage ?? this.abilityPower * 0.4,
            tickRate: saved?.tickRate ?? 750,
            user: this,
            onExpire: () => {
                stopAudio()
                this.off("frozen", interrupt)
                lifeDrain.destroy(true)
                if (--this.drains > 0) return
                this.detachDrainPose()
                this.stopChanneling()
                this.casting = false
                if (this.active && !this.attacking) this.idle()
            },
            onTick: (damage) => {
                if(audible) director?.emit("soulSip",target,this,false,target,id)
                // A controlled Drainer heals its side in sight: the summoner's party, or itself as a boss.
                const lowestHealth = this.control
                    ? (this.master?.team ?? this.team)
                          .getChildren(true, true)
                          .filter((a) => a.health < a.maxHealth && this.control?.local?.(a))
                          .sort((a, b) => a.health / a.maxHealth - b.health / b.maxHealth)[0]
                    : this.team.getLowestHealth()
                if (lowestHealth) {
                    drainReturn(lowestHealth,damage,this,id,audible)
                    new SoulParticles(this.scene, lowestHealth.x, lowestHealth.y)
                }
            },
        })
        this.once("frozen", interrupt)
        const threats=CombatThreatRegistry.of(this.scene)
        drain.start()
        if(threats.intercept(this,target)){interrupt();return}
        lifeDrain.once("destroy",threats.track(this,target,interrupt))
        if (!saved && audible) director?.emit("soulLink",target,this,false,target,id)
        if (saved) {
            drain.totalTimePassed = saved.totalTimePassed
            drain.timeSinceLastTick = saved.timeSinceLastTick
        }
    }
}

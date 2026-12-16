import { Blizzard } from "../../fx/Blizzard"
import { IceShard } from "../../objects/Projectile/IceShard"
import { Game } from "../../scenes/Game"
import { Character } from "../character/Character"
import type { CreatureProfileOverrides } from "../CreatureProfile"
import type { CharacterSheet } from "../character/CharacterSheet"
import { LPC_SPELLCASTER_ANIMATIONS } from "../visual/LpcSpellcasterLayout"

export class Sorcerer extends Character {
    static override readonly profile: CreatureProfileOverrides = {
        baseAttackSpeed: 0.85,
        baseAttackDamage: 15,
        baseAttackRange: 3,
        baseManaPerSecond: 10,
        baseMaxMana: 150,
        baseMaxHealth: 300,
        abilityName: "Blizzard",
    }

    /** Storms still channeled: one per cast, released by each storm when it ends. */
    private channels = 0
    /** Pending switch to the channel loop once the attack in progress finishes. */
    private channelAfterAttack?: () => void

    constructor(scene: Game, id: string) {
        super(scene, "jadis", id)
    }

    static override describeAbility(sheet: CharacterSheet): string {
        return `Enemies hit by the blizzard receive [info.main:${Math.round(
            sheet.abilityPower * 0.75 * 5
        )} (375% AP)] damage over 2 seconds and are [primary.main:frozen].`
    }

    /**
     * Legacy LPC sheet only (the rig atlas brings its own rows and impact frames): both attacks play
     * the spellcast row and the channel plays the shoot row.
     */
    override extractAttackingAnimation() {
        const { attacking, casting } = LPC_SPELLCASTER_ANIMATIONS
        for (const key of ["attacking1", "attacking2"] as const) {
            this.extractAnimationsFromSpritesheet(key, attacking.startingFrame, attacking.usedFramesPerRow)
            this.setAttackAnimationImpactFrame(key, attacking.impactFrame)
        }
        this.extractAnimationsFromSpritesheet("casting", casting.startingFrame, casting.usedFramesPerRow)
    }

    override landAttack() {
        if (!this.target || !this?.active) return

        const iceshard = new IceShard(this.scene, this.x, this.y, this)
        iceshard.fire(this.target)
    }

    override castAbility(multiplier = 1): void {
        if (!this.target) {
            return
        }

        this.casting = true

        this.startChanneling()
        new Blizzard(this, this.target, this.abilityPower * 0.5 * multiplier, 2, 3500, 1500)

        this.casting = false
    }

    /**
     * While her storms last Jadis holds her channel pose (the atlas casting clip or the LPC shoot
     * row). Each storm opens its own channel, so overlapping casts (the Sorcerer trait) keep it.
     */
    override startChanneling(): void {
        super.startChanneling()
        this.channels++
        // A storm cast after her death (the Sorcerer trait recast) keeps its lifetime but must not
        // turn or animate the fallen body.
        if (!this.active) return
        this.updateFacingDirection()
        this.playChannelAnimation()
    }

    /** A storm ended (`Blizzard` releases its caster once): back to idle when it was the last one. */
    override stopChanneling(): void {
        if (this.channels > 1) {
            this.channels--
            return
        }

        super.stopChanneling()
        if (this.channels === 0) return
        this.channels = 0
        this.cancelChannelAfterAttack()
        if (this.active) this.idle()
    }

    /**
     * Retargeting while a storm lasts must not drop the channel pose. Losing the target also cancels
     * an attack still waiting for its impact (it would hit the next target, maybe out of range): the
     * channel loop takes over at once.
     */
    override idle(): void {
        if (this.channels === 0) {
            super.idle()
            return
        }
        if (this.attacking) this.anims.stop()
        this.playChannelAnimation()
    }

    /**
     * An attack in progress finishes first, so its impact still lands: the loop starts when the
     * attack animation completes or stops.
     */
    private playChannelAnimation(): void {
        if (!this.active) return
        if (this.attacking) {
            this.channelAfterAttack ??= this.waitForAttackEnd()
            return
        }
        this.play({ key: `${this.getAnimationTextureName()}-casting-${this.facing}`, repeat: -1 }, true)
    }

    private waitForAttackEnd(): () => void {
        // Registered after the attack's own cleanup, so `attacking` is already false when it runs.
        const resume = () => {
            this.cancelChannelAfterAttack()
            if (this.channels > 0 && this.active) this.playChannelAnimation()
        }
        this.on("animationcomplete", resume)
        this.on("animationstop", resume)
        return resume
    }

    private cancelChannelAfterAttack(): void {
        if (!this.channelAfterAttack) return
        this.off("animationcomplete", this.channelAfterAttack)
        this.off("animationstop", this.channelAfterAttack)
        this.channelAfterAttack = undefined
    }

    /**
     * Dies in her idle pose: the channel and its pending switch end before the death stops the
     * animation. Her storms keep their own lifetime and still release her (only unlocking then).
     */
    override die(): void {
        this.cancelChannelAfterAttack()
        this.channels = 0
        super.die()
    }

    override refreshStats(): void {
        super.refreshStats()
        this.channels = 0
        this.cancelChannelAfterAttack()
        this.manaLocked = false
        this.attackLocked = false
    }
}

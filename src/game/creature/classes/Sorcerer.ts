import { Blizzard } from "../../fx/Blizzard"
import { IceShard } from "../../objects/Projectile/IceShard"
import { Game } from "../../scenes/Game"
import { Character } from "../character/Character"
import type { CreatureProfileOverrides } from "../CreatureProfile"
import type { CharacterSheet } from "../character/CharacterSheet"
import { LPC_SPELLCASTER_ROWS } from "../visual/LpcSpritesheetLayout"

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

    /** Channeling a Blizzard: from the cast until the storm releases her. */
    private channeling = false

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
        for (const row of LPC_SPELLCASTER_ROWS) {
            if (row.key === "idle" || row.key === "walking") continue
            this.extractAnimationsFromSpritesheet(row.key, row.startingFrame, row.usedFramesPerRow)
            if (row.impactFrame !== undefined) this.setAttackAnimationImpactFrame(row.key, row.impactFrame)
        }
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

    /** While the storm lasts Jadis holds her channel pose (the atlas casting clip or the LPC shoot row). */
    override startChanneling(): void {
        super.startChanneling()
        this.channeling = true
        this.updateFacingDirection()
        this.playChannelAnimation()
    }

    /** The storm ended (`Blizzard` releases its caster): back to the idle loop. */
    override stopChanneling(): void {
        super.stopChanneling()
        if (!this.channeling) return
        this.channeling = false
        if (this.active) this.idle()
    }

    /** Retargeting while the storm lasts must not drop the channel pose. */
    override idle(): void {
        if (this.channeling) this.playChannelAnimation()
        else super.idle()
    }

    private playChannelAnimation(): void {
        this.play({ key: `${this.getAnimationTextureName()}-casting-${this.facing}`, repeat: -1 }, true)
    }

    override refreshStats(): void {
        super.refreshStats()
        this.channeling = false
        this.manaLocked = false
        this.attackLocked = false
    }
}

import { Deathbolt } from "../../objects/Projectile/Deathbolt"
import { Game } from "../../scenes/Game"
import { Summon } from "../../systems/Summon"
import { RNG } from "../../tools/RNG"
import { attackVariantAt } from "../AttackVariant"
import { Skeleton } from "./Skeleton"
import type { CreatureProfileOverrides } from "../CreatureProfile"

export class SkeletonNecromancer extends Skeleton {
    static override readonly profile: CreatureProfileOverrides = {
        baseMaxHealth: 325,
        baseAttackDamage: 30,
        baseAttackSpeed: 0.5,
        baseAttackRange: 3,
    }

    constructor(scene: Game) {
        super(scene, "skeleton_necromancer")
        this.preferredPosition = "back"
    }

    private attacksPlayed = 0

    override getAttackingAnimation(): string {
        return attackVariantAt(this.attacksPlayed++)
    }

    override preUpdate(time: number, delta: number) {
        if (this.frozen) return
        const previousFrame = this.anims.currentFrame
        super.preUpdate(time, delta)
        // Even a late entry into the last tick must render the release before recoil.
        if (!this.attacking || this.anims.currentFrame !== previousFrame) return

        // Settle back into the unlit brace halfway through the release tick.
        // Change only the displayed atlas frame, never the playhead.
        const { currentAnim, currentFrame, accumulator, nextTick } = this.anims
        if (!currentAnim || !currentFrame?.isLast || accumulator < nextTick / 2) return
        const brace = currentAnim.frames[0].textureFrame
        if (this.frame.name !== brace) this.setFrame(brace)
    }

    override landAttack(target = this.target) {
        if (!target || !this.active) return

        new Deathbolt(this.scene, this.x, this.y, this).fire(target)
    }

    override castAbility(): void {
        if (!this.target || !this.active) return
        if (this.control && this.team === this.scene.enemyTeam && this.id !== 'king') {
            Summon.guard(this)
            this.casting = false
            return
        }

        this.casting = true

        Summon.summon(RNG.weightedPick(Skeleton.weightedList), this, {
            abilityPower: this.abilityPower * 0.15,
            attackPower: this.abilityPower * 0.15,
            maxHealth: this.abilityPower,
            scale: 0.4,
        })

        this.casting = false
    }
}

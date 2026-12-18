// src/game/characters/monsters/Skeleton.ts

import { Game } from "../../scenes/Game"
import { BONE_BURST_PARTICLES, burstParticles } from "../../fx/Blood"
import { Monster } from "./Monster"
import type { CreatureProfileOverrides } from "../CreatureProfile"
import { LPC_SPELLCASTER_ATTACK, LPC_SPELLCASTER_ATTACK_ROWS } from "../visual/LpcSpellcasterLayout"

export class Skeleton extends Monster {
    /** Skeleton casters use the spellcast row as their only LPC attack, with no casting loop. */
    protected extractSkeletonSpellcast(keys: "single" | "variants" = "single") {
        const rows = keys === "variants" ? LPC_SPELLCASTER_ATTACK_ROWS : { attacking: LPC_SPELLCASTER_ATTACK }
        if (keys === "single") this.attackAnimationImpactFrame = LPC_SPELLCASTER_ATTACK.impactFrame
        for (const [action, row] of Object.entries(rows)) {
            this.extractAnimationsFromSpritesheet(action, row.startingFrame, row.usedFramesPerRow)
            this.setAttackAnimationImpactFrame(action, row.impactFrame)
        }
    }

    static override readonly profile: CreatureProfileOverrides = {
        baseMaxHealth: 150,
        baseAttackDamage: 15,
        baseAttackSpeed: 1,
        abilityName: "Slam",
    }

    static weightedList = [
        "skeleton",
        "skeleton",
        "skeleton_archer",
        "armored_skeleton",
        "skeleton_assassin",
        "skeleton_drainer",
        "skeleton_pyromancer",
        "skeleton_cryomancer",
        // "skeleton_necromancer"
    ]

    /** Origin, body offset and scale before the running Slam, restored when it ends. */
    private slamRest?: { originY: number; bodyOffsetY: number; scale: number }
    /** Running Slam tweens: stopped when the skeleton is destroyed, so no callback touches a dead sprite. */
    private readonly slamTweens = new Set<Phaser.Tweens.Tween>()

    constructor(scene: Game, texture?: string) {
        super(scene, texture || "skeleton")
        this.preferredPosition = "front"
    }

    // skeleton have no blood
    override onNormalHit() {
        burstParticles(this.scene, "bone", this.x, this.y, BONE_BURST_PARTICLES)
    }
    override onDieFx(): void {}

    override castAbility(): void {
        if (!this.target) return
        this.casting = true

        // The sprite grows on its feet: the feet line, position and body stay where they are.
        const rest = (this.slamRest ??= { originY: this.originY, bodyOffsetY: this.body?.offset.y ?? 0, scale: this.scale })
        const tween: Phaser.Tweens.Tween = this.scene.tweens.add({
            targets: this,
            scale: { from: this.scale, to: this.scale * 1.25 },
            yoyo: true,
            repeat: 0,
            duration: 500,
            ease: "Sine.easeInOut",
            onUpdate: () => this.anchorScaleOnFeet(rest),
            onComplete: () => this.endSlam(tween),
            onStop: () => this.endSlam(tween),
        })
        this.slamTweens.add(tween)

        const damage = this.calculateDamage(this.abilityPower - 10)
        this.target.takeDamage(damage.value, this, "normal", damage.crit, true, this.abilityName)

        this.casting = false
    }

    override destroy(fromScene?: boolean): void {
        // Stopping runs `onStop` (origin and body back to rest) while the sprite still exists.
        for (const tween of [...this.slamTweens]) tween.stop()
        this.slamTweens.clear()
        super.destroy(fromScene)
    }

    private endSlam(tween: Phaser.Tweens.Tween): void {
        this.slamTweens.delete(tween)
        if (this.slamTweens.size > 0) return
        const rest = this.slamRest
        if (!rest) return
        this.slamRest = undefined
        this.setOrigin(this.originX, rest.originY)
        this.body?.setOffset(this.body.offset.x, rest.bodyOffsetY)
    }
}

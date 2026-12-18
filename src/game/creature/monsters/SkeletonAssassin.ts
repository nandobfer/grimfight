// src/game/characters/monsters/Skeleton.ts

import { Game } from "../../scenes/Game"
import { Skeleton } from "./Skeleton"
import type { CreatureProfileOverrides } from "../CreatureProfile"

export class SkeletonAssassin extends Skeleton {
    static override readonly profile: CreatureProfileOverrides = {
        baseMaxHealth: 200,
        baseAttackDamage: 50,
        baseAttackSpeed: 1.25,
        baseSpeed: 120,
        baseMaxMana: 90,
        abilityName: "Shadow Strike",
    }

    constructor(scene: Game) {
        super(scene, "skeleton_assassin")
        this.preferredPosition = "middle"
    }

    override makeBoss(targetCR: number) {
        super.makeBoss(targetCR)
        // The atlas hood reaches above the original bars after boss scaling.
        if (this.visualFeetRow !== undefined) this.hud?.placeAbove(this.displayOriginY * this.baseScale)
    }

    override castAbility(): void {
        this.casting = true

        const target = this.getFartestEnemy()
        if (target) {
            const position = target.randomPointAround()
            this.dashTo(position.x, position.y, () => {
                const damage = this.calculateDamage(this.abilityPower)
                target?.takeDamage(damage.value, this, "normal", damage.crit, true, this.abilityName)
            })
            this.target = target
        }

        this.casting = false
    }

    override refreshStats(): void {
        super.refreshStats()
				this.gainMana(this.maxMana * 0.8)
    }
}

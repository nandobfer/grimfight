// src/game/characters/monsters/Skeleton.ts

import { Game } from "../../scenes/Game"
import { during } from "../../systems/Audio/CombatAudio"
import { CombatThreatRegistry } from "../../systems/CombatThreats/CombatThreatRegistry"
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
        if (this.control) {
            if (this.target && this.control.destination && this.control.motion) {
                this.control.motion.start(this.target, this.control.destination)
                if(this.control.motion.step) this.scene.audioDirector?.emit("shadeDash",this,this)
            }
            return
        }
        this.casting = true

        const target = this.getFartestEnemy()
        if (target) {
            const position = target.randomPointAround()
            this.scene.audioDirector?.emit("shadeDash",this,this)
            const dash=this.dashTo(position.x, position.y, () => this.arrive(target))
            if(dash)dash.add(CombatThreatRegistry.of(this.scene).track(this,this,()=>dash.dispose()))
            this.target = target
        }

        this.casting = false
    }

    arrive(target: NonNullable<typeof this.target>) {
        const damage = this.calculateDamage(this.abilityPower)
        during(this,{victim:target,specific:"shadeHit"},()=>target.takeDamage(damage.value, this, "normal", damage.crit, true, this.abilityName))
    }

    override refreshStats(): void {
        super.refreshStats()
        this.gainMana(this.maxMana * 0.8)
    }
}

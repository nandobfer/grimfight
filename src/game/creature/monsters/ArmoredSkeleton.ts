// src/game/characters/monsters/Skeleton.ts

import { MagicShieldFx } from "../../fx/MagicShieldFx"
import { Game } from "../../scenes/Game"
import { Skeleton } from "./Skeleton"
import type { CreatureProfileOverrides } from "../CreatureProfile"

export class ArmoredSkeleton extends Skeleton {
    static override readonly profile: CreatureProfileOverrides = {
        baseMaxHealth: 500,
        baseAttackDamage: 30,
        baseAttackSpeed: 1,
        baseArmor: 50,
    }

    constructor(scene: Game) {
        super(scene, "armored_skeleton")
        this.preferredPosition = "front"
    }

    override castAbility(): void {
        this.casting = true

        new MagicShieldFx(this.scene, this.x, this.y, this.scale * 0.4)
        const before = this.shield
        this.gainShield(this.abilityPower * 2 + this.maxHealth * 0.1)
        if(this.shield>before) this.scene.audioDirector?.emit("plateWard",this,this)

        this.casting = false
        this.manaLocked = true
        this.once("shield-broken", () => {
            this.manaLocked = false
        })
    }
}

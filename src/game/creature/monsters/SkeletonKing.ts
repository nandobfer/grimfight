import type { Game } from "../../scenes/Game"
import { Skeleton } from "./Skeleton"
export class SkeletonKing extends Skeleton {
    static override readonly profile = {
        baseMaxHealth: 1800,
        baseAttackDamage: 35,
        baseAbilityPower: 55,
        baseAttackSpeed: 0.75,
        baseSpeed: 65,
        baseArmor: 20,
        abilityName: "Decreto do Rei",
    }
    constructor(game: Game) {
        super(game, "skeleton_king")
        this.manaLocked = true
    }
}

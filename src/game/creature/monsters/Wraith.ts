import { Deathbolt } from "../../objects/Projectile/Deathbolt"
import type { Game } from "../../scenes/Game"
import { DungeonMonster } from "./DungeonMonster"
export class Wraith extends DungeonMonster {
    static override readonly profile = {
        baseMaxHealth: 175,
        baseAttackDamage: 14,
        baseSpeed: 70,
        baseAttackRange: 3,
        baseAttackSpeed: 0.85,
        baseAbilityPower: 22,
        abilityName: "Drenagem Espectral",
    }
    constructor(game: Game) {
        super(game, "wraith", { common: "wraith" })
        this.preferredPosition = "back"
    }
    override landAttack(target = this.target) {
        if (target && this.active) new Deathbolt(this.scene, this.x, this.y, this).fire(target)
    }
}

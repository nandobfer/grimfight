import type { Game } from "../../scenes/Game"
import { DungeonAbility } from "./DungeonAbility"
import { Skeleton } from "./Skeleton"

/**
 * Keeps the skeleton's bone hits; its ability is the royal pattern, never the inherited Slam
 * (same overrides as `DungeonBoss`, which a `Skeleton` cannot extend).
 */
export class SkeletonKing extends Skeleton {
    static override readonly maxScale: number = DungeonAbility.maxBossScale
    static override readonly profile = {
        baseMaxHealth: 1800,
        baseAttackDamage: 35,
        baseAbilityPower: 55,
        baseAttackSpeed: 0.75,
        baseSpeed: 65,
        baseArmor: 20,
        abilityName: "Decreto do Rei",
    }
    private dungeon?: DungeonAbility

    constructor(game: Game) {
        super(game, "skeleton_king")
        this.dungeon = new DungeonAbility(this, { boss: "skeleton_king" })
    }

    override makeBoss(targetCR: number) {
        super.makeBoss(targetCR)
        DungeonAbility.prepareBossMana(this)
    }

    override canStartAbility(): boolean {
        return this.dungeon?.canStart() ?? false
    }

    override castAbility(): boolean | void {
        return this.dungeon?.cast()
    }

    override withTargetUpdate(): void {
        if (this.dungeon?.holding) return this.stopMoving()
        super.withTargetUpdate()
    }

    override update(time: number, delta: number): void {
        super.update(time, delta)
        this.dungeon?.tick(delta)
    }

    override reset(): void {
        this.dungeon?.reset()
        super.reset()
    }

    override destroy(fromScene?: boolean): void {
        this.dungeon?.destroy()
        super.destroy(fromScene)
    }
}

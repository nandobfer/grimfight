import type { Game } from "../../scenes/Game"
import { DungeonAbility, type DungeonSpecies } from "./DungeonAbility"
import { Monster } from "./Monster"

/** A monster of the dungeons that also fights in the Tower with its mana ability. */
export abstract class DungeonMonster extends Monster {
    protected dungeon?: DungeonAbility

    constructor(scene: Game, texture: string, species: DungeonSpecies) {
        super(scene, texture)
        this.dungeon = new DungeonAbility(this, species)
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

/** Dungeon bosses: their Tower mana bar and visual growth are their own. */
export abstract class DungeonBoss extends DungeonMonster {
    static override readonly maxScale: number = DungeonAbility.maxBossScale

    override makeBoss(targetCR: number) {
        super.makeBoss(targetCR)
        DungeonAbility.prepareBossMana(this)
    }
}

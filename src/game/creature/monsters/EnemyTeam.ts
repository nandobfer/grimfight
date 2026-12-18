import {enemyPlacement} from "./EnemyPlacement"
import { Game } from "../../scenes/Game"
import { Augment } from "../../systems/Augment/Augment"
import { EventBus } from "../../tools/EventBus"
import { CreatureGroup } from "../CreatureGroup"
import { Monster } from "./Monster"
import { Slime } from "./Slime"

export class EnemyTeam extends CreatureGroup {
    constructor(
        scene: Game,
        minions?: boolean,
        children?: Monster[] | Phaser.Types.GameObjects.Group.GroupConfig | Phaser.Types.GameObjects.Group.GroupCreateConfig,
        config?: (Phaser.Types.GameObjects.Group.GroupConfig | Phaser.Types.GameObjects.Group.GroupCreateConfig) & { isPlayer?: boolean }
    ) {
        super(scene, minions, children, config)
    }

    override getChildren(minions = false, activeOnly = false) {
        return super.getChildren(minions, activeOnly) as Monster[]
    }

    reset() {
        this.clearSlimeSplitClones()
        super.reset()
        this.replaceInBoard()
        this.snapItems()
    }

    private clearSlimeSplitClones(): void {
        for (const monster of this.getChildren().filter((monster) => monster instanceof Slime && monster.isClone)) {
            monster.destroyUi()
            for (const item of monster.items) {
                item.sprite.destroy(true)
            }
            this.remove(monster, true, true)
        }
    }

    replaceInBoard() {
        const grid = (this.scene as Game).grid
        const monsters = this.getChildren() as Monster[]
        if (!grid || monsters.length === 0) return
        if ((this.scene as Game).crowdSession) return
        const positions=enemyPlacement(grid.geometry(),monsters.map(m=>m.preferredPosition))
        monsters.forEach((monster,i)=>{
            const {col,row}=positions[i]
            const {x,y}=grid.cellToCenter(col,row)
            monster.boardX=x
            monster.boardY=y
            monster.teleportTo(x,y)
        })
    }

    override addAugment(augment: Augment): void {
        super.addAugment(augment)
        augment.onPick(this)
        EventBus.emit("enemies-augments-add", augment)
    }

    emitAugments() {
        EventBus.emit("enemies-augments-change", Array.from(this.augments.values()))
    }

    snapItems() {
        for (const monster of this.getChildren()) {
            monster.items.forEach((item) => item.snapToCreature(monster))
        }
    }
}

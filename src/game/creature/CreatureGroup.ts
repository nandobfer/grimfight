// src/game/creatures/CharacterGroup.ts

import { Game } from "../scenes/Game"
import { Augment } from "../systems/Augment/Augment"
import { Aura } from "../systems/Aura/Aura"
import { combatDelta, combatNow } from "../systems/CombatClock"
import { convertMuiColorToPhaser } from "../tools/RarityColors"
import { Creature } from "./Creature"

export class CreatureGroup extends Phaser.GameObjects.Group {
    declare scene: Game
    minions: CreatureGroup
    augments: Set<Augment>
    auras: Set<Aura> = new Set()

    constructor(
        scene: Game,
        minions?: boolean,
        children?: Creature[] | Phaser.Types.GameObjects.Group.GroupConfig | Phaser.Types.GameObjects.Group.GroupCreateConfig,
        config?: Phaser.Types.GameObjects.Group.GroupConfig | Phaser.Types.GameObjects.Group.GroupCreateConfig
    ) {
        super(scene, children, config)
        scene.add.existing(this)
        this.runChildUpdate = true
        this.resetMouseEvents()
        this.augments = new Set()
        if (minions) {
            this.minions = new CreatureGroup(scene)
        }
    }

    /**
     * Children update with combat (simulated) time instead of Phaser's raw frame delta,
     * so regen, status effects, channels and every creature override advance at the
     * same game speed as timers, physics and animations.
     */
    override preUpdate(time: number, delta: number): void {
        super.preUpdate(combatNow(this.scene, time), combatDelta(this.scene, delta))
    }

    override getChildren(minions = false, activeOnly = false) {
        let list = super.getChildren() as Creature[]

        if (minions && this.minions) {
            list = [...list, ...this.minions.getChildren()]
        }

        if (activeOnly) {
            list = list.filter((item) => item.active)
        }

        return list
    }

    override add(child: Creature, addToScene?: boolean): this {
        super.add(child, addToScene)
        child.team = this
        // summons, split clones and spawned units are found by the neighbor queries right away
        this.scene.combatProximity?.invalidate()
        // placement-based systems (e.g. Lalatina's aura) sync as soon as the unit joins a team
        child.onPlacementChange()

        return this
    }

    override remove(child: Creature, removeFromScene?: boolean, destroyChild?: boolean): this {
        super.remove(child, removeFromScene, destroyChild)
        this.scene?.combatProximity?.invalidate()
        return this
    }

    private resetMouseEvents() {
        const creatures = this.getChildren()
        for (const creature of creatures) {
            creature.resetMouseEvents()
        }
    }

    reset() {
        const creatures = this.getChildren()
        for (const creature of creatures) {
            creature.reset()
        }

        this.refreshAllStats()
        this.minions.clear(true, true)
    }

    refreshAllStats() {
        this.getChildren().forEach((c) => c.refreshStats())
    }

    override clear(removeFromScene?: boolean, destroyChild?: boolean) {
        const creatures = this.getChildren()
        for (const creature of creatures) {
            creature.destroyUi()
            for (const item of creature.items) {
                if (!item.expedition && !item.inherited) item.sprite.destroy(true)
            }
        }
        super.clear(removeFromScene, destroyChild)
        this.scene?.combatProximity?.invalidate()

        return this
    }

    getCreatureInPosition(x: number, y: number) {
        const creatures = this.getChildren()
        return creatures.find((char) => char.x === x && char.y === y)
    }

    getCreatureInCell(col: number, row: number) {
        const creatures = this.getChildren()
        return creatures.find((char) => {
            const cell = this.scene.grid.worldToCell(char.boardX, char.boardY)
            return cell?.col === col && cell.row === row
        })
    }

    isWiped() {
        return this.getChildren(true, true).length === 0 && !this.getChildren().some(u=>u.army?.waiting)
    }

    addAugment(augment: Augment) {
        augment.chosenFloor = this.scene.floor
        this.augments.add(augment)
        for (const creature of this.getChildren()) {
            creature.glowTemporarily(convertMuiColorToPhaser(augment.color || "primary"), 5, 2000)
        }
        this.reset()
        this.scene.saveProgress()
    }

    getLowestHealth(list?: Creature[]) {
        const children = list || this.getChildren(true, true)
        let lowestHealth = Infinity
        let lowestCreature: Creature | null = null

        for (const creature of children) {
            if (creature.health / creature.maxHealth < lowestHealth) {
                lowestCreature = creature
                lowestHealth = creature.health / creature.maxHealth
            }
        }

        return lowestCreature
    }

    addAura(aura: Aura) {
        this.auras.add(aura)
    }

    removeAura(aura: Aura) {
        if (this.auras.has(aura)) {
            // Clean up aura effects from all creatures before removing
            // inactive (dead) creatures may still hold the aura's listeners
            const creatures = this.getChildren(true)
            for (const creature of creatures) {
                aura.removeFrom(creature)
            }
            this.auras.delete(aura)
        }
    }
}

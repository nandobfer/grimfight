import Phaser from "phaser"
import type { CreatureGroup } from "../CreatureGroup"
import type { Creature } from "../Creature"
import { isWithinRange, pickTargetByDistance } from "../TargetDistance"

/**
 * Target selection and neighborhood queries of a creature: which team is the enemy, the
 * closest or farthest valid enemy (active and targetable), forced targets (taunt), dropping
 * the enemies aiming at it, the attack-range test and the area and grid-cell queries used by
 * abilities, items and traits. The opposing team always comes from `getEnemyTeam`.
 */
export class CreatureTargeting {
    constructor(private readonly owner: Creature) {}

    /** The opposing team: decided by the creature's own side, or its master's for a summon. */
    enemyTeam(): CreatureGroup {
        const owner = this.owner
        const scene = owner.scene
        return scene.playerTeam.contains(owner.master || owner) ? scene.enemyTeam : scene.playerTeam
    }

    /** Closest (or farthest) valid enemy, team first then summons, without building arrays. */
    findEnemyByDistance(closest = true): Creature | undefined {
        const owner = this.owner
        const enemyTeam = owner.getEnemyTeam()
        return pickTargetByDistance(owner.x, owner.y, enemyTeam.getChildren(), enemyTeam.minions?.getChildren(), closest)
    }

    /** Forces `target` to aim at the creature, if both can take part in the fight. */
    taunt(target: Creature): void {
        const owner = this.owner
        if (!owner.active || !owner.canBeTargeted || !target.active) return

        target.stopMoving()
        target.target = owner
        target.control?.provoke?.(owner)
        target.updateFacingDirection()
    }

    untargetableUntil=0
    /** Every enemy aiming at the creature drops it; optionally it stays untargetable for a while. */
    dropFromEnemyTargets(untargetable?: number) {
        const owner = this.owner
        for (const enemy of owner.getEnemyTeam().getChildren(true)) {
            if (enemy.target === owner) {
                enemy.target = undefined
            }
        }

        if (untargetable) {
            if(owner.control)this.untargetableUntil=owner.scene.combatClock.nowMs+untargetable
            owner.canBeTargeted = false
            owner.scene.scheduleRoundCall(untargetable, () => {
                if (owner) owner.canBeTargeted = true
            })
        }
    }

    /** Whether the current target is within `range` (px). */
    isTargetWithin(range: number): boolean {
        const owner = this.owner
        if (!owner.target) return false

        return isWithinRange(owner.x, owner.y, owner.target.x, owner.target.y, range)
    }

    /** Members of `group` (summons included) on the grid cells around the creature. */
    creaturesInNeighborCells(group: CreatureGroup, includeCurrentCell = false) {
        const owner = this.owner
        const grid = owner.scene.grid
        if(owner.control)return group.getChildren(false,true).filter(t=>t!==owner&&Math.hypot(t.x-owner.x,t.y-owner.y)<=64&&owner.control?.clearLine(owner,t))
        const cell = grid.worldToCell(owner.x, owner.y)
        if (!cell) return []

        const creatures: Creature[] = []
        for (const creature of group.getChildren(true, true)) {
            if (creature === owner) continue

            const creatureCell = grid.worldToCell(creature.x, creature.y)
            if (!creatureCell) continue

            const colDistance = Math.abs(creatureCell.col - cell.col)
            const rowDistance = Math.abs(creatureCell.row - cell.row)
            if (colDistance > 1 || rowDistance > 1) continue
            if (!includeCurrentCell && colDistance === 0 && rowDistance === 0) continue

            creatures.push(creature)
        }

        return creatures
    }

    enemiesInRange(range: number) {
        const owner = this.owner
        const inRange: Creature[] = []

        for (const enemy of owner.getEnemyTeam().getChildren(true, true)) {
            if (!enemy.active) continue

            if (Phaser.Math.Distance.Between(owner.x, owner.y, enemy.x, enemy.y) <= range) {
                inRange.push(enemy)
            }
        }

        return inRange
    }

    alliesInRange(range: number) {
        const owner = this.owner
        const inRange: Creature[] = []

        for (const ally of owner.team.getChildren(true, true)) {
            if (!ally.active || ally === owner) continue

            if (Phaser.Math.Distance.Between(owner.x, owner.y, ally.x, ally.y) <= range) {
                inRange.push(ally)
            }
        }

        return inRange
    }
}

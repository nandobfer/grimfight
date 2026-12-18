import { Creature } from "../../../creature/Creature"
import { isWithinRange } from "../../../creature/TargetDistance"
import { Game } from "../../../scenes/Game"
import { Item } from "../Item"
import type { ItemMetadata } from "../ItemMetadata"

const RANGE_IN_CELLS = 2
const MAX_HEALTH_RATIO = 0.1

export class Ionicspark extends Item {
    static override readonly metadata: ItemMetadata = {
        key: "ionicspark",
        name: "Ionic Spark",
        descriptionLines: [
            "+25% AP",
            "+10 ARM",
            `Passive: Whenever an enemy within ${RANGE_IN_CELLS} squares casts an ability, they take magic damage equal to ${MAX_HEALTH_RATIO * 100}% of their maximum health.`,
        ],
    }

    constructor(scene: Game, _texture?: string, dataOnly = false) {
        super(scene, "item-ionicspark", dataOnly)
    }

    override applyModifier(creature: Creature): void {
        const scope = this.modifierScope(creature)
        creature.abilityPower += creature.baseAbilityPower * 0.25
        creature.armor += 10

        scope.on(creature.scene.events, "creature-cast", (caster: Creature) => {
            if (creature.scene.state !== "fighting" || !creature.active || creature.health <= 0) return
            if (!caster.active || caster.health <= 0) return
            const enemies = creature.getEnemyTeam()
            if (!enemies.contains(caster) && !enemies.minions?.contains(caster)) return

            const { cellW, cellH } = creature.scene.grid
            const dx = (caster.x - creature.x) / cellW
            const dy = (caster.y - creature.y) / cellH
            if (!isWithinRange(0, 0, dx, dy, RANGE_IN_CELLS)) return

            caster.takeDamage(caster.maxHealth * MAX_HEALTH_RATIO, creature, "lightning", false, false, this.name)
        })
    }
}

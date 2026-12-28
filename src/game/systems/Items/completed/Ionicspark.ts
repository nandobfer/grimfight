import type { CastPositions, Creature } from "../../../creature/Creature"
import { isWithinRange } from "../../../creature/TargetDistance"
import { Game } from "../../../scenes/Game"
import { gearHit } from "../../Audio/ArtifactAudio"
import { Item } from "../Item"
import type { ItemMetadata } from "../ItemMetadata"

const RANGE_IN_CELLS = 2
// Fractional cell centers can normalize to slightly more than two cells.
const RANGE_EPSILON = 1e-12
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
        creature.addStatValue("abilityPower", creature.baseAbilityPower * 0.25)
        creature.armor += 10
        if (this.expedition?.preview) return
        const scope = this.modifierScope(creature)

        scope.on(creature.scene.events, "capture-cast-positions", (positions: CastPositions) => {
            if (!positions.has(creature)) positions.set(creature, { x: creature.x, y: creature.y })
        })
        scope.on(creature.scene.events, "creature-cast", (caster: Creature, positions: CastPositions | null) => {
            if (creature.scene.state !== "fighting" || !creature.active || creature.health <= 0) return
            if (!caster.active || caster.health <= 0) return
            const enemies = creature.getEnemyTeam()
            if (!enemies.contains(caster) && !enemies.minions?.contains(caster)) return

            const origin = positions?.get(caster)
            const holder = positions?.get(creature)
            if (!origin || !holder) return
            if (this.expedition && !creature.control?.clearLine(holder, origin)) return
            const { cellW, cellH } = this.expedition ? creature.scene.arena.grid : creature.scene.grid
            const dx = (origin.x - holder.x) / cellW
            const dy = (origin.y - holder.y) / cellH
            if (!isWithinRange(0, 0, dx, dy, RANGE_IN_CELLS + RANGE_EPSILON)) return

            gearHit(creature,"ionicspark",caster,()=>caster.takeDamage(caster.maxHealth * MAX_HEALTH_RATIO, creature, "lightning", false, "received-only", this.name))
        })
    }
}

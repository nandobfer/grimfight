import { Creature } from "../../../creature/Creature"
import { isWithinRange } from "../../../creature/TargetDistance"
import { LudensTempestFx } from "../../../fx/LudensTempestFx"
import { Game } from "../../../scenes/Game"
import { gearArea } from "../../Audio/ArtifactAudio"
import { Item } from "../Item"
import type { ItemMetadata } from "../ItemMetadata"

const EXPLOSION_RADIUS = 128
const AP_RATIO = 2

export class LudensTempest extends Item {
    static override readonly metadata: ItemMetadata = {
        key: "ludenstempest",
        name: "Echo Tempest",
        descriptionLines: [
            "+30% AP",
            "+3 mana per second",
            `Passive: On cast, unleash a burst of mana at your target, dealing ${AP_RATIO * 100}% AP as Dark damage split evenly among the target and nearby enemies within ${EXPLOSION_RADIUS} px.`,
        ],
    }

    constructor(scene: Game, _texture?: string, dataOnly = false) {
        super(scene, "item-ludenstempest", dataOnly)
    }

    override applyModifier(creature: Creature): void {
        creature.addStatPercent("abilityPower", 30)
        creature.addStatValue("manaPerSecond", 3)

        if(this.expedition?.preview)return
        const scope = this.modifierScope(creature)

        scope.on(creature, "cast", () => {
            const primaryTarget = creature.target
            if (!primaryTarget?.active || !primaryTarget.canBeTargeted || primaryTarget.isInvulnerable) return

            // A summon belongs to a subgroup, so query the caster's entire opposing side.
            const targets = [primaryTarget]
            for (const enemy of creature.getEnemyTeam().getChildren(true, true)) {
                if(creature.control?.clearLine(primaryTarget,enemy)===false)continue
                if (enemy === primaryTarget || enemy.isInvulnerable) continue
                if (isWithinRange(primaryTarget.x, primaryTarget.y, enemy.x, enemy.y, EXPLOSION_RADIUS)) {
                    targets.push(enemy)
                }
            }
            const baseDamage = (creature.abilityPower * AP_RATIO) / targets.length
            new LudensTempestFx(this.scene, primaryTarget.x, primaryTarget.y, EXPLOSION_RADIUS)
            gearArea(creature,"ludenstempest",primaryTarget,primaryTarget,()=>{
                for (const target of targets) {
                    const { value, crit } = creature.calculateDamage(baseDamage)
                    target.takeDamage(value, creature, "dark", crit, false, this.name)
                }
            })
        })
    }
}

import { Creature } from "../../../creature/Creature"
import { DarkSlashFx } from "../../../fx/DarkSlashFx"
import { Deathbolt } from "../../../objects/Projectile/Deathbolt"
import { Game } from "../../../scenes/Game"
import { Item } from "../Item"
import type { ItemMetadata } from "../ItemMetadata"

export class LudensTempest extends Item {
    static override readonly metadata: ItemMetadata = {
        key: "ludenstempest",
        name: "Ludens Tempest",
        descriptionLines: ["+30% AP", "+3 mana per second", "Passive: When cast, deal 200% AP as damage splitted your target and nearby enemies."],
    }

    constructor(scene: Game, _texture?: string, dataOnly = false) {
        super(scene, "item-ludenstempest", dataOnly)
        this.smallImage()
    }

    override applyModifier(creature: Creature): void {
        creature.addStatPercent("abilityPower", 30)
        creature.addStatValue("manaPerSecond", 3)

        const previousHandler = creature.eventHandlers[`ludenstempest_${this.id}`]
        if (previousHandler) {
            creature.off("cast", previousHandler)
        }

        const onCast = () => {
            const primaryTarget = creature.target
            if (!primaryTarget?.active) return

            const targets = [primaryTarget, ...primaryTarget.getAlliesInRange(128)]
            for (const target of targets) {
                const projectile = new Deathbolt(this.scene, creature.x, creature.y, creature)
                projectile.onHit = () => {
                    projectile.destroy()
                    if (!target.active) return

                    const { value, crit } = creature.calculateDamage((creature.abilityPower * 2) / targets.length)
                    target.takeDamage(value, creature, "dark", crit, false, this.name)
                    new DarkSlashFx(target)
                }
                projectile.fire(target)
            }
        }

        creature.eventHandlers[`ludenstempest_${this.id}`] = onCast

        creature.on("cast", onCast)
        creature.once("destroy", () => this.cleanup(creature))
    }

    override cleanup(creature: Creature): void {
        const handler = creature.eventHandlers[`ludenstempest_${this.id}`]
        if (handler) {
            creature.off("cast", handler)
            delete creature.eventHandlers[`ludenstempest_${this.id}`]
        }
    }
}

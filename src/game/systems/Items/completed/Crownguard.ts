import { Creature } from "../../../creature/Creature"
import { Game, GameState } from "../../../scenes/Game"
import { Item } from "../Item"
import type { ItemMetadata } from "../ItemMetadata"

export class Crownguard extends Item {
    static override readonly metadata: ItemMetadata = {
        key: "crownguard",
        name: "Crown Guard",
        descriptionLines: ["+15% AP", "+10% armor", "Passive: Starts combat with a shield equal to 200% AP"],
    }

    constructor(scene: Game, _texture?: string, dataOnly = false) {
        super(scene, "item-crownguard", dataOnly)
    }

    override applyModifier(creature: Creature): void {
        creature.addStatValue("abilityPower", creature.baseAbilityPower * 0.15)
        creature.armor += 10

        const scope = this.modifierScope(creature)

        const shieldOnStart = (state: GameState) => {
            if (state === "fighting") {
                creature.gainShield(creature.abilityPower * 2, { healer: creature, source: this.name })
            }
        }


        scope.on(this.scene.events, "gamestate", shieldOnStart)
    }
}

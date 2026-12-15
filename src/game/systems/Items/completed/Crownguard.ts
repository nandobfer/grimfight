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
        creature.abilityPower += creature.baseAbilityPower * 0.15
        creature.armor += 10

        const previousHandler = creature.eventHandlers[`crownguard_${this.id}`]
        if (previousHandler) {
            this.scene.events.off("gamestate", previousHandler)
        }

        const shieldOnStart = (state: GameState) => {
            if (state === "fighting") {
                creature.gainShield(creature.abilityPower * 2, { healer: creature, source: this.name })
            }
        }

        creature.eventHandlers[`crownguard_${this.id}`] = shieldOnStart

        this.scene.events.on("gamestate", shieldOnStart)
        creature.once("destroy", () => this.cleanup(creature))
    }

    override cleanup(creature: Creature): void {
        const handler = creature.eventHandlers[`crownguard_${this.id}`]
        if (handler) {
            this.scene.events.off("gamestate", handler)
            delete creature.eventHandlers[`crownguard_${this.id}`]
        }
    }
}

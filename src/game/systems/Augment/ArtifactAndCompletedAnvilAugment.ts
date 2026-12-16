import { CreatureGroup } from "../../creature/CreatureGroup"
import { EventBus } from "../../tools/EventBus"
import { Item } from "../Items/Item"
import { ItemRegistry } from "../Items/ItemRegistry"
import { Augment } from "./Augment"
import type { Game } from "../../scenes/Game"

/** Items shown by the anvil choice. */
export const ANVIL_OFFER_SIZE = 5

export class ArtifactAndCompletedAnvilAugment extends Augment {
    constructor() {
        const name = "anvil"
        super(name)
        this.description = `Choose a special artifact or completed item from 5 random options.`
        this.color = "default"
    }

    override onPick(team: CreatureGroup): void {
        EventBus.emit("choose-item-anvil", ArtifactAndCompletedAnvilAugment.rollOffer(team.scene))
    }

    /** One artifact and completed items, all different (display-only data items). */
    static rollOffer(scene: Game): Item[] {
        const items: Item[] = []
        const exclude = () => items.map((item) => item.key)

        for (let count = 1; count <= ANVIL_OFFER_SIZE; count++) {
            const item = count === 1 ? ItemRegistry.randomArtifact(scene, exclude(), true) : ItemRegistry.randomCompleted(scene, exclude(), true)
            items.push(item)
        }
        return items
    }
}

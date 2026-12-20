import type { Game } from "../../../scenes/Game"
import { RNG } from "../../../tools/RNG"
import { TraitsRegistry } from "../../Traits/TraitsRegistry"
import { Item } from "../Item"
import type { ItemMetadata } from "../ItemMetadata"

export class Sinergizer extends Item {
    static override readonly metadata: ItemMetadata = {
        key: "sinergizer",
        name: "Sinergizer",
        descriptionLines: ["The holder gains a random trait while equipped."],
    }

    override readonly grantedTrait: string

    constructor(scene: Game, _texture?: string, dataOnly = false, trait = RNG.pick(TraitsRegistry.names())) {
        super(scene, "item-sinergizer", dataOnly)
        this.grantedTrait = trait
        this.name = `Sinergizer: ${trait}`
        this.descriptionLines = [
            `The holder gains the ${trait} trait while equipped.`,
            "A character can only count once toward the same trait.",
        ]
    }
}

import { Creature } from "../../../creature/Creature"
import { Game, GameState } from "../../../scenes/Game"
import { gearRecovery } from "../../Audio/ArtifactAudio"
import { Item } from "../Item"
import type { ItemMetadata } from "../ItemMetadata"

export class Protectorsvow extends Item {
    static override readonly metadata: ItemMetadata = {
        key: "protectorsvow",
        name: "Protector's Vow",
        descriptionLines: [
            "+10% armor",
            "+3 mana/s",
            "Passive: Gains 20 mana at the start of combat",
            "Passive: Gains a shield equal to 15% of health at the start of combat",
        ],
    }

    constructor(scene: Game, _texture?: string, dataOnly = false) {
        super(scene, "item-protectorsvow", dataOnly)
    }

    override applyModifier(creature: Creature): void {
        creature.manaPerSecond += 3
        creature.armor += 10

        if (this.expedition?.preview) return
        const scope = this.modifierScope(creature)

        const onStart = (state: GameState) => {
            if (state === "fighting") {
                creature.gainShield(creature.maxHealth * 0.15, gearRecovery("protectorsvow",{ healer: creature, source: this.name }))
                creature.gainMana(20)
            }
        }

        if (this.expedition) {
            const charge = this.battleCharge(creature)
            scope.once(creature, "stats-rebuilt", () => {
                if (charge.available()) {
                    charge.consume()
                    onStart("fighting")
                }
            })
        } else scope.on(this.scene.events, "gamestate", onStart)
    }
}

import { Creature } from "../../../creature/Creature"
import { Game } from "../../../scenes/Game"
import { gearRecovery } from "../../Audio/ArtifactAudio"
import { Item } from "../Item"
import type { ItemMetadata } from "../ItemMetadata"

export class Hextechgunblade extends Item {
    static override readonly metadata: ItemMetadata = {
        key: "hextechgunblade",
        name: "Arcane Gunblade",
        descriptionLines: ["+20% AD", "+20% AP", "Passive: Heals the ally with the lowest health percentage for 20% of damage dealt"],
    }

    constructor(scene: Game, _texture?: string, dataOnly = false) {
        super(scene, "item-hextechgunblade", dataOnly)
    }

    override applyModifier(creature: Creature): void {
        creature.addStatValue("attackDamage", creature.baseAttackDamage * 0.2)
        creature.addStatValue("abilityPower", creature.baseAbilityPower * 0.2)

        if (this.expedition?.preview) return
        const scope = this.modifierScope(creature)

        const healFriend = (_victim: Creature, damage: number) => {
            const friend = creature.team.getLowestHealth()
            friend?.heal(damage * 0.2, gearRecovery("hextechgunblade",{ healer: creature, source: this.name }))
        }

        scope.on(creature, "dealt-damage", healFriend)
    }
}

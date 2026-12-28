import { Creature } from "../../../creature/Creature"
import { TitanicHydraFx } from "../../../fx/TitanicHydraFx"
import { gearArea } from "../../Audio/ArtifactAudio"
import { TitanicHydraCone } from "../TitanicHydraCone"
import { Game } from "../../../scenes/Game"
import { Item } from "../Item"
import type { ItemMetadata } from "../ItemMetadata"

export class TitanicHydra extends Item {
    static override readonly metadata: ItemMetadata = {
        key: "titanichydra",
        name: "Colossal Hydra",
        descriptionLines: [
            "+35% max health",
            "+35% AD",
            "Passive: Each attack deals bonus physical damage equal to 3% of the holder's max health to the target and all enemies in a cone extending behind it.",
        ],
    }

    constructor(scene: Game, _texture?: string, dataOnly = false) {
        super(scene, "item-titanichydra", dataOnly)
    }

    override applyModifier(creature: Creature): void {
        creature.addStatPercent("maxHealth", 35)
        creature.addStatPercent("health", 35)
        creature.addStatPercent("attackDamage", 35)

        if(this.expedition?.preview)return
        const scope = this.modifierScope(creature)

        const cleave = (victim?: Creature) => {
            if (!victim || creature.scene.state !== "fighting") return
            const enemies = creature.getEnemyTeam()
            if (victim.team !== enemies && victim.team !== enemies.minions) return

            // The basic hit may already have killed the victim; its position still anchors the cleave.
            const cone = new TitanicHydraCone(creature, victim)
            const targets = new Set<Creature>()
            for (const enemy of enemies.getChildren(true, true)) {
                if(creature.control?.clearLine(victim,enemy)===false)continue
                if (enemy === victim || cone.contains(enemy)) targets.add(enemy)
            }

            const damage = creature.maxHealth * 0.03
            const eligible = (t: Creature) => t.active && t.health > 0 && !t.isInvulnerable
            gearArea(creature,"titanichydra",Array.from(targets).find(eligible),cone,()=>{
                for (const target of targets) {
                    if (!eligible(target)) continue
                    const { value, crit } = creature.calculateDamage(damage)
                    target.takeDamage(value, creature, "normal", crit, false, this.name)
                }
            })
            // A killing bonus emits idle synchronously. Draw after it so the final hit can render.
            new TitanicHydraFx(creature.scene, cone)
        }
        // Normal hits retain listener order; frozen owners only emit the impact.
        scope.on(creature, "afterAttack", cleave)
        scope.on(creature, "attack-impact", cleave)
    }
}

import { Creature } from "../../../creature/Creature"
import { DarkSlashFx } from "../../../fx/DarkSlashFx"
import { Game } from "../../../scenes/Game"
import { gearArea } from "../../Audio/ArtifactAudio"
import { Item } from "../Item"
import type { ItemMetadata } from "../ItemMetadata"

export class UnendingDespair extends Item {
    static override readonly metadata: ItemMetadata = {
        key: "unendingdespair",
        name: "Unending Despair",
        descriptionLines: [
            "+30% max health",
            "+20% armor",
            "Passive: When a shield is broken, deal 150% of the total shield value as damage to nearby enemies.",
        ],
    }

    shieldValue = 0

    constructor(scene: Game, _texture?: string, dataOnly = false) {
        super(scene, "item-unendingdespair", dataOnly)
    }

    override applyModifier(creature: Creature): void {
        creature.addStatPercent("maxHealth", 30)
        creature.addStatPercent("health", 30)
        creature.addStatValue("armor", 20)

        if(this.expedition?.preview)return
        if(this.expedition)this.shieldValue=this.expedition.elapsed
        const scope = this.modifierScope(creature)

        const onGainShield = (value: number) => {
            this.shieldValue += value
            if(this.expedition)this.expedition.elapsed=this.shieldValue
        }

        const onShieldBroken = () => {
            const targets = creature.getEnemiesInRange(64) || []
            gearArea(creature,"unendingdespair",targets[0],creature,()=>{
                for (const target of targets) {
                    const { value, crit } = creature.calculateDamage(this.shieldValue * 1.5)
                    target.takeDamage(value, creature, "dark", crit, false, this.name)
                    new DarkSlashFx(target)
                }
            })

            this.shieldValue = 0
            if(this.expedition)this.expedition.elapsed=0
        }


        scope.on(creature, "shield-cancelled", (value:number)=>{
            this.shieldValue=Math.max(0,this.shieldValue-value)
            if(this.expedition)this.expedition.elapsed=this.shieldValue
        })
        scope.on(creature, "gain-shield", onGainShield)
        scope.on(creature, "shield-broken", onShieldBroken)
    }

    override cleanup(_creature: Creature): void {
        this.shieldValue = 0
    }
}

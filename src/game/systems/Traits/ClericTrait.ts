import { Creature } from "../../creature/Creature"
import { SoulParticles } from "../../fx/SoulParticles"
import { Trait } from "./Trait"

type TraitBoosts = "hpMultiplier" | "statsMultiplier"

export class ClericTrait extends Trait {
    name = "Cleric"
    description = "When an ally dies, clerics gain {0} bonus Health and {1} AD and AP for the rest of the fight."
    stages: Map<number, Record<TraitBoosts, any>> = new Map([
        [2, { hpMultiplier: 10, statsMultiplier: 20, descriptionParams: ["10%", "20%"] }],
        [4, { hpMultiplier: 15, statsMultiplier: 30, descriptionParams: ["15%", "30%"] }],
        [6, { hpMultiplier: 20, statsMultiplier: 40, descriptionParams: ["20%", "40%"] }],
    ])

    constructor(comp: string[]) {
        super(comp)
        this.setMaxStage()
    }

    override applyModifier(creature: Creature): void {
        const values = this.stages.get(this.activeStage)
        if (!values) return

        const scope = this.modifierScope(creature)

        const diedHandler = (dead: Creature, eligible?:(unit:Creature)=>boolean) => {
            if (dead.master || dead.isClone) return
            if(creature.name==="remulo"&&(!creature.active||creature.health<=0||creature.scene.isAdventureReplica||
                (creature.adventureCombat&&(!creature.adventureCombat.fighting||eligible?.(creature)===false))))return
            creature.scene?.audioDirector?.traits?.absorb(creature,dead)

            new SoulParticles(creature.scene, creature.x, creature.y, 0.75)
            const before=creature.name==="remulo"?[creature.maxHealth,creature.unamplifiedAttackDamage,creature.attributes.power.subtotal]:undefined
            creature.addStatPercent("maxHealth", values.hpMultiplier)
            creature.addStatPercent("health", values.hpMultiplier)
            creature.addStatPercent("attackDamage", values.statsMultiplier)
            creature.addStatPercent("abilityPower", values.statsMultiplier)
            if(before)creature.emit("cleric-grant",creature.maxHealth-before[0],
                creature.unamplifiedAttackDamage-before[1],creature.attributes.power.subtotal-before[2])
        }


        scope.on(creature.team, "died", diedHandler)
    }
}

import { Lalatina } from "../../creature/classes/Lalatina"
import { Creature } from "../../creature/Creature"
import { HolySwordsFx } from "../../fx/HolySwordsFx"
import { RNG } from "../../tools/RNG"
import { PaladinAura } from "./PaladinAura"

export class SmiteAura extends PaladinAura {
    caster: Lalatina

    constructor(caster: Lalatina) {
        super(caster, "Smite Aura", HolySwordsFx, "middle")
        this.caster = caster
        this.id = `smiteaura_${RNG.uuid()}`
    }

    override applyModifier(creature: Creature) {
        super.applyModifier(creature)
        const scope = this.modifierScope(creature)

        const onCrit = (victim: Creature, _damage: number) => {
            const { value, crit } = this.caster.calculateDamage(this.caster.abilityPower * 0.5)
            if(victim.takeDamage(value, creature, "holy", crit, false, this.name)>0)
                this.caster.scene?.audioDirector?.emit("smiteSpark",victim,this.caster,false,victim)
        }


        scope.on(creature, "dealt-damage-crit", onCrit)
    }
}

import { Lalatina } from "../../creature/classes/Lalatina"
import { Creature } from "../../creature/Creature"
import { HolyCrossFx } from "../../fx/HolyCrossFx"
import { RNG } from "../../tools/RNG"
import { PaladinAura } from "./PaladinAura"

export class GuardianAura extends PaladinAura {
    caster: Lalatina

    constructor(caster: Lalatina) {
        super(caster, "Guardian Aura", HolyCrossFx, "back")
        this.caster = caster
        this.id = `guardianaura_${RNG.uuid()}`
    }

    override applyModifier(creature: Creature) {
        super.applyModifier(creature)
        const scope = this.modifierScope(creature)

        const onHealed = (healedValue: number, healer: Creature) => {
            const previous=creature.shield
            creature.gainShield(healedValue * 0.3, { healer, source: this.name })
            if(creature.shield>previous)this.caster.scene?.audioDirector?.emit("guardianGuard",creature,this.caster,false,creature)
        }


        scope.on(creature, "healed", onHealed)
    }
}

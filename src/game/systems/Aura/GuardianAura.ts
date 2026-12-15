import { Lalatina } from "../../creature/classes/Lalatina"
import { Creature } from "../../creature/Creature"
import { HolyCrossFx } from "../../fx/HolyCrossFx"
import { RNG } from "../../tools/RNG"
import { bindAuraListener, unbindAuraListener } from "./auraListeners"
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

        const onHealed = (healedValue: number, healer: Creature) => {
            creature.gainShield(healedValue * 0.3, { healer, source: this.name })
        }

        bindAuraListener(creature, this.id, "healed", onHealed)
    }

    override cleanup(creature: Creature): void {
        unbindAuraListener(creature, this.id, "healed")
    }
}

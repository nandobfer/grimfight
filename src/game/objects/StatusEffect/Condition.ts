import type { Creature } from "../../creature/Creature"
import type { FxSprite } from "../../fx/FxSprite"
import { StatusEffect, StatusEffectParams } from "./StatusEffect"

export interface ConditionParams extends StatusEffectParams {
    attributes: (keyof Creature)[]
    values: any[]
    renderFx?: () => FxSprite
}

/**
 * Overrides target attributes while active. Overlapping conditions on the same attribute are
 * layered by the target's `ConditionLedger`: expiring one keeps the others' value, and the base
 * value only comes back when the last one ends.
 */
export class Condition extends StatusEffect {
    attributes: (keyof Creature)[]
    values: any[]
    renderFx?: () => FxSprite
    fxSprite?: FxSprite

    constructor(params: ConditionParams) {
        super(params)
        this.attributes = params.attributes
        this.values = params.values
        this.renderFx = params.renderFx
        this.onAfterExpire = params.onExpire
    }

    override onApply(): void {
        if (this.values.length !== this.attributes.length) throw "quantidade de atributos e valores deve ser a mesma, idiota!"
        super.onApply()

        for (const [index, key] of this.attributes.entries()) {
            const value = this.target.conditions.apply(this, key, this.target[key], this.values[index])
            // @ts-expect-error attribute keys are typed loosely by design
            this.target[key] = value
        }

        if (this.renderFx) {
            try {
                this.fxSprite = this.renderFx()
            } catch (error) {
                console.log(error)
            }
        }
    }

    override onExpire(): void {
        super.onExpire()

        for (const attribute of this.attributes) {
            const released = this.target.conditions.release(this, attribute)
            if (released) {
                // @ts-expect-error attribute keys are typed loosely by design
                this.target[attribute] = released.value
            }
        }

        const fxSprite = this.fxSprite
        this.fxSprite = undefined
        fxSprite?.cleanup()
    }
}

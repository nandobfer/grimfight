import type { Creature } from "../../creature/Creature"
import type { FxSprite } from "../../fx/FxSprite"
import { StatusEffect, StatusEffectParams } from "./StatusEffect"

export interface HotParams extends StatusEffectParams {
    value: number
    tickRate: number
    abilityName: string
    valueType: "total" | "perTick"
    fx?: new (target: Creature) => FxSprite
}

export class Hot extends StatusEffect {
    value: number
    tickRate: number
    valueType: "total" | "perTick"
    timeSinceLastTick = 0
    abilityName: string
    fx?: new (target: Creature) => FxSprite

    constructor(params: HotParams) {
        super(params)
        this.duration = params.duration + 100
        this.value = params.value
        this.tickRate = params.tickRate
        this.abilityName = params.abilityName
        this.valueType = params.valueType
        this.timeSinceLastTick = this.tickRate
        this.fx = params.fx
    }

    tick() {
        const { value } = this.user.calculateDamage(this.valueType === "perTick" ? this.value : this.value / (this.duration / this.tickRate))
        this.target.heal(value, { healer: this.user, source: this.abilityName })

        if (this.fx) {
            new this.fx(this.target)
        }
    }

    override update(delta: number): void {
        if (!this.isActive) return
        super.update(delta)
        // the tick that would land on the expiring frame belongs to an effect that already ended
        if (!this.isActive) return

        this.timeSinceLastTick += delta

        if (this.timeSinceLastTick >= this.tickRate) {
            this.tick()
            this.timeSinceLastTick = 0
        }
    }
}

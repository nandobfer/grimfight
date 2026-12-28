import type { Creature } from "../../creature/Creature"
import { pulse } from "../../systems/Audio/CombatAudio"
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
        this.target.heal(value, pulse({ healer: this.user, source: this.abilityName }))

        if (this.fx) {
            new this.fx(this.target)
        }
    }

    protected override advance(activeDeltaMs: number): void {
        this.timeSinceLastTick = this.runPulses(this.timeSinceLastTick, activeDeltaMs, this.tickRate, () => this.tick())
    }
}

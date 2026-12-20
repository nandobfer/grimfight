import type { Character } from "../../creature/character/Character"
import { Trait } from "./Trait"
import { advanceProgress } from '../Adventure/Economy/AdventureCombatProgress'

type ArcanistStage = {
    apMultiplier: number
    delay: number
    descriptionParams: string[]
}

export class ArcanistTrait extends Trait {
    name = "Arcanist"
    description = "Arcanists gain {0} AP every {1} seconds during combat."
    stages: Map<number, ArcanistStage> = new Map([
        [2, { apMultiplier: 0.07, delay: 4000, descriptionParams: ["7%", "4"] }],
        [4, { apMultiplier: 0.07, delay: 2000, descriptionParams: ["7%", "2"] }],
        [6, { apMultiplier: 0.07, delay: 1000, descriptionParams: ["7%", "1"] }],
    ])

    constructor(comp: string[]) {
        super(comp)
        this.setMaxStage()
    }

    override applyModifier(character: Character): void {
        const values = this.stages.get(this.activeStage)
        if (!values) return

        const scope = this.modifierScope(character)
        const p = character.adventureCombat?.arcane
        if (p) {
            if (p.period) p.elapsed *= values.delay / p.period
            p.period = values.delay
            character.addStatValue('abilityPower', p.bonus)
            scope.on(character, 'adventure-combat-time', (dt: number, expiring = false) => {
                const ticks = advanceProgress(p, dt, values.delay, expiring)
                if (!ticks) return
                const gain = ticks * character.baseAbilityPower * values.apMultiplier
                p.bonus += gain
                character.addStatValue('abilityPower', gain)
            })
            return
        }

        const buff = () => {
            if (character.scene.state === "fighting") {
                character.addStatValue("abilityPower", character.baseAbilityPower * values.apMultiplier)
            }
        }


        scope.addTimer(character.scene.time.addEvent({ callback: buff, loop: true, delay: values.delay }))
    }
}

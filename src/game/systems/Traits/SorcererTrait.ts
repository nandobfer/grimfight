import { Character } from "../../creature/character/Character"
import { Trait } from "./Trait"

type TraitBoosts = "apMultiplier"

export class SorcererTrait extends Trait {
    name = "Sorcerer"
    description = "When casting a spell, Sorcerers cast an additional spell, with {0} effectiveness."
    stages: Map<number, Record<TraitBoosts, any>> = new Map([
        [2, { apMultiplier: 0.5, descriptionParams: ["50%"] }],
        [4, { apMultiplier: 0.75, descriptionParams: ["75%"] }],
        [6, { apMultiplier: 1.25, descriptionParams: ["125%"] }],
        [8, { apMultiplier: 2.00, descriptionParams: ["200%"] }],
    ])

    constructor(comp: string[]) {
        super(comp)
        this.setMaxStage()
    }

    override applyModifier(character: Character): void {
        const values = this.stages.get(this.activeStage)
        if (!values) return

        const scope = this.modifierScope(character)

        // The extra cast belongs to the application that scheduled it: removing the trait
        // (reset, composition change, unit destroyed) cancels a cast still pending.
        const castHandler = () => {
            if(character.name==="remulo")return
            // Also bound to the battle: any battle ending cancels it (scheduleRoundCall).
            const scene = character.scene
            if (!scene) return
            const delay = 500
            const prepared = character.name === "megumin" ? scene.audioDirector?.prepare(character, delay, scope) : undefined
            if (character.adventureCombat) {
                character.adventureCombat.recasts.push({ due: scene.combatClock.nowMs + delay, multiplier: values.apMultiplier, prepared })
                return
            }
            scope.delayedCall({ delayedCall: (delayMs, callback) => scene.scheduleRoundCall(delayMs, callback) }, delay, () => {
                if (character.frozen) return
                // A normal cast event would schedule this trait again.
                const release = prepared?.()
                try {
                    if (character.castAbility(values.apMultiplier) !== false) character.emit("sorcerer-recast")
                } finally {
                    release?.()
                }
            })
        }

        scope.on(character, "cast", castHandler)
        scope.on(character,"sorcerer-recast",()=>{
            if(character.active && !character.frozen && character.name!=="megumin")
                character.scene?.audioDirector?.traits?.signal("sorcererEcho",character)
        })
    }
}

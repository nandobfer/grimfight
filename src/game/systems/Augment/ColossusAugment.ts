import { Creature } from "../../creature/Creature"
import { Augment } from "./Augment"

export class ColossusAugment extends Augment {
    readonly #grown = new WeakSet<Creature>()
    #announced = false
    constructor() {
        const name = "colossus"
        super(name)
        this.values.boost = Phaser.Math.FloatBetween(0.1, 0.3)
        this.descriptionValues.boost = { value: Math.round(this.values.boost * 100), color: "success.main" }
        this.description = `characters that start the round in the first row are [boost:${this.descriptionValues.boost.value}%] bigger and have [boost:${this.descriptionValues.boost.value}%] more health`
        this.color = "success"
    }

    override applyModifier(creature: Creature): void {
        if (creature.getPlacement() !== "front") {
            this.#grown.delete(creature)
        } else {
            creature.maxHealth += creature.baseMaxHealth * this.values.boost
            creature.health += creature.baseMaxHealth * this.values.boost
            creature.scale += creature.baseScale * this.values.boost
            const entered = !this.#grown.has(creature)
            this.#grown.add(creature)
            const scene = creature.scene
            if (entered && !this.#announced && scene?.state === "idle" && creature.team === scene.playerTeam &&
                !scene.isHydratingSavedRun && scene.canPrepare()) {
                // A single choice or swap can rebuild the whole formation synchronously.
                this.#announced = true
                queueMicrotask(() => { this.#announced = false })
                scene.audioDirector?.play("colossus")
            }
        }
    }
}

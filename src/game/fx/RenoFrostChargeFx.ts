import type { Reno } from "../creature/classes/Reno"
import { iceVisuals } from "./visual/EffectVisualRegistry"
import { RenoFrostFx } from "./RenoFrostFx"

export class RenoFrostChargeFx extends RenoFrostFx {
    constructor(owner: Reno) {
        const { scene } = owner
        super(scene, owner.x, owner.y, iceVisuals.renoCharge)
        const density = this.scaleX
        const follow = () => {
            // The bow is on screen left in both front and back views.
            this.setFlipX(owner.facing !== "right")
            this.setPosition(owner.x, owner.y - 16 * owner.scaleY)
            this.setScale(density * owner.scaleX, density * owner.scaleY)
            this.setDepth(owner.depth + 1)
        }
        const stop = () => this.destroy()
        for (const event of ["frozen", "died", "destroy"]) {
            owner.once(event, stop)
            this.life.addDisposer(() => owner.off(event, stop))
        }
        scene.events.on("postupdate", follow)
        this.life.addDisposer(() => scene.events.off("postupdate", follow))
        follow()
    }
}

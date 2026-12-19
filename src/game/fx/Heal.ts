import { Creature } from "../creature/Creature"
import { FxSprite } from "./FxSprite"
import { natureVisuals } from "./visual/EffectVisualRegistry"

export class Heal extends FxSprite {
    declare target: Creature

    constructor(target: Creature) {
        super(target.scene, target.x, target.y, natureVisuals.heal.textureKey, 1)
        this.target = target
        this.setDepth(target.depth + 1)
        this.scene.perRoundFx.add(this)

        this.addLightEffect({
            color: 0x54ff9b,
            intensity: 0.55,
            radius: 60,
            duration: 300,
            maxIntensity: 0.85,
            maxRadius: 70,
            minIntensity: 0.45,
            minRadius: 40,
            repeat: 0,
            yoyo: true,
        })

        const { events } = this.scene
        const end = () => this.cleanup()
        const follow = () => {
            this.setPosition(target.x, target.y)
            this.setDepth(target.depth + 1)
            this.light?.setPosition(this.x, this.y)
        }
        events.on("postupdate", follow)
        events.once("shutdown", end)
        target.once("destroy", end)
        target.once("died", end)
        this.lifecycle.addDisposer(() => {
            events.off("postupdate", follow)
            events.off("shutdown", end)
            target.off("destroy", end)
            target.off("died", end)
        })
    }

    // Arcade commits the ally's position after preUpdate, including jumps and dashes.
    protected override syncLightBeforePhysics() {}
}

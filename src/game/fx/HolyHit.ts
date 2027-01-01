import { FxSprite } from "./FxSprite"
import type { Game } from "../scenes/Game"
import { holyVisuals } from "./visual/EffectVisualRegistry"

export class HolyHit extends FxSprite {
    fromQuiver = false

    protected override onLifecycleEnd() {
        // A lethal hit enters idle during the collision, before the scene renders.
        // The floor sweep still owns the sprite if the scene skips that render.
        if (this.scene.roundFlow?.isEnding !== true) return super.onLifecycleEnd()
        const events = this.scene.events
        const finish = () => this.cleanup()
        events.once("render", finish)
        this.lifecycle.addDisposer(() => events.off("render", finish))
    }

    constructor(scene: Game, x: number, y: number) {
        super(scene, x, y, holyVisuals.hit.textureKey, 1)
        scene.perRoundFx.add(this)
        this.addLightEffect({
            color: 0xfff176,
            radius: 55,
            minRadius: 55,
            maxRadius: 10,
            intensity: 2,
            minIntensity: 2,
            maxIntensity: 0,
            duration: 140,
            repeat: 0,
            yoyo: false,
        })
    }
}

import { FxSprite } from "./FxSprite"
import type { Game } from "../scenes/Game"
import { lightningVisuals } from "./visual/EffectVisualRegistry"

export class LightningHit extends FxSprite {
    constructor(scene: Game, x: number, y: number) {
        super(scene, x, y, lightningVisuals.lightninghit.textureKey, 1)
        scene.perRoundFx.add(this)

        this.addLightEffect({
            color: 0x409aff,
            intensity: 4,
            radius: 35,
            minRadius: 35,
            maxRadius: 8,
            minIntensity: 4,
            maxIntensity: 0,
            duration: 130,
            yoyo: false,
            repeat: 0,
        })
    }
}

import { FxSprite } from "./FxSprite"
import type { Game } from "../scenes/Game"
import { fireVisuals } from "./visual/EffectVisualRegistry"

export class FireHit extends FxSprite {
    constructor(scene: Game, x: number, y: number) {
        super(scene, x, y, fireVisuals.firehit.textureKey, 1)
        this.addLightEffect({
            color: 0xff6600,
            intensity: 1,
            radius: 150,
            duration: 300,
            maxIntensity: 4,
            minIntensity: 3,
            maxRadius: 120,
            minRadius: 80,
        })
    }
}

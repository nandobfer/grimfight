import { iceVisuals } from "./visual/EffectVisualRegistry"
import { FxSprite } from "./FxSprite"
import { Game } from "../scenes/Game"

export class ColdHit extends FxSprite {
    constructor(scene: Game, x: number, y: number) {
        super(scene, x, y, iceVisuals.coldhit.textureKey, 1)

        this.addLightEffect({
            color: 0x66ddff,
            intensity: 1,
            radius: 70,
            duration: 300,
            maxIntensity: 4,
            minIntensity: 3,
            maxRadius: 70,
            minRadius: 40,
        })
    }
}

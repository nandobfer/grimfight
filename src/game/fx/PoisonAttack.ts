import { FxSprite } from "./FxSprite"
import type { Game } from "../scenes/Game"
import { poisonVisuals } from "./visual/EffectVisualRegistry"

export class PoisonAttack extends FxSprite {
    constructor(scene: Game, x: number, y: number) {
        super(scene, x, y, poisonVisuals.attack.textureKey, 1)

        this.addLightEffect({
            color: 0x52ff82,
            intensity: 1.3,
            radius: 34,
            minIntensity: 1.3,
            maxIntensity: 0,
            minRadius: 34,
            maxRadius: 12,
            duration: 280,
            repeat: 0,
            yoyo: false,
        })
    }
}

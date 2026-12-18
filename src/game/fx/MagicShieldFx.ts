import { FxSprite } from "./FxSprite"
import type { Game } from "../scenes/Game"
import { magicShieldVisual } from "./visual/EffectVisualRegistry"

export class MagicShieldFx extends FxSprite {
    constructor(scene: Game, x: number, y: number, scale: number) {
        super(scene, x, y, magicShieldVisual.textureKey, 1)
        // The atlas has already compensated for its pixel density.
        this.setScale(this.scaleX * scale)
    }
}

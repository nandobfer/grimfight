import { FxSprite } from "./FxSprite"
import type { Game } from "../scenes/Game"
import { poisonVisuals } from "./visual/EffectVisualRegistry"

export class PoisonHit extends FxSprite {
    constructor(scene: Game, x: number, y: number) {
        super(scene, x, y, poisonVisuals.hit.textureKey, 1)
    }
}

import { FxSprite } from "./FxSprite"
import type { Game } from "../scenes/Game"
import { holyVisuals } from "./visual/EffectVisualRegistry"

export class HolyHeal extends FxSprite {
    constructor(scene: Game, x: number, y: number, scale = 0.5) {
        super(scene, x, y, holyVisuals.heal.textureKey, 1)
        this.setScale(this.scaleX * scale)
        this.addLightEffect({ color: 0xfff176, intensity: 3, radius: 100 })
    }
}

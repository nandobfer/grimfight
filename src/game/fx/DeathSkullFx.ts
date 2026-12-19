import type { Game } from "../scenes/Game"
import { FxSprite } from "./FxSprite"
import { necromancyVisuals } from "./visual/EffectVisualRegistry"

export class DeathSkullFx extends FxSprite {
    constructor(scene: Game, x: number, y: number, scale = 0.5) {
        super(scene, x, y, necromancyVisuals.skull.textureKey, 1)
        this.setScale(this.scaleX * scale)
        scene.perRoundFx.add(this)
    }
}
